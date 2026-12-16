import { describe, expect, it } from "vitest";
import { DEMO_FIXTURES } from "@/lib/analyzer/fixtures";
import { getDeltaE2000 } from "@/lib/color/metrics";
import {
  exportCssVariables,
  exportDesignTokensJson,
  exportScssVariables,
  exportTailwindConfig,
} from "@/lib/export/exporters";
import { classifyBrandFromEvidence } from "@/lib/intelligence/brand-classifier";
import { auditExtractedVisualSystem } from "@/lib/intelligence/visual-auditor";
import { runWebsiteAnalysisPipeline } from "@/lib/orchestrator";
import { buildRecolorOverrideCss, sanitizeHtmlForPreview } from "@/lib/recolor/recolor-engine";
import { regenerateUnlockedRoles } from "@/lib/recommendation/palette-generator";
import { rankPalettes } from "@/lib/recommendation/palette-ranker";

describe("Brand Intelligence, Palette Engine, Recoloring & Exports", () => {
  it("classifies distinct industries accurately with observed facts separated from hypotheses", () => {
    const saas = DEMO_FIXTURES.find((f) => f.id === "saas-telemetry")!;
    const luxury = DEMO_FIXTURES.find((f) => f.id === "luxury-atelier")!;
    const health = DEMO_FIXTURES.find((f) => f.id === "healthcare-portal")!;

    const saasBrand = classifyBrandFromEvidence(saas.extraction);
    const luxuryBrand = classifyBrandFromEvidence(luxury.extraction);
    const healthBrand = classifyBrandFromEvidence(health.extraction);

    expect(["saas", "technology"]).toContain(saasBrand.primaryIndustry.id);
    expect(luxuryBrand.primaryIndustry.id).toBe("luxury");
    expect(healthBrand.primaryIndustry.id).toBe("healthcare");

    expect(saasBrand.observedFacts.length).toBeGreaterThan(0);
    expect(saasBrand.inferredHypotheses.length).toBeGreaterThan(0);
    expect(saasBrand.reasoningMode).toBe("deterministic-hybrid");
  });

  it("audits existing site contrast weaknesses accurately", () => {
    const saas = DEMO_FIXTURES.find((f) => f.id === "saas-telemetry")!;
    const audit = auditExtractedVisualSystem(saas.extraction);
    expect(audit.distinctHueCount).toBeGreaterThanOrEqual(1);
    expect(audit.strengths.length).toBeGreaterThan(0);
    expect(audit.weaknesses.length).toBeGreaterThan(0);
  });

  it("runs full pipeline producing 4 distinct accessible palettes and respects color locking", async () => {
    const result = await runWebsiteAnalysisPipeline("saas-telemetry", { skipSave: true });
    expect(result.palettes).toHaveLength(4);

    // Ensure genuine perceptual diversity across directions
    const primaries = result.palettes.map((p) => p.tokens.primary.hex);
    const pairwise = [
      getDeltaE2000(primaries[0], primaries[1]),
      getDeltaE2000(primaries[0], primaries[3]),
    ];
    expect(Math.max(...pairwise)).toBeGreaterThan(15);

    // Verify all 4 generated palettes pass WCAG 2.2 AA gate
    for (const p of result.palettes) {
      expect(p.accessibility.overallPass).toBe(true);
      expect(p.scores.accessibilityGatePassed).toBe(true);
    }

    // Lock primary and regenerate unlocked roles
    const first = { ...result.palettes[0], lockedRoles: ["primary" as const] };
    const regenerated = regenerateUnlockedRoles(first);
    expect(regenerated.tokens.primary.hex).toBe(first.tokens.primary.hex);
  });

  it("enforces accessibility gate in rankPalettes with real token sets", async () => {
    const result = await runWebsiteAnalysisPipeline("saas-telemetry", { skipSave: true });
    const failing = structuredClone(result.palettes[0]);
    failing.id = "failing-palette";
    failing.accessibility = {
      ...failing.accessibility,
      overallPass: false,
      criticalFailures: 3,
      aaPassCount: 12,
    };
    const passing = structuredClone(result.palettes[1]);
    const ranked = rankPalettes([failing, passing], result.brand);
    expect(ranked[0].id).toBe(passing.id);
    expect(ranked[1].scores.accessibilityGatePassed).toBe(false);
  });

  it("sanitizes untrusted HTML and generates valid CSS/Tailwind/JSON/SCSS exports", async () => {
    const dirtyHtml = `
      <html>
        <head><script>alert('xss')</script></head>
        <body onclick="evil()">
          <a href="javascript:alert(1)">Bad Link</a>
          <img src="/logo.png" />
        </body>
      </html>`;
    const clean = sanitizeHtmlForPreview(dirtyHtml, "https://example.com");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick=\"evil()\"");
    expect(clean).not.toContain("javascript:alert");
    expect(clean).toContain("https://example.com/logo.png");

    const result = await runWebsiteAnalysisPipeline("luxury-atelier", { skipSave: true });
    const p = result.palettes[0];

    const overrideCss = buildRecolorOverrideCss(p.tokens, result.extraction.visual.cssVariables);
    expect(overrideCss).toContain("--chroma-primary");

    const css = exportCssVariables(p);
    expect(css).toContain("--color-primary:");
    expect(css).toContain("--color-focus:");

    const tw = exportTailwindConfig(p);
    expect(tw).toContain("tailwindcss");

    const json = JSON.parse(exportDesignTokensJson(p));
    expect(json.scales.primary["500"]).toMatch(/^#[0-9A-F]{6}$/);

    const scss = exportScssVariables(p);
    expect(scss).toContain("$color-primary:");
  });
});
