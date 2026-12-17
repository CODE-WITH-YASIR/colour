import type {
  AiFailureKind,
  AiProviderId,
  ProviderAdapterConfig,
  ProviderRawResult,
  StructuredAiRequest,
} from "./types";

export const DEFAULT_MODELS: Record<AiProviderId, string> = {
  google: "gemini-2.5-flash",
  groq: "llama-3.3-70b-versatile",
  cloudflare: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  zai: "glm-4.5-flash",
  nvidia: "meta/llama-3.1-70b-instruct",
  cohere: "command-a-03-2025",
};

const cachedCloudflareAccountIds = new Map<string, string>();

export function resolveProviderConfig(
  provider: AiProviderId,
  env: Record<string, string | undefined> = process.env,
  defaultTimeoutMs = 9500
): ProviderAdapterConfig {
  switch (provider) {
    case "google":
      return {
        id: "google",
        apiKey: (env.GOOGLE_API_KEY || env.GEMINI_API_KEY || "").trim() || undefined,
        model: (env.GOOGLE_AI_MODEL || env.CHROMA_LLM_MODEL || DEFAULT_MODELS.google).trim(),
        timeoutMs: defaultTimeoutMs,
      };
    case "groq":
      return {
        id: "groq",
        apiKey: (env.GROQ_API_KEY || "").trim() || undefined,
        model: (env.GROQ_MODEL || DEFAULT_MODELS.groq).trim(),
        timeoutMs: defaultTimeoutMs,
      };
    case "cloudflare":
      return {
        id: "cloudflare",
        apiKey: (env.CLOUDFLARE_API_TOKEN || "").trim() || undefined,
        accountId: (env.CLOUDFLARE_ACCOUNT_ID || "").trim() || undefined,
        model: (env.CLOUDFLARE_MODEL || DEFAULT_MODELS.cloudflare).trim(),
        timeoutMs: defaultTimeoutMs,
      };
    case "zai":
      return {
        id: "zai",
        apiKey: (env.ZAI_API_KEY || "").trim() || undefined,
        model: (env.ZAI_MODEL || DEFAULT_MODELS.zai).trim(),
        timeoutMs: defaultTimeoutMs,
      };
    case "nvidia":
      return {
        id: "nvidia",
        apiKey: (env.NVIDIA_API_KEY || "").trim() || undefined,
        model: (env.NVIDIA_MODEL || DEFAULT_MODELS.nvidia).trim(),
        timeoutMs: defaultTimeoutMs,
      };
    case "cohere":
      return {
        id: "cohere",
        apiKey: (env.COHERE_API_KEY || "").trim() || undefined,
        model: (env.COHERE_MODEL || DEFAULT_MODELS.cohere).trim(),
        timeoutMs: defaultTimeoutMs,
      };
  }
}

/**
 * Strips optional markdown code fences and extracts JSON object text cleanly.
 */
export function extractJsonString(text: string): string {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Parses reset/retry headers without assuming any fixed 24h/daily window.
 */
export function parseRetryAfterMs(headers: Headers | undefined): number | undefined {
  if (!headers) return undefined;
  const retryAfterMsRaw = headers.get("retry-after-ms");
  if (retryAfterMsRaw) {
    const ms = Number(retryAfterMsRaw);
    if (Number.isFinite(ms) && ms > 0) return Math.min(ms, 30 * 60 * 1000);
  }

  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const asSeconds = Number(retryAfter);
    if (Number.isFinite(asSeconds) && asSeconds > 0) {
      return Math.min(asSeconds * 1000, 30 * 60 * 1000);
    }
    const asDate = Date.parse(retryAfter);
    if (Number.isFinite(asDate)) {
      const diff = asDate - Date.now();
      if (diff > 0) return Math.min(diff, 30 * 60 * 1000);
    }
  }

  const resetReq =
    headers.get("x-ratelimit-reset-requests") || headers.get("x-ratelimit-reset");
  if (resetReq) {
    const secMatch = resetReq.match(/^(\d+(?:\.\d+)?)s$/i);
    if (secMatch?.[1]) {
      return Math.min(Number(secMatch[1]) * 1000, 30 * 60 * 1000);
    }
    const minMatch = resetReq.match(/^(\d+(?:\.\d+)?)m/i);
    if (minMatch?.[1]) {
      return Math.min(Number(minMatch[1]) * 60 * 1000, 30 * 60 * 1000);
    }
    const numeric = Number(resetReq);
    if (Number.isFinite(numeric) && numeric > 0 && numeric < 86400) {
      return Math.min(numeric * 1000, 30 * 60 * 1000);
    }
  }

  return undefined;
}

