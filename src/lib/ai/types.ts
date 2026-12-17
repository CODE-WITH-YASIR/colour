import type { z } from "zod";

export const PROVIDER_PRIORITY = [
  "google",
  "groq",
  "cloudflare",
  "zai",
  "nvidia",
  "cohere",
] as const;

export type AiProviderId = (typeof PROVIDER_PRIORITY)[number];

export type AiFailureKind =
  | "invalid_input"
  | "unconfigured"
  | "auth_error"
  | "config_error"
  | "quota_exhausted"
  | "rate_limited"
  | "timeout"
  | "server_error"
  | "network_error"
  | "schema_error"
  | "permanent_error";

export type CircuitState = "closed" | "open" | "half_open";

export interface ProviderHealthState {
  provider: AiProviderId;
  circuitState: CircuitState;
  consecutiveFailures: number;
  cooldownUntilMs: number;
  lastFailureKind?: AiFailureKind;
  lastReason?: string;
  lastUpdatedAtMs: number;
}

export interface ProviderAttemptRecord {
  provider: AiProviderId;
  attempted: boolean;
  succeeded: boolean;
  retriesUsed: number;
  failureKind?: AiFailureKind;
  httpStatus?: number;
  cooldownAppliedMs?: number;
  reason: string;
}

export interface StructuredAiRequest<T> {
  taskName: string;
  systemPrompt: string;
  userPayload: unknown;
  schema: z.ZodType<T>;
  imageBase64DataUrl?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface StructuredAiOutcome<T> {
  ok: boolean;
  data: T | null;
  source: "ai" | "deterministic";
  /** Internal only — never serialize to browser API responses or UI */
  internalProviderUsed?: AiProviderId | "deterministic";
  /** Internal diagnostics without secrets */
  attempts: ProviderAttemptRecord[];
  abortedReason?: "invalid_input";
}

export interface ProviderAdapterConfig {
  id: AiProviderId;
  apiKey?: string;
  accountId?: string;
  model: string;
  timeoutMs: number;
}

export interface ProviderRawResult {
  ok: boolean;
  rawText?: string;
  httpStatus?: number;
  failureKind?: AiFailureKind;
  reason: string;
  retryAfterMs?: number;
}
