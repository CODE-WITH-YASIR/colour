import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AiOrchestrator } from "@/lib/ai/orchestrator";
import { PROVIDER_PRIORITY } from "@/lib/ai/types";
import { buildGeneratedCodePackage } from "@/lib/export/code-generator";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import { GET as healthGet } from "@/app/api/health/route";

const TestSchema = z.object({
  direction: z.string().min(3),
  confidence: z.number().min(0).max(1),
});

const FULL_ENV: Record<string, string> = {
  GOOGLE_API_KEY: "test-google-key",
  GROQ_API_KEY: "test-groq-key",
  CLOUDFLARE_API_TOKEN: "test-cf-token",
  CLOUDFLARE_ACCOUNT_ID: "test-cf-account",
  ZAI_API_KEY: "test-zai-key",
  NVIDIA_API_KEY: "test-nvidia-key",
  COHERE_API_KEY: "test-cohere-key",
};

describe("Multi-provider AI orchestrator", () => {
  it("enforces exact 6-provider priority order", () => {
    expect(PROVIDER_PRIORITY).toEqual([
      "google",
      "groq",
      "cloudflare",
      "zai",
      "nvidia",
      "cohere",
    ]);
  });

  it("falls back automatically from Gemini HTTP 429 quota exhaustion to Groq and respects cooldown", async () => {
    let now = 1_000_000;
    const calledUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calledUrls.push(url);

      if (url.includes("generativelanguage.googleapis.com")) {
        return new Response(JSON.stringify({ error: { message: "RESOURCE_EXHAUSTED quota" } }), {
          status: 429,
          headers: { "retry-after": "120" },
        });
      }

      if (url.includes("api.groq.com")) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ direction: "Nordic Slate", confidence: 0.91 }) } }],
          }),
          { status: 200 }
        );
      }

      return new Response("Unexpected", { status: 500 });
    };

    const orch = new AiOrchestrator({
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowFn: () => now,
      randomFn: () => 0,
      env: FULL_ENV,
      baseRetryDelayMs: 1,
      maxTransientRetries: 1,
    });

    const first = await orch.executeStructured({
      taskName: "brand-enrichment",
      systemPrompt: "Return valid JSON",
      userPayload: { hostname: "example.com" },
      schema: TestSchema,
    });

    expect(first.ok).toBe(true);
    expect(first.source).toBe("ai");
    expect(first.internalProviderUsed).toBe("groq");
    expect(first.data).toEqual({ direction: "Nordic Slate", confidence: 0.91 });
    expect(first.attempts[0]?.provider).toBe("google");
    expect(first.attempts[0]?.failureKind).toBe("quota_exhausted");

    // Second request within cooldown must skip Google directly to Groq
    now += 15_000;
    calledUrls.length = 0;
    const second = await orch.executeStructured({
      taskName: "brand-enrichment",
      systemPrompt: "Return valid JSON",
      userPayload: { hostname: "example.org" },
      schema: TestSchema,
    });

    expect(second.internalProviderUsed).toBe("groq");
    expect(calledUrls.some((u) => u.includes("googleapis.com"))).toBe(false);
    expect(calledUrls.some((u) => u.includes("api.groq.com"))).toBe(true);
  });

  it("cascades across all six providers in exact order and falls back to deterministic mode on total outage", async () => {
    const orderVisited: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("googleapis.com")) {
        orderVisited.push("google");
        return new Response("Rate limit", { status: 429 });
      }
      if (url.includes("api.groq.com")) {
        orderVisited.push("groq");
        return new Response("Bad gateway", { status: 503 });
      }
      if (url.includes("api.cloudflare.com")) {
        orderVisited.push("cloudflare");
        return new Response("Forbidden", { status: 403 });
      }
      if (url.includes("api.z.ai")) {
        orderVisited.push("zai");
        return new Response("Timeout", { status: 408 });
      }
      if (url.includes("integrate.api.nvidia.com")) {
        orderVisited.push("nvidia");
        return new Response("Unavailable", { status: 500 });
      }
      if (url.includes("api.cohere.com")) {
        orderVisited.push("cohere");
        return new Response("Quota exceeded", { status: 429 });
      }
      return new Response("Not found", { status: 404 });
    };

    const orch = new AiOrchestrator({
      fetchFn: mockFetch,
      sleepFn: async () => {},
      env: FULL_ENV,
      baseRetryDelayMs: 1,
      maxTransientRetries: 1,
    });

    const outcome = await orch.executeStructured({
      taskName: "cascade-test",
      systemPrompt: "Return valid JSON",
      userPayload: { site: "demo.io" },
      schema: TestSchema,
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.source).toBe("deterministic");
    expect(outcome.data).toBeNull();
    expect(outcome.attempts.map((a) => a.provider)).toEqual([
      "google",
      "groq",
      "cloudflare",
      "zai",
      "nvidia",
      "cohere",
    ]);
    // Verify transient retries ran on groq (503) & zai (408)
    const groqAttempt = outcome.attempts.find((a) => a.provider === "groq");
    expect(groqAttempt?.retriesUsed).toBe(1);
    expect(orderVisited[0]).toBe("google");
    expect(orderVisited[orderVisited.length - 1]).toBe("cohere");
  });

  it("does not trigger provider fallback on invalid caller input", async () => {
    let calls = 0;
    const orch = new AiOrchestrator({
      fetchFn: async () => {
        calls++;
        return new Response("ok", { status: 200 });
      },
      env: FULL_ENV,
    });

    const res = await orch.executeStructured({
      taskName: "",
      systemPrompt: "   ",
      userPayload: null,
      schema: TestSchema,
    });

    expect(res.ok).toBe(false);
    expect(res.abortedReason).toBe("invalid_input");
    expect(res.attempts).toHaveLength(0);
    expect(calls).toBe(0);
  });
});

