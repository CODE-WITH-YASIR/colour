import { describe, expect, it } from "vitest";
import { buildDiscoveredElementTree } from "@/lib/analyzer/element-tree";
import { buildEmptyEvidence } from "@/lib/analyzer/website-analyzer";
import { extractAnimationsFromMarkup } from "@/lib/capture/animation-extractor";
import {
  attemptMultiProviderBrowserCapture,
  normalizeRawProviderResponse,
  resetBrowserProviderCircuits,
  type BrowserProviderConfig,
} from "@/lib/capture/browser-providers";
import {
  CAPTURE_CONTRACT_VERSION,
  normalizeCaptureResult,
} from "@/lib/capture/capture-contract";
import { parseCssColor } from "@/lib/color/spaces";
import { createInitialStudioState, studioReducer } from "@/lib/editor/studio-reducer";
import { buildGeneratedCodePackage } from "@/lib/export/code-generator";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import { buildRecolorOverrideCss, buildRecolorPreviewBundle } from "@/lib/recolor/recolor-engine";
import { reconstructPartialWebsiteHtml, reconstructVisualScreenshotHtml } from "@/lib/recolor/website-reconstructor";
import { savePaletteEntry, readStore, deleteSavedPalette } from "@/lib/storage/store";

const DUMMY_PROVIDER: BrowserProviderConfig = {
  id: "primary-browser-service",
  label: "Test Worker",
  httpEndpoint: "https://worker.internal/render",
  timeoutMs: 2000,
};