export function classifyHttpFailure(
  status: number,
  bodySnippet: string
): { failureKind: AiFailureKind; reason: string } {
  const lower = bodySnippet.toLowerCase();

  if (status === 429) {
    const isQuota =
      lower.includes("quota") ||
      lower.includes("insufficient_quota") ||
      lower.includes("resource_exhausted") ||
      lower.includes("credit") ||
      lower.includes("limit exceeded");
    return {
      failureKind: isQuota ? "quota_exhausted" : "rate_limited",
      reason: isQuota ? "Provider quota exhausted (HTTP 429)" : "Provider rate limited (HTTP 429)",
    };
  }

  if (status === 401 || status === 403) {
    return {
      failureKind: "auth_error",
      reason: `Authentication or authorization rejected (HTTP ${status})`,
    };
  }

  if (status === 408) {
    return {
      failureKind: "timeout",
      reason: "Upstream request timeout (HTTP 408)",
    };
  }

  if (status >= 500 || status === 529) {
    return {
      failureKind: "server_error",
      reason: `Temporary upstream server error (HTTP ${status})`,
    };
  }

  if (
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted")
  ) {
    return {
      failureKind: "quota_exhausted",
      reason: `Provider quota/rate limit error (HTTP ${status})`,
    };
  }

  return {
    failureKind: "permanent_error",
    reason: `Non-retryable client/model error (HTTP ${status})`,
  };
}

