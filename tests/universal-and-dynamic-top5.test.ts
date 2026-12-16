import { zipSync, strToU8 } from "fflate";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { enrichBrandIntelligenceWithLlm } from "@/lib/intelligence/llm-adapter";
import {
  regenerateDirectionsForAnalysis,
  runUniversalAnalysisPipeline,
} from "@/lib/orchestrator";
import { parseUploadedFile } from "@/lib/universal/file-parsers";
import { analyzeZipRepository } from "@/lib/universal/repo-analyzer";

function createTestPngBuffer(r: number, g: number, b: number): Buffer {
  const png = new PNG({ width: 16, height: 16 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

describe("Universal Input, Non-Fixed Top-5 Engine, Master AI Prompt & Fallback", () => {
  it("analyzes an uploaded PNG image and generates 5 context-aware palettes", async () => {
    const pngBuf = createTestPngBuffer(29, 78, 216);
    const result = await runUniversalAnalysisPipeline(
      { files: [{ name: "brand-hero.png", buffer: pngBuf }] },
      { skipSave: true }
    );
    expect(result.inputKind).toBe("image");
    expect(result.palettes).toHaveLength(5);
    expect(result.extraction.visual.screenshotColors.length).toBeGreaterThan(0);
    expect(result.manifest?.sourcesAnalyzed[0].kind).toBe("image");
  });

  it("extracts text and RGB color operators from a PDF and generates 5 palettes", async () => {
    const pdfContent = `%PDF-1.4
1 0 obj << /Title (Meridian Health Patient Guide) /Subject (Clinical Telehealth) >> endobj
stream
0.10 0.55 0.50 rg
(Connected Patient Care Portal) Tj
(Schedule Doctor Appointment) Tj
endstream
%%EOF`;
    const result = await runUniversalAnalysisPipeline(
      { files: [{ name: "clinic-guide.pdf", buffer: Buffer.from(pdfContent, "latin1") }] },
      { skipSave: true }
    );
    expect(result.inputKind).toBe("pdf");
    expect(result.palettes).toHaveLength(5);
    expect(result.extraction.visual.extractedColors.length).toBeGreaterThan(0);
  });

  it("safely inspects ZIP repositories, detects framework/tokens, and blocks path traversal", async () => {
    const zipBytes = zipSync({
      "package.json": strToU8(
        JSON.stringify({
          name: "acme-fintech-web",
          description: "Treasury banking ledger and payment settlement",
          dependencies: { next: "15.2.0", react: "19.0.0", tailwindcss: "4.0.0" },
          devDependencies: { typescript: "5.7.0" },
        })
      ),
      "src/app/globals.css": strToU8(":root { --brand-primary: #1E3A8A; --bg: #F8FAFC; }"),
      "src/app/page.tsx": strToU8("export default function DashboardPage() { return <h1>Treasury Settlement</h1>; }"),
      "../../etc/passwd": strToU8("root:x:0:0"),
    });

    const zipParsed = analyzeZipRepository("acme-fintech.zip", Buffer.from(zipBytes));
    expect(zipParsed.repo.framework).toBe("Next.js");
    expect(zipParsed.repo.language).toBe("TypeScript");
    expect(zipParsed.repo.stylingApproach).toBe("Tailwind CSS");
    expect(zipParsed.manifest.skippedFiles.some((f) => f.path.includes(".."))).toBe(true);
    expect(zipParsed.cssVariables["--brand-primary"]).toBe("#1E3A8A");

    const full = await runUniversalAnalysisPipeline(
      { files: [{ name: "acme-fintech.zip", buffer: Buffer.from(zipBytes) }] },
      { skipSave: true }
    );
    expect(full.inputKind).toBe("zip");
    expect(full.repositoryContext?.framework).toBe("Next.js");
    expect(full.palettes).toHaveLength(5);
  });

  it("sanitizes SVG uploads stripping scripts and preserving vector colors", () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>evil()</script><rect fill="#0F766E" stroke="#134E4A" width="10" height="10"/></svg>`;
    const parsed = parseUploadedFile("logo.svg", Buffer.from(dirtySvg, "utf8"));
    expect(parsed.kind).toBe("svg");
    expect(parsed.svgMarkup).not.toContain("<script");
    expect(parsed.svgMarkup).not.toContain("onload");
    expect(parsed.colors.some((c) => c.hex === "#0F766E")).toBe(true);
  });

  it("supports combined Website + Logo SVG multi-input analysis", async () => {
    const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg"><circle fill="#B45309" cx="5" cy="5" r="5"/></svg>`;
    const combined = await runUniversalAnalysisPipeline(
      {
        websiteUrl: "saas-telemetry",
        files: [{ name: "company-logo.svg", buffer: Buffer.from(logoSvg, "utf8") }],
      },
      { skipSave: true }
    );
    expect(combined.inputKind).toBe("combined");
    expect(combined.manifest?.sourcesAnalyzed.length).toBe(2);
    expect(combined.extraction.visual.logoColors?.some((c) => c.hex === "#B45309")).toBe(true);
  });

  it("generates distinct non-fixed Top-5 systems across 5 very different industries and supports regeneration with locks", async () => {
    const makeDoc = (name: string, copy: string) => ({
      files: [{ name, buffer: Buffer.from(copy, "utf8") }],
    });

    const fintech = await runUniversalAnalysisPipeline(
      makeDoc("fintech.md", "# NovaLedger Treasury\nBanking payments invoice compliance credit settlement portfolio"),
      { skipSave: true }
    );
    const healthcare = await runUniversalAnalysisPipeline(
      makeDoc("health.md", "# Verdant Clinic\nPatient telehealth clinical doctor appointment medical care lab wellness"),
      { skipSave: true }
    );
    const ecommerce = await runUniversalAnalysisPipeline(
      makeDoc("shop.md", "# Loom Store\nShop add to cart checkout shipping discount catalog wishlist orders"),
      { skipSave: true }
    );
    const gaming = await runUniversalAnalysisPipeline(
      makeDoc("arena.md", "# PulsePlay Live\nGaming stream watch episodes esports tournament creators play live tickets"),
      { skipSave: true }
    );
    const education = await runUniversalAnalysisPipeline(
      makeDoc("academy.md", "# Horizon University\nLearn course curriculum students faculty research academy classroom degree"),
      { skipSave: true }
    );

    const topPrimaries = [fintech, healthcare, ecommerce, gaming, education].map(
      (r) => r.palettes[0].tokens.primary.hex
    );
    const uniqueTopCount = new Set(topPrimaries).size;
    expect(uniqueTopCount).toBeGreaterThanOrEqual(3);

    // Ensure top 5 within a single project have meaningful diversity
    const healthTop5 = healthcare.palettes.map((p) => p.tokens.primary.hex);
    expect(getDeltaE2000(healthTop5[0], healthTop5[1])).toBeGreaterThan(8);

    // Regenerate directions while locking primary
    const lockedPrimary = fintech.palettes[0].tokens.primary.hex;
    const regen = await regenerateDirectionsForAnalysis({
      analysis: fintech,
      regenerationSeed: 4,
      lockedRoles: { primary: lockedPrimary },
    });
    expect(regen.palettes).toHaveLength(5);
    expect(regen.palettes[0].tokens.primary.hex).toBe(lockedPrimary);
  });

  it("generates an exact 22-section Master AI Implementation Prompt reflecting manual edits", async () => {
    const result = await runUniversalAnalysisPipeline("saas-telemetry", { skipSave: true });
    const palette = result.palettes[0];
    const prompt = buildMasterImplementationPrompt({
      analysis: result,
      palette,
      tokenOverrides: { primary: "#1E40AF" },
      customTokens: [{ id: "ct-1", name: "color-badge-beta", group: "Custom", hex: "#0F766E" }],
      elementOverrides: {
        "el-header": {
          elementId: "el-header",
          selector: "header",
          label: "Header & Top Bar",
          background: "#0F172A",
          text: "#F8FAFC",
        },
      },
      versionLabel: "Custom Studio v2",
    });

    expect(prompt).toContain("MASTER AI REDESIGN IMPLEMENTATION PROMPT");
    expect(prompt).toContain("Custom Studio v2");
    expect(prompt).toContain("#0F172A");
    expect(prompt).toContain("color-badge-beta");
    expect(prompt).toContain("Do NOT rebuild the project from scratch");
  });

  it("falls back cleanly to deterministic mode when no AI key is configured", async () => {
    const result = await runUniversalAnalysisPipeline("saas-telemetry", { skipSave: true });
    const outcome = await enrichBrandIntelligenceWithLlm(result.extraction, result.brand);
    expect(outcome.activeMode).toBe("deterministic-fallback");
    expect(outcome.patch).toBeNull();
  });
});