describe("Single source of truth across Master Prompt, Code Generator, and invisible UI", () => {
  it("reflects exact manual HEX edits and post-selection diff in both Master Prompt and Generated Code", async () => {
    const result = await runUniversalAnalysisPipeline("saas-telemetry", { skipSave: true });
    const selected = result.palettes[0];
    const editedPrimary = "#0E7490";
    const editedCta = "#BE123C";

    const prompt = buildMasterImplementationPrompt({
      analysis: result,
      palette: selected,
      tokenOverrides: { primary: editedPrimary, cta: editedCta },
      baselineTokens: selected.tokens,
      lockedRoles: ["primary"],
      customTokens: [{ id: "ct-1", name: "color-badge-live", group: "Custom", hex: "#047857" }],
      elementOverrides: {
        "el-hero": {
          elementId: "el-hero",
          selector: "section.hero",
          label: "Hero Section",
          background: "#0B1120",
        },
      },
      versionLabel: "Live Studio Test",
    });

    expect(prompt).toContain(editedPrimary);
    expect(prompt).toContain(editedCta);
    expect(prompt).toContain("#0B1120");
    expect(prompt).toContain("Changes Made After Selecting Original Recommendation");
    expect(prompt).toContain("LOCKED");

    const codePkg = buildGeneratedCodePackage({
      analysis: result,
      palette: selected,
      tokenOverrides: { primary: editedPrimary, cta: editedCta },
      customTokens: [{ id: "ct-1", name: "color-badge-live", group: "Custom", hex: "#047857" }],
      elementOverrides: {
        "el-hero": {
          elementId: "el-hero",
          selector: "section.hero",
          label: "Hero Section",
          background: "#0B1120",
        },
      },
      versionLabel: "Live Studio Test",
    });

    expect(codePkg.files.length).toBeGreaterThanOrEqual(6);
    const cssFile = codePkg.files.find((f) => f.path.endsWith("chroma-tokens.css"));
    const tsFile = codePkg.files.find((f) => f.path.endsWith("chromaTheme.ts"));
    expect(cssFile?.content).toContain(`--color-primary: ${editedPrimary}`);
    expect(cssFile?.content).toContain(`--color-cta: ${editedCta}`);
    expect(cssFile?.content).toContain("section.hero");
    expect(tsFile?.content).toContain(editedPrimary);
  });

  it("never exposes AI provider names, API keys, or fallback controls in health endpoint or UI", async () => {
    const res = await healthGet();
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.status).toBe("ok");
    expect(json.aiProvider).toBeUndefined();
    expect(json.aiConfigured).toBeUndefined();
    expect(json.reasoningMode).toBeUndefined();

    const uiFiles = [
      "src/app/settings/page.tsx",
      "src/components/IntelligenceReportView.tsx",
      "src/components/AnalysisWorkspace.tsx",
      "src/components/Navbar.tsx",
    ];
    for (const rel of uiFiles) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(content).not.toMatch(/GROQ|CLOUDFLARE|ZAI|NVIDIA|COHERE|aiProvider|reasoningMode|fallback/i);
    }
  });
});
