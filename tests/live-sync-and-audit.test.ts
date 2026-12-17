import { describe, expect, it } from "vitest";
import { validateTokensAccessibility } from "@/lib/color/accessibility";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { createInitialStudioState, studioReducer } from "@/lib/editor/studio-reducer";
import { buildGeneratedCodePackage } from "@/lib/export/code-generator";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { classifyBrandFromEvidence } from "@/lib/intelligence/brand-classifier";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";
import { buildRecolorOverrideCss } from "@/lib/recolor/recolor-engine";
import type { ExtractedWebsiteEvidence } from "@/types/chroma";

function makeEvidence(overrides: Partial<ExtractedWebsiteEvidence>): ExtractedWebsiteEvidence {
  return {
    url: "https://example-studio.test",
    finalUrl: "https://example-studio.test",
    hostname: "example-studio.test",
    analyzedAt: new Date().toISOString(),
    status: "success",
    statusMessage: "ok",
    captureMethod: "http-fallback",
    structure: {
      domNodes: 120,
      sectionsCount: 4,
      hasHeader: true,
      hasNav: true,
      hasHero: true,
      hasFooter: true,
      navLinksCount: 4,
      buttonCount: 3,
      formCount: 1,
      cardCount: 3,
      imageCount: 2,
      svgCount: 1,
      responsiveViewportChecked: true,
      mobileOverflowDetected: false,
    },
    content: {
      title: "",
      metaDescription: "",
      ogSiteName: "",
      headings: [],
      ctaLabels: [],
      textExcerpt: "",
      language: "en",
    },
    visual: {
      dominantTheme: "light",
      backgroundHex: "#FFFFFF",
      surfaceHex: "#F8FAFC",
      primaryTextHex: "#0F172A",
      accentHexes: [],
      extractedColors: [],
      screenshotColors: [],
      gradients: [],
      borders: [],
      shadowsCount: 0,
      fonts: [{ family: "Inter", usage: "body", sampleSizePx: 16 }],
      cssVariables: {},
      stylesheetsCount: 1,
    },
    ...overrides,
  };
}

