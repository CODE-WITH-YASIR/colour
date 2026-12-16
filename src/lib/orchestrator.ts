import crypto from "node:crypto";
import { extractWebsiteEvidence } from "@/lib/analyzer/website-analyzer";
import { classifyBrandFromEvidence } from "@/lib/intelligence/brand-classifier";
import { enrichBrandIntelligenceWithLlm } from "@/lib/intelligence/llm-adapter";
import { auditExtractedVisualSystem } from "@/lib/intelligence/visual-auditor";
import { buildRecolorPreviewBundle } from "@/lib/recolor/recolor-engine";
import { generateContextualPalettes } from "@/lib/recommendation/palette-generator";
import { DEFAULT_SCORING_WEIGHTS, rankPalettes } from "@/lib/recommendation/palette-ranker";
import { readStore, saveAnalysisRecord } from "@/lib/storage/store";
import type {
  AnalysisProgressEvent,
  ScoringWeights,
  WebsiteAnalysisResult,
} from "@/types/chroma";

export interface AnalyzeOptions {
  weights?: ScoringWeights;
  polarity?: "auto" | "light" | "dark";
  skipSave?: boolean;
}

export async function runWebsiteAnalysisPipeline(
  url: string,
  options: AnalyzeOptions = {},
  onProgress?: (event: AnalysisProgressEvent) => void
): Promise<WebsiteAnalysisResult> {
  const emit = (
    stage: AnalysisProgressEvent["stage"],
    progress: number,
    label: string,
    detail: string
  ) => {
    onProgress?.({ stage, progress, label, detail });
  };

  emit("security", 10, "Validating URL & SSRF boundaries", `Checking scheme, DNS resolution, and private IP rules for ${url}`);
  const store = await readStore();

  emit("browser", 24, "Rendering website in isolated browser", "Capturing desktop & mobile DOM, computed CSS, and viewport screenshots");
  const { extraction, rawHtml } = await extractWebsiteEvidence(url);

  emit("extraction", 45, "Auditing visual system & color distribution", "Quantizing screenshot colors, checking contrast pairs, and mapping CSS tokens");
  const audit = auditExtractedVisualSystem(extraction);

  emit("intelligence", 62, "Inferring brand, industry & audience", "Synthesizing copy semantics, structure, and typography with confidence scores");
  let brand = classifyBrandFromEvidence(extraction);

  if (store.settings.reasoningMode === "auto") {
    const llmPatch = await enrichBrandIntelligenceWithLlm(extraction, brand);
    if (llmPatch) {
      brand = { ...brand, ...llmPatch };
    }
  }

  emit("palettes", 78, "Engineering OKLCH color systems", "Generating 4 context-aware directions across 19 semantic roles and tonal scales");
  const polarity = options.polarity ?? store.settings.defaultThemePolarity;
  const rawPalettes = generateContextualPalettes(extraction, brand, store.feedback, polarity);

  emit("accessibility", 90, "Running WCAG 2.2 AA & scoring gate", "Validating 4.5:1 / 3:1 contrast ratios, CVD separation, and ranking weights");
  const weights = options.weights ?? store.settings.preferredWeights ?? DEFAULT_SCORING_WEIGHTS;
  const palettes = rankPalettes(rawPalettes, brand, weights, store.feedback);

  emit("preview", 96, "Building isolated website recolor sandbox", "Sanitizing DOM snapshot and mapping semantic CSS variable overrides");
  const recolorPreview = buildRecolorPreviewBundle(rawHtml, extraction.finalUrl, extraction);

  const result: WebsiteAnalysisResult = {
    id: crypto.randomUUID(),
    url: extraction.url,
    createdAt: new Date().toISOString(),
    extraction,
    audit,
    brand,
    palettes,
    selectedPaletteId: palettes[0]?.id ?? "",
    recolorPreview,
  };

  if (!options.skipSave) {
    await saveAnalysisRecord(result);
  }

  emit("complete", 100, "Analysis complete", "Design intelligence report ready");
  return result;
}