async function resolveCloudflareAccountId(
  config: ProviderAdapterConfig,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<string | null> {
  if (config.accountId) return config.accountId;
  if (!config.apiKey) return null;

  const cached = cachedCloudflareAccountIds.get(config.apiKey);
  if (cached) return cached;

  try {
    const res = await fetchFn("https://api.cloudflare.com/client/v4/accounts?per_page=1", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: AbortSignal.timeout(Math.min(timeoutMs, 4500)),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: Array<{ id?: string }> };
    const id = json?.result?.[0]?.id;
    if (typeof id === "string" && id.trim().length > 0) {
      cachedCloudflareAccountIds.set(config.apiKey, id.trim());
      return id.trim();
    }
  } catch {
    return null;
  }
  return null;
}

export async function invokeProviderAdapter<T>(
  config: ProviderAdapterConfig,
  request: StructuredAiRequest<T>,
  fetchFn: typeof fetch = fetch
): Promise<ProviderRawResult> {
  if (!config.apiKey) {
    return {
      ok: false,
      failureKind: "unconfigured",
      reason: "Provider credentials are not configured",
    };
  }

  const timeoutMs = request.timeoutMs ?? config.timeoutMs;
  const userMessage = JSON.stringify(request.userPayload);
  const temp = request.temperature ?? 0.2;
  const maxTokens = request.maxTokens ?? 900;

  try {
    if (config.id === "google") {
      const parts: Array<Record<string, unknown>> = [
        { text: `${request.systemPrompt}\n\nPAYLOAD_JSON:\n${userMessage}` },
      ];
      if (
        request.imageBase64DataUrl &&
        request.imageBase64DataUrl.startsWith("data:image/") &&
        request.imageBase64DataUrl.includes(";base64,")
      ) {
        const [meta, data] = request.imageBase64DataUrl.split(";base64,");
        const mimeType = meta.replace("data:", "");
        if (data && data.length < 2_500_000) {
          parts.push({ inlineData: { mimeType, data } });
        }
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: temp,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const classified = classifyHttpFailure(res.status, bodyText);
        return {
          ok: false,
          httpStatus: res.status,
          retryAfterMs: parseRetryAfterMs(res.headers),
          ...classified,
        };
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return { ok: false, failureKind: "schema_error", reason: "Empty structured response" };
      }
      return { ok: true, rawText, httpStatus: res.status, reason: "OK" };
    }

    if (config.id === "cloudflare") {
      const accountId = await resolveCloudflareAccountId(config, fetchFn, timeoutMs);
      if (!accountId) {
        return {
          ok: false,
          failureKind: "config_error",
          reason: "CLOUDFLARE_ACCOUNT_ID is required or could not be resolved from token",
        };
      }

      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${config.model}`;
      const res = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: request.systemPrompt },
            { role: "user", content: userMessage },
          ],
          temperature: temp,
          max_tokens: maxTokens,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const classified = classifyHttpFailure(res.status, bodyText);
        return {
          ok: false,
          httpStatus: res.status,
          retryAfterMs: parseRetryAfterMs(res.headers),
          ...classified,
        };
      }

      const data = (await res.json()) as {
        result?: { response?: string | Record<string, unknown> };
      };
      const resp = data?.result?.response;
      const rawText = typeof resp === "string" ? resp : resp ? JSON.stringify(resp) : undefined;
      if (!rawText) {
        return { ok: false, failureKind: "schema_error", reason: "Empty Workers AI response" };
      }
      return { ok: true, rawText, httpStatus: res.status, reason: "OK" };
    }

    if (config.id === "cohere") {
      const res = await fetchFn("https://api.cohere.com/v2/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: temp,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: request.systemPrompt },
            { role: "user", content: userMessage },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const classified = classifyHttpFailure(res.status, bodyText);
        return {
          ok: false,
          httpStatus: res.status,
          retryAfterMs: parseRetryAfterMs(res.headers),
          ...classified,
        };
      }

      const data = (await res.json()) as {
        message?: { content?: Array<{ text?: string }> };
      };
      const rawText = data?.message?.content?.[0]?.text;
      if (!rawText) {
        return { ok: false, failureKind: "schema_error", reason: "Empty Cohere response" };
      }
      return { ok: true, rawText, httpStatus: res.status, reason: "OK" };
    }

    // OpenAI-compatible adapters: groq, zai, nvidia
    const endpointMap: Record<"groq" | "zai" | "nvidia", string> = {
      groq: "https://api.groq.com/openai/v1/chat/completions",
      zai: "https://api.z.ai/api/paas/v4/chat/completions",
      nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
    };

    const endpoint = endpointMap[config.id];
    const supportsJsonObject = config.id === "groq" || config.id === "zai";
    const bodyPayload: Record<string, unknown> = {
      model: config.model,
      temperature: temp,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: request.systemPrompt },
        { role: "user", content: userMessage },
      ],
    };
    if (supportsJsonObject) {
      bodyPayload.response_format = { type: "json_object" };
    }

    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      const classified = classifyHttpFailure(res.status, bodyText);
      return {
        ok: false,
        httpStatus: res.status,
        retryAfterMs: parseRetryAfterMs(res.headers),
        ...classified,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) {
      return { ok: false, failureKind: "schema_error", reason: "Empty completion response" };
    }
    return { ok: true, rawText, httpStatus: res.status, reason: "OK" };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError" || /timeout/i.test(err.message));
    return {
      ok: false,
      failureKind: isTimeout ? "timeout" : "network_error",
      reason: isTimeout ? "Provider request timed out" : "Network error reaching provider",
    };
  }
}