describe("Live intelligence accuracy, WCAG recalculation, recolor CSS & state integrity", () => {
  it("does not misclassify generic Inter-font or sparse sites as Technology", () => {
    const sparse = makeEvidence({
      content: {
        title: "Welcome",
        metaDescription: "",
        ogSiteName: "",
        headings: [],
        ctaLabels: [],
        textExcerpt: "",
        language: "en",
      },
    });
    const sparseBrand = classifyBrandFromEvidence(sparse);
    expect(sparseBrand.primaryIndustry.id).toBe("general");

    const bakery = makeEvidence({
      hostname: "artisan-bakery.com",
      content: {
        title: "Solenne Sourdough & Pastry Studio",
        metaDescription: "Fresh seasonal loaves, espresso bar, and custom weekend pastry boxes.",
        ogSiteName: "Solenne Bakery",
        headings: ["Handcrafted Sourdough Daily", "Seasonal Pastry Menu"],
        ctaLabels: ["Order Pickup", "View Menu"],
        textExcerpt: "Freshly baked organic bread, croissants, coffee, and kitchen menu.",
        language: "en",
      },
    });
    const bakeryBrand = classifyBrandFromEvidence(bakery);
    expect(bakeryBrand.primaryIndustry.id).not.toBe("technology");
    expect(bakeryBrand.primaryIndustry.id).toBe("food");
  });

  it("generates 5 distinct recommendation names without repetitive '(Technology)' suffix and genuinely distinct palettes", async () => {
    const healthcare = await runUniversalAnalysisPipeline("healthcare-portal", { skipSave: true });
    expect(healthcare.palettes).toHaveLength(5);

    const names = healthcare.palettes.map((p) => p.name);
    expect(new Set(names).size).toBe(5);
    for (const name of names) {
      expect(name).not.toMatch(/\(Technology\)/i);
    }

    // Confirm distinct perceptual primary hues/colors across pairs
    const p0 = healthcare.palettes[0].tokens.primary.hex;
    const p1 = healthcare.palettes[1].tokens.primary.hex;
    expect(getDeltaE2000(p0, p1)).toBeGreaterThan(8);
  });

  it("recalculates actual WCAG pass/fail counts when a token edit breaks contrast", async () => {
    const res = await runUniversalAnalysisPipeline("saas-telemetry", { skipSave: true });
    const palette = res.palettes[0];
    const baselineReport = validateTokensAccessibility(palette.tokens);
    expect(baselineReport.aaPassCount).toBe(baselineReport.totalChecks);

    // Edit bodyText to low-contrast gray on light surface -> must fail body checks genuinely
    const brokenTokens = {
      ...palette.tokens,
      bodyText: {
        ...palette.tokens.bodyText,
        hex: "#CCCCCC",
      },
    };
    const degradedReport = validateTokensAccessibility(brokenTokens);
    expect(degradedReport.overallPass).toBe(false);
    expect(degradedReport.criticalFailures).toBeGreaterThanOrEqual(2);
    expect(degradedReport.aaPassCount).toBeLessThan(degradedReport.totalChecks);
  });

  it("clears background gradients and maps header, hero, cards, forms, links, buttons, and footer in recolor CSS", async () => {
    const res = await runUniversalAnalysisPipeline("fintech-ledger", { skipSave: true });
    const tokens = res.palettes[0].tokens;
    const css = buildRecolorOverrideCss(tokens, res.extraction.visual.cssVariables);

    expect(css).toContain("background-image: none !important;");
    expect(css).toContain("header, nav, footer");
    expect(css).toContain("header a, nav a");
    expect(css).toContain('[class*="hero"]');
    expect(css).toContain(`background-color: ${tokens.cta.hex} !important;`);
    expect(css).toContain(`background-color: ${tokens.background.hex} !important;`);
  });

  it("keeps state isolated across switching Recommendations 2 -> edit -> Recommendation 4 in Master Prompt and Code Generator", async () => {
    const res = await runUniversalAnalysisPipeline("ecommerce-editorial", { skipSave: true });
    const rec2 = res.palettes[1];
    const rec4 = res.palettes[3];

    let state = createInitialStudioState(rec2.id, rec2.themePolarity, "el-website");
    state = studioReducer(state, {
      type: "SET_TOKEN_VALUES",
      primaryRole: "primary",
      previousHex: rec2.tokens.primary.hex,
      updates: { primary: "#115E59", cta: "#115E59", ctaHover: "#0F4C48", ctaText: "#FFFFFF" },
    });

    const promptRec2 = buildMasterImplementationPrompt({
      analysis: res,
      palette: rec2,
      tokenOverrides: state.present.tokenOverrides,
      customTokens: [],
      elementOverrides: {},
      baselineTokens: rec2.tokens,
    });
    expect(promptRec2).toContain("#115E59");
    expect(promptRec2).toContain(rec2.name);

    // Switch to Recommendation 4 -> stale #115E59 must vanish
    state = studioReducer(state, {
      type: "SELECT_DIRECTION",
      directionId: rec4.id,
      polarity: rec4.themePolarity,
    });
    expect(state.present.tokenOverrides).toEqual({});

    const promptRec4 = buildMasterImplementationPrompt({
      analysis: res,
      palette: rec4,
      tokenOverrides: state.present.tokenOverrides,
      customTokens: [],
      elementOverrides: {},
      baselineTokens: rec4.tokens,
    });
    const codeRec4 = buildGeneratedCodePackage({
      analysis: res,
      palette: rec4,
      tokenOverrides: state.present.tokenOverrides,
      customTokens: [],
      elementOverrides: {},
    });

    expect(promptRec4).toContain(rec4.name);
    expect(promptRec4).toContain(rec4.tokens.primary.hex);
    expect(promptRec4).not.toContain("#115E59");
    const css4 = codeRec4.files.find((f) => f.path.endsWith("chroma-tokens.css"))?.content ?? "";
    expect(css4).toContain(rec4.tokens.primary.hex);
    expect(css4).not.toContain("#115E59");
  });
});
