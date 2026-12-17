import {
  extractJsonString,
  invokeProviderAdapter,
  resolveProviderConfig,
} from "./providers";
import {
  PROVIDER_PRIORITY,
  type AiFailureKind,
  type AiProviderId,
  type ProviderAttemptRecord,
  type ProviderHealthState,
  type StructuredAiOutcome,
  type StructuredAiRequest,
} from "./types";

export interface OrchestratorDeps {
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  nowFn?: () => number;
  randomFn?: () => number;
  env?: Record<string, string | undefined>;
  baseRetryDelayMs?: number;
  maxTransientRetries?: number;
}

const DEFAULT_COOLDOWN_MS: Record<AiFailureKind, number> = {
  invalid_input: 0,
  unconfigured: 60 * 1000,
  auth_error: 15 * 60 * 1000,
  config_error: 10 * 60 * 1000,
  quota_exhausted: 5 * 60 * 1000,
  rate_limited: 60 * 1000,
  timeout: 45 * 1000,
  server_error: 45 * 1000,
  network_error: 45 * 1000,
  schema_error: 20 * 1000,
  permanent_error: 10 * 60 * 1000,
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientFailure(kind: AiFailureKind): boolean {
  return kind === "timeout" || kind === "server_error" || kind === "network_error";
}

export class AiOrchestrator {
  private readonly healthMap = new Map<AiProviderId, ProviderHealthState>();
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly nowFn: () => number;
  private readonly randomFn: () => number;
  private readonly envOverride?: Record<string, string | undefined>;
  private readonly baseRetryDelayMs: number;
  private readonly maxTransientRetries: number;

  constructor(deps: OrchestratorDeps = {}) {
    this.fetchFn = deps.fetchFn ?? fetch;
    this.sleepFn = deps.sleepFn ?? defaultSleep;
    this.nowFn = deps.nowFn ?? Date.now;
    this.randomFn = deps.randomFn ?? Math.random;
    this.envOverride = deps.env;
    this.baseRetryDelayMs = deps.baseRetryDelayMs ?? 180;
    this.maxTransientRetries = deps.maxTransientRetries ?? 1;
    this.resetHealthStates();
  }

  public resetHealthStates(): void {
    const now = this.nowFn();
    for (const id of PROVIDER_PRIORITY) {
      this.healthMap.set(id, {
        provider: id,
        circuitState: "closed",
        consecutiveFailures: 0,
        cooldownUntilMs: 0,
        lastUpdatedAtMs: now,
      });
    }
  }

  public getHealthSnapshot(): ProviderHealthState[] {
    const now = this.nowFn();
    return PROVIDER_PRIORITY.map((id) => {
      const state = this.healthMap.get(id)!;
      if (state.circuitState === "open" && now >= state.cooldownUntilMs) {
        return { ...state, circuitState: "half_open" };
      }
      return { ...state };
    });
  }

  private markSuccess(provider: AiProviderId): void {
    this.healthMap.set(provider, {
      provider,
      circuitState: "closed",
      consecutiveFailures: 0,
      cooldownUntilMs: 0,
      lastUpdatedAtMs: this.nowFn(),
    });
  }

  private markFailure(
    provider: AiProviderId,
    kind: AiFailureKind,
    reason: string,
    retryAfterMs?: number
  ): number {
    const prev = this.healthMap.get(provider);
    const now = this.nowFn();
    const failures = (prev?.consecutiveFailures ?? 0) + 1;
    const baseCooldown = retryAfterMs ?? DEFAULT_COOLDOWN_MS[kind];
    // Scale cooldown gently on repeated failures, capped at 30 minutes
    const scaledCooldown = retryAfterMs
      ? retryAfterMs
      : Math.min(baseCooldown * Math.min(failures, 4), 30 * 60 * 1000);

    this.healthMap.set(provider, {
      provider,
      circuitState: "open",
      consecutiveFailures: failures,
      cooldownUntilMs: now + scaledCooldown,
      lastFailureKind: kind,
      lastReason: reason,
      lastUpdatedAtMs: now,
    });

    return scaledCooldown;
  }

  public async executeStructured<T>(
    request: StructuredAiRequest<T>
  ): Promise<StructuredAiOutcome<T>> {
    // 1. Validate caller input upfront — NEVER trigger provider fallback on invalid input
    if (
      !request ||
      typeof request.taskName !== "string" ||
      !request.taskName.trim() ||
      typeof request.systemPrompt !== "string" ||
      !request.systemPrompt.trim() ||
      request.userPayload === undefined ||
      request.userPayload === null ||
      !request.schema
    ) {
      return {
        ok: false,
        data: null,
        source: "deterministic",
        internalProviderUsed: "deterministic",
        attempts: [],
        abortedReason: "invalid_input",
      };
    }

    const attempts: ProviderAttemptRecord[] = [];
    const env = this.envOverride ?? process.env;

    // 2. Execute strictly in configured priority order:
    // Google -> Groq -> Cloudflare -> Z.AI -> NVIDIA -> Cohere -> Deterministic
    for (const provider of PROVIDER_PRIORITY) {
      const config = resolveProviderConfig(provider, env, request.timeoutMs ?? 9500);
      if (!config.apiKey) {
        attempts.push({
          provider,
          attempted: false,
          succeeded: false,
          retriesUsed: 0,
          failureKind: "unconfigured",
          reason: "No credential configured; advancing to next provider",
        });
        continue;
      }

      const now = this.nowFn();
      const health = this.healthMap.get(provider);
      if (health && health.circuitState === "open" && now < health.cooldownUntilMs) {
        const remainingSec = Math.ceil((health.cooldownUntilMs - now) / 1000);
        attempts.push({
          provider,
          attempted: false,
          succeeded: false,
          retriesUsed: 0,
          failureKind: health.lastFailureKind,
          cooldownAppliedMs: health.cooldownUntilMs - now,
          reason: `In cooldown for ${remainingSec}s (${health.lastReason ?? health.lastFailureKind})`,
        });
        continue;
      }

      if (health && health.circuitState === "open" && now >= health.cooldownUntilMs) {
        this.healthMap.set(provider, { ...health, circuitState: "half_open" });
      }

      let retriesUsed = 0;
      let finalResult: Awaited<ReturnType<typeof invokeProviderAdapter>> | null = null;

      for (let attempt = 0; attempt <= this.maxTransientRetries; attempt++) {
        const res = await invokeProviderAdapter(config, request, this.fetchFn);
        finalResult = res;

        if (res.ok && res.rawText) {
          try {
            const jsonText = extractJsonString(res.rawText);
            const parsed = request.schema.safeParse(JSON.parse(jsonText));
            if (parsed.success) {
              this.markSuccess(provider);
              attempts.push({
                provider,
                attempted: true,
                succeeded: true,
                retriesUsed,
                httpStatus: res.httpStatus,
                reason: "Validated structured output",
              });
              return {
                ok: true,
                data: parsed.data,
                source: "ai",
                internalProviderUsed: provider,
                attempts,
              };
            }
            finalResult = {
              ok: false,
              httpStatus: res.httpStatus,
              failureKind: "schema_error",
              reason: "Response failed strict JSON schema validation",
            };
          } catch {
            finalResult = {
              ok: false,
              httpStatus: res.httpStatus,
              failureKind: "schema_error",
              reason: "Response was not valid JSON",
            };
          }
          break;
        }

        const kind = res.failureKind ?? "permanent_error";
        if (isTransientFailure(kind) && attempt < this.maxTransientRetries) {
          retriesUsed++;
          const jitter = Math.round(this.randomFn() * 60);
          const delay = this.baseRetryDelayMs * Math.pow(2, attempt) + jitter;
          await this.sleepFn(delay);
          continue;
        }

        break;
      }

      const failureKind = finalResult?.failureKind ?? "permanent_error";
      const reason = finalResult?.reason ?? "Provider execution failed";
      const cooldownAppliedMs = this.markFailure(
        provider,
        failureKind,
        reason,
        finalResult?.retryAfterMs
      );

      attempts.push({
        provider,
        attempted: true,
        succeeded: false,
        retriesUsed,
        failureKind,
        httpStatus: finalResult?.httpStatus,
        cooldownAppliedMs,
        reason: `${reason}; cascading to next healthy provider`,
      });
    }

    // 3. All 6 providers unavailable or failed -> Deterministic Engine guarantees continuity
    return {
      ok: true,
      data: null,
      source: "deterministic",
      internalProviderUsed: "deterministic",
      attempts,
    };
  }
}

export const aiOrchestrator = new AiOrchestrator();