describe("All 20 Zero-Blank-Canvas Capture, Fallback, Stage & Sync Regression Tests", () => {
  it("1. handles browser provider returning undefined cleanly", () => {
    expect(() => normalizeRawProviderResponse(undefined, DUMMY_PROVIDER, "https://site.test")).toThrow(
      /empty or malformed/i
    );
    const norm = normalizeCaptureResult(undefined, { originalUrl: "https://site.test" });
    expect(norm.version).toBe(CAPTURE_CONTRACT_VERSION);
    expect(norm.kind).toBe("failed");
    expect(norm.errors[0]?.stage).toBe("normalization");
  });

  it("2. handles browser provider returning malformed JSON cleanly", () => {
    expect(() => normalizeRawProviderResponse("<html>bad", DUMMY_PROVIDER, "https://site.test")).toThrow();
    expect(() => normalizeRawProviderResponse({ invalid: true }, DUMMY_PROVIDER, "https://site.test")).toThrow();
    const norm = normalizeCaptureResult("bad-json-string", { originalUrl: "https://site.test" });
    expect(norm.kind).toBe("failed");
  });

  it("3. HTTP fallback missing HTML returns honest unavailable preview (not fake DOM)", () => {
    const emptyExt = buildEmptyEvidence("https://empty.test", "empty.test", "error", "No HTML returned", "http-fallback");
    const bundle = buildRecolorPreviewBundle("", "https://empty.test", emptyExt);
    expect(bundle.available).toBe(false);
    expect(bundle.usableElementCount).toBe(0);
  });

  it("4. HTTP fallback valid HTML renders usable sanitized DOM cleanly", () => {
    const html = `<html><head><title>Valid Static Site</title></head><body><header><nav><a href="/about">About</a></nav></header><main><h1>Studio Precision</h1><p>Structured content block for static validation tests.</p><button>Get Started</button></main><footer>Copyright 2026</footer></body></html>`;
    const ext = buildEmptyEvidence("https://static.test", "static.test", "partial", "Static HTTP OK", "http-fallback");
    ext.content.title = "Valid Static Site";
    ext.content.headings = ["Studio Precision"];
    const bundle = buildRecolorPreviewBundle(html, "https://static.test", ext);
    expect(bundle.available).toBe(true);
    expect(bundle.reconstructed).toBe(false);
    expect(bundle.sanitizedHtml).toContain("Studio Precision");
  });

  it("5 & 6. Malformed HTML/modern relative CSS colors and missing .type fields never throw TypeError", () => {
    // Regression check for the exact culori `consumeCoords` TypeError
    expect(parseCssColor("oklch(from var(--bg) l c h / 0.5)")).toBeNull();
    expect(parseCssColor("rgb(from #000 r g b / 0.2)")).toBeNull();
    expect(parseCssColor("rgb( , , )")).toBeNull();
    expect(parseCssColor("color-mix(in srgb, #111, transparent)")).toBeNull();

    const ext = buildEmptyEvidence("https://weird.test", "weird.test", "partial", "ok", "http-fallback");
    ext.content.headings = ["Recovered Title"];
    const brokenHtml = "<html><body><div><span><<<broken";
    const bundle = buildRecolorPreviewBundle(brokenHtml, "https://weird.test", ext);
    expect(bundle.available).toBe(true);

    // Missing `.type` / `.kind` on raw normalized capture result never throws
    const noType = normalizeCaptureResult({ originalUrl: "https://missing-type.test" }, { originalUrl: "https://missing-type.test" });
    expect(noType.kind).toBe("failed");
    expect(noType.lifecycleState).toBe("FAILED");
  });

  it("7, 8 & 9. Handles missing DOM, missing CSS, and missing screenshot independently", () => {
    // Missing DOM with headings metadata -> partial reconstruction still paints
    const noDom = buildEmptyEvidence("https://nodom.test", "nodom.test", "partial", "DOM sparse", "http-fallback");
    noDom.content.title = "No DOM SPA";
    noDom.content.headings = ["SPA Brand Heading"];
    const b1 = buildRecolorPreviewBundle("<html><body><div id='root'></div></body></html>", "https://nodom.test", noDom);
    expect(b1.available).toBe(true);
    expect(b1.reconstructed).toBe(true);

    // Missing CSS (cssVariables empty) -> static HTML still renders
    const noCss = buildEmptyEvidence("https://nocss.test", "nocss.test", "partial", "No CSS", "http-fallback");
    noCss.visual.cssVariables = {};
    const b2 = buildRecolorPreviewBundle("<html><body><main><h1>Plain Copy</h1><p>Accessible structural body text present cleanly.</p><button>Action</button></main></body></html>", "https://nocss.test", noCss);
    expect(b2.available).toBe(true);

    // Missing screenshot -> DOM/HTML works with screenshots.desktopDataUrl = null
    const noShot = normalizeCaptureResult(
      {
        kind: "full_browser",
        lifecycleState: "FULL_BROWSER_CAPTURE",
        strategy: "local-playwright",
        renderedHtml: "<html><body><h1>DOM OK</h1><p>No screenshot attached.</p></body></html>",
        screenshots: { desktopDataUrl: null, mobileDataUrl: null },
      },
      { originalUrl: "https://noshot.test" }
    );
    expect(noShot.kind).toBe("full_browser");
    expect(noShot.screenshots.desktopDataUrl).toBeNull();
  });

  it("10 & 11. Screenshot succeeds when DOM fails -> Visual reconstruction; DOM succeeds when screenshot fails", () => {
    // 10. Screenshot succeeds while DOM/HTML missing
    const shotOnly = buildEmptyEvidence("https://shotonly.test", "shotonly.test", "partial", "Screenshot only", "playwright-browser");
    shotOnly.visual.desktopScreenshotDataUrl = "data:image/png;base64,iVBORw0KGgo=";
    shotOnly.visual.screenshotColors = [
      {
        hex: "#0F172A",
        count: 10,
        percentage: 60,
        sources: ["screenshot"],
        inferredRole: "background",
        oklch: { l: 0.2, c: 0.03, h: 250 },
      },
    ];
    const visualBundle = buildRecolorPreviewBundle("", "https://shotonly.test", shotOnly);
    expect(visualBundle.available).toBe(true);
    expect(visualBundle.reconstructed).toBe(true);
    expect(visualBundle.sanitizedHtml).toContain("Visual Screenshot Reconstruction");
    expect(reconstructVisualScreenshotHtml(shotOnly)?.elementCount).toBeGreaterThanOrEqual(3);

    // 11. DOM succeeds while screenshot missing -> preserves full DOM HTML
    const domOnlyHtml = "<html><body><header>Brand</header><main><h1>Hydrated Content</h1><p>DOM preserved when screenshot failed.</p></main></body></html>";
    const domOnly = buildEmptyEvidence("https://domonly.test", "domonly.test", "partial", "DOM ok", "playwright-browser");
    domOnly.visual.desktopScreenshotDataUrl = undefined;
    const domBundle = buildRecolorPreviewBundle(domOnlyHtml, "https://domonly.test", domOnly);
    expect(domBundle.available).toBe(true);
    expect(domBundle.sanitizedHtml).toContain("Hydrated Content");
  });

  it("12 & 13. One browser provider fails and another succeeds; all providers fail degrades gracefully", async () => {
    resetBrowserProviderCircuits();
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes("api.cloudflare.com")) {
        return new Response(JSON.stringify({ success: false, errors: [{ message: "Auth error" }] }), { status: 403 });
      }
      if (u.includes("browserless")) {
        return new Response("<html><head><title>Rendered by Browserless</title></head><body><h1>Browserless Live</h1></body></html>", { status: 200 });
      }
      return new Response("Down", { status: 503 });
    }) as typeof fetch;

    try {
      const failOver = await attemptMultiProviderBrowserCapture("https://target.example", undefined, [
        { id: "cloudflare-browser-run", label: "Cloudflare Browser Run", accountId: "acc", authToken: "tok", timeoutMs: 2000 },
        { id: "browserless", label: "Browserless Worker", httpEndpoint: "https://production-sfo.browserless.io", authToken: "bl-tok", timeoutMs: 2000 },
      ]);
      expect(failOver.payload?.strategyUsed).toBe("browserless");
      expect(failOver.payload?.title).toBe("Rendered by Browserless");

      const allFail = await attemptMultiProviderBrowserCapture("https://target.example", undefined, [
        { id: "cloudflare-browser-run", label: "Cloudflare Browser Run", accountId: "acc", authToken: "tok", timeoutMs: 2000 },
      ]);
      expect(allFail.payload).toBeNull();
      expect(allFail.errors.length).toBeGreaterThan(0);
    } finally {
      globalThis.fetch = originalFetch;
      resetBrowserProviderCircuits();
    }
  });

  it("14 & 15. Invalid capture result rejected cleanly; empty reconstruction returns honest empty indicators", () => {
    const invalid = normalizeCaptureResult({ version: "99.0", kind: "unknown" }, { originalUrl: "https://inv.test" });
    expect(invalid.kind).toBe("failed");
    expect(invalid.version).toBe(CAPTURE_CONTRACT_VERSION);

    const emptyExt = buildEmptyEvidence("https://none.test", "none.test", "error", "Failed", "http-fallback");
    expect(buildDiscoveredElementTree("", emptyExt)).toEqual([]);
    const recon = reconstructPartialWebsiteHtml(emptyExt);
    expect(recon.html).toContain("none.test");
  });

  it("16, 17, 18, 19 & 20. Preserves state/saved palettes across failure and keeps live edits, Master Prompt & Code synced", async () => {
    const analysis = await runUniversalAnalysisPipeline("healthcare-portal", { skipSave: true });
    let state = createInitialStudioState(analysis.palettes[1].id, analysis.palettes[1].themePolarity, "el-buttons");

    // 18. Live color edit after capture
    state = studioReducer(state, {
      type: "SET_TOKEN_VALUES",
      primaryRole: "primary",
      previousHex: analysis.palettes[1].tokens.primary.hex,
      updates: { primary: "#0F766E", cta: "#0F766E" },
    });

    // 16 & 17. Snapshot restoration & Saved Palettes remain intact even if another action/failure runs
    state = studioReducer(state, { type: "SAVE_SNAPSHOT", name: "Before Retry" });
    const entryId = `test-save-${Date.now()}`;
    await savePaletteEntry({
      id: entryId,
      savedAt: new Date().toISOString(),
      sourceUrl: analysis.url,
      hostname: analysis.extraction.hostname,
      industryLabel: analysis.brand.primaryIndustry.label,
      palette: analysis.palettes[1],
    });
    const storeAfter = await readStore();
    expect(storeAfter.savedPalettes.some((p) => p.id === entryId)).toBe(true);
    await deleteSavedPalette(entryId);

    const previewCss = buildRecolorOverrideCss(
      {
        ...analysis.palettes[1].tokens,
        primary: { ...analysis.palettes[1].tokens.primary, hex: "#0F766E" },
        cta: { ...analysis.palettes[1].tokens.cta, hex: "#0F766E" },
      },
      analysis.extraction.visual.cssVariables
    );
    expect(previewCss).toContain("#0F766E");

    // 19. Master Prompt uses latest edited color
    const prompt = buildMasterImplementationPrompt({
      analysis,
      palette: analysis.palettes[1],
      tokenOverrides: state.present.tokenOverrides,
      customTokens: [],
      elementOverrides: {},
      baselineTokens: analysis.palettes[1].tokens,
    });
    expect(prompt).toContain("#0F766E");

    // 20. Code Generator uses identical latest edited color
    const codePkg = buildGeneratedCodePackage({
      analysis,
      palette: analysis.palettes[1],
      tokenOverrides: state.present.tokenOverrides,
      customTokens: [],
      elementOverrides: {},
    });
    const css = codePkg.files.find((f) => f.path.endsWith("chroma-tokens.css"))?.content ?? "";
    expect(css).toContain("--color-primary: #0F766E");
    expect(css).toContain("--color-cta: #0F766E");
  }, 20_000);

  it("extracts animations, keyframes, canvas/WebGL, SVG animate, carousels, and motion libraries safely", () => {
    const html = `
      <html>
        <head><style>@keyframes fadeSlide { from { opacity: 0; } to { opacity: 1; } } .btn { transition: background 0.2s ease; }</style></head>
        <body>
          <div data-framer-name="Hero"><svg><animate attributeName="opacity" /></svg></div>
          <div class="carousel" aria-roledescription="carousel"><canvas data-engine="three"></canvas></div>
          <lottie-player src="anim.json"></lottie-player>
        </body>
      </html>
    `;
    const anim = extractAnimationsFromMarkup(html);
    expect(anim.status).toBe("captured");
    expect(anim.keyframes).toContain("fadeSlide");
    expect(anim.animatedSvgCount).toBe(1);
    expect(anim.canvasWebglCount).toBe(1);
    expect(anim.carouselCount).toBe(1);
    expect(anim.libraries).toEqual(expect.arrayContaining(["Framer Motion", "Lottie", "CSS Keyframes", "CSS Transitions"]));
  });
});
