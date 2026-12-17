import { describe, expect, it } from "vitest";
import { buildDiscoveredElementTree } from "@/lib/analyzer/element-tree";
import { buildEmptyEvidence } from "@/lib/analyzer/website-analyzer";
import {
  attemptMultiProviderBrowserCapture,
  resetBrowserProviderCircuits,
} from "@/lib/capture/browser-providers";
import { CaptureResultCache } from "@/lib/capture/capture-cache";
import { BoundedCaptureJobManager } from "@/lib/capture/job-queue";
import { buildRecolorPreviewBundle, sanitizeHtmlForPreview } from "@/lib/recolor/recolor-engine";
import { inspectHtmlRenderability } from "@/lib/recolor/website-reconstructor";
import { safeExternalFetch } from "@/lib/security/ssrf-guard";
import type { WebsiteAnalysisResult } from "@/types/chroma";

describe("Blank-canvas regression, partial reconstruction & honest capture hardening", () => {
  it("prevents blank canvas when http-fallback returns an empty React/Next CSR shell (permanent regression test)", () => {
    const spaShellHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Meridian Clinical Trial Portal</title>
          <meta name="description" content="Enroll and track patient clinical visits securely." />
          <style>:root { --brand-primary: #0F766E; --surface: #F0FDFA; }</style>
        </head>
        <body>
          <div id="__next"></div>
          <script src="/static/chunks/main.js"></script>
        </body>
      </html>
    `;

    const extraction = buildEmptyEvidence(
      "https://meridian-trials.org",
      "meridian-trials.org",
      "partial",
      "Analyzed via static HTTP + stylesheet extraction.",
      "http-fallback"
    );
    extraction.content.title = "Meridian Clinical Trial Portal";
    extraction.content.metaDescription = "Enroll and track patient clinical visits securely.";
    extraction.content.headings = ["Meridian Clinical Trial Portal", "Patient Onboarding"];
    extraction.content.ctaLabels = ["Enroll Now"];
    extraction.visual.cssVariables = { "--brand-primary": "#0F766E", "--surface": "#F0FDFA" };

    const stripped = sanitizeHtmlForPreview(spaShellHtml, "https://meridian-trials.org");
    const renderCheck = inspectHtmlRenderability(stripped);
    expect(renderCheck.renderable).toBe(false);
    expect(renderCheck.isLikelyEmptySpaShell).toBe(true);

    const bundle = buildRecolorPreviewBundle(spaShellHtml, "https://meridian-trials.org", extraction);
    expect(bundle.available).toBe(true);
    expect(bundle.reconstructed).toBe(true);
    expect(bundle.usableElementCount).toBeGreaterThanOrEqual(3);
    expect(bundle.sanitizedHtml).toContain("Meridian Clinical Trial Portal");
    expect(bundle.sanitizedHtml).toContain("Enroll Now");
    expect(bundle.sanitizedHtml).toContain('data-chroma-reconstructed="true"');
    expect(bundle.sanitizedHtml).toContain('data-chroma-el="el-hero"');
  });

  it("returns unavailable (not fake cards) and empty elementTree when target capture completely fails", () => {
    const blocked = buildEmptyEvidence(
      "https://protected.example",
      "protected.example",
      "blocked",
      "Target site returned protection challenge (HTTP 403).",
      "http-fallback"
    );
    const tree = buildDiscoveredElementTree("", blocked);
    expect(tree).toEqual([]);

    const bundle = buildRecolorPreviewBundle("<html><body>Access Denied</body></html>", "https://protected.example", blocked);
    expect(bundle.available).toBe(false);
    expect(bundle.usableElementCount).toBe(0);
  });

  it("blocks SSRF redirects hop-by-hop before contacting internal/metadata IPs and caps streaming bytes", async () => {
    const requestedUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const u = String(input);
      requestedUrls.push(u);
      if (u.startsWith("https://public.example")) {
        return new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        });
      }
      return new Response("SHOULD_NOT_REACH_INTERNAL", { status: 200 });
    };

    await expect(
      safeExternalFetch("https://public.example/", {
        fetchFn: mockFetch,
        validateDnsFn: async (u) => {
          if (u.includes("public.example")) {
            return { allowed: true, normalizedUrl: u, hostname: "public.example", resolvedIps: ["93.184.216.34"] };
          }
          return { allowed: false, reason: "Blocked metadata IP" };
        },
      })
    ).rejects.toThrow(/SSRF|Blocked/i);

    expect(requestedUrls).toEqual(["https://public.example/"]);

    // Verify incremental streaming truncation
    const largeChunk = new Uint8Array(2048).fill(65);
    const streamRes = await safeExternalFetch("https://stream.example/", {
      maxBytes: 512,
      validateDnsFn: async (u) => ({
        allowed: true,
        normalizedUrl: u,
        hostname: "stream.example",
        resolvedIps: ["93.184.216.34"],
      }),
      fetchFn: async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(largeChunk);
              controller.enqueue(largeChunk);
              controller.close();
            },
          }),
          { status: 200, headers: { "content-type": "text/html" } }
        ),
    });
    expect(streamRes.truncated).toBe(true);
    expect(streamRes.bytesRead).toBe(512);
  });

  it("opens Primary Browser circuit after failures and falls back cleanly to Secondary Browser Service", async () => {
    resetBrowserProviderCircuits();
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes("primary-worker.internal")) {
        return new Response("Primary down", { status: 503 });
      }
      if (u.includes("secondary-worker.internal")) {
        return new Response(
          JSON.stringify({
            finalUrl: "https://target.example",
            httpStatus: 200,
            rawHtml: "<html><body><header>Brand</header><main><h1>Target Live</h1><p>Full SPA rendered via secondary worker.</p></main></body></html>",
            title: "Target Live",
            headings: ["Target Live"],
            domNodes: 42,
            hasHeader: true,
            hasHero: true,
            bodyText: "Full SPA rendered cleanly via secondary worker.",
          }),
          { status: 200 }
        );
      }
      return new Response("Unexpected", { status: 404 });
    }) as typeof fetch;

    try {
      const providers = [
        {
          id: "primary-browser-service" as const,
          label: "Primary Worker",
          httpEndpoint: "https://primary-worker.internal/render",
          timeoutMs: 2000,
        },
        {
          id: "secondary-browser-service" as const,
          label: "Secondary Worker",
          httpEndpoint: "https://secondary-worker.internal/render",
          timeoutMs: 2000,
        },
      ];

      const res = await attemptMultiProviderBrowserCapture("https://target.example", undefined, providers);
      expect(res.payload).not.toBeNull();
      expect(res.payload?.strategyUsed).toBe("secondary-browser-service");
      expect(res.attemptedProviders).toEqual(["primary-browser-service", "secondary-browser-service"]);
    } finally {
      globalThis.fetch = originalFetch;
      resetBrowserProviderCircuits();
    }
  });

  it("enforces bounded async queue, cancellation, rate limiting, metrics & safe caching", async () => {
    const queue = new BoundedCaptureJobManager({
      maxConcurrentCaptures: 2,
      maxPerDomain: 1,
      maxQueueDepth: 10,
      maxPerUserPerMinute: 3,
    });

    expect(queue.checkRateLimit("user-1").allowed).toBe(true);
    expect(queue.checkRateLimit("user-1").allowed).toBe(true);
    expect(queue.checkRateLimit("user-1").allowed).toBe(true);
    const overLimit = queue.checkRateLimit("user-1");
    expect(overLimit.allowed).toBe(false);

    const job = queue.createOrReuseJob({
      targetUrl: "https://cancel-me.example",
      hostname: "cancel-me.example",
      clientKey: "user-2",
    });
    expect(job.lifecycleState).toBe("QUEUED");
    expect(queue.cancelJob(job.id)).toBe(true);
    expect(queue.getJob(job.id)?.lifecycleState).toBe("CANCELLED");

    const cache = new CaptureResultCache();
    const failedResult = {
      extraction: buildEmptyEvidence("https://f.example", "f.example", "blocked", "blocked", "http-fallback"),
      recolorPreview: { available: false },
    } as unknown as WebsiteAnalysisResult;
    const key = CaptureResultCache.buildKey("https://f.example", "auto");
    cache.set(key, failedResult);
    expect(cache.get(key)).toBeNull();
  });
});
