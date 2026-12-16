import crypto from "node:crypto";
import { classifyBrandFromEvidence } from "@/lib/intelligence/brand-classifier";
import { enrichBrandIntelligenceWithLlm } from "@/lib/intelligence/llm-adapter";
import { auditExtractedVisualSystem } from "@/lib/intelligence/visual-auditor";
import { buildRecolorPreviewBundle } from "@/lib/recolor/recolor-engine";
import { generateContextualPalettes } from "@/lib/recommendation/palette-generator";
import {
  DEFAULT_SCORING_WEIGHTS,
  scorePalette,
  selectDiverseTopPalettes,
} from "@/lib/recommendation/palette-ranker";
import { readStore, saveAnalysisRecord } from "@/lib/storage/store";
import {
  processUniversalInputs,
  type UniversalInputRequest,
} from "@/lib/universal/universal-intake";
import type {
  AnalysisProgressEvent,
  RecommendedPalette,
  ScoringWeights,
  SemanticRoleKey,
  WebsiteAnalysisResult,
} from "@/types/chroma";

export interface AnalyzeOptions {
  weights?: ScoringWeights;
  polarity?: "auto" | "light" | "dark";
  skipSave?: boolean;
  regenerationSeed?: number;
}

export async function runUniversalAnalysisPipeline(
  input: string | UniversalInputRequest,
  options: AnalyzeOptions = {},
  onProgress?: (event: AnalysisProgressEvent) => void
): Promise<WebsiteAnalysisResult> {
  const req: UniversalInputRequest =
    typeof input === "string" ? { websiteUrl: input } : input;

  const targetSummary =
    req.websiteUrl ||
    req.githubUrl ||
    req.files?.map((f) => f.name).join(", ") ||
    "project";

  const emit = (
    stage: AnalysisProgressEvent["stage"],
    progress: number,
    label: string,
    detail: string
  ) => {
    onProgress?.({ stage, progress, label, detail });
  };

  emit(
    "security",
    10,
    "Validating inputs & security boundaries",
    `Inspecting ${targetSummary} under SSRF, archive, and file-size safeguards`
  );
  const store = await readStore();

  emit(
    "browser",
    25,
    "Extracting design & technical evidence",
    "Acquiring rendered DOM, repository architecture, images, documents, and CSS tokens"
  );
  const { inputKind, extraction, rawHtml, manifest, repositoryContext } =
    await processUniversalInputs(req);

  emit(
    "extraction",
    45,
    "Auditing existing visual system",
    "Separating UI colors from image tones, detecting duplicates, and checking baseline contrast"
  );
  const audit = auditExtractedVisualSystem(extraction);

  emit(
    "intelligence",
    62,
    "Inferring brand, audience & design context",
    "Synthesizing industry, positioning, and conversion goals from verified project evidence"
  );
  let brand = classifyBrandFromEvidence(extraction);

  if (store.settings.reasoningMode === "auto") {
    const llmOutcome = await enrichBrandIntelligenceWithLlm(extraction, brand);
    if (llmOutcome.patch) {
      brand = { ...brand, ...llmOutcome.patch };
    }
  }

  emit(
    "palettes",
    78,
    "Exploring OKLCH search space & scoring candidates",
    "Generating broad context-specific candidates across hues, harmonies, and polarities"
  );
  const polarity = options.polarity ?? store.settings.defaultThemePolarity;
  const candidatePool = generateContextualPalettes(
    extraction,
    brand,
    store.feedback,
    polarity,
    { regenerationSeed: options.regenerationSeed }
  );

  emit(
    "accessibility",
    90,
    "Applying 15-criterion adaptive ranker & WCAG 2.2 AA gate",
    "Selecting Top 5 genuinely distinct systems plus runner-up alternatives"
  );
  const weights = options.weights ?? store.settings.preferredWeights ?? DEFAULT_SCORING_WEIGHTS;
  const scoredPool = candidatePool
    .map((cand) => ({
      ...cand,
      scores: scorePalette(cand, brand, weights, store.feedback, extraction),
    }))
    .sort((a, b) => {
      if (a.scores.accessibilityGatePassed !== b.scores.accessibilityGatePassed) {
        return a.scores.accessibilityGatePassed ? -1 : 1;
      }
      return b.scores.overallScore - a.scores.overallScore;
    });

  const { top, alternatives } = selectDiverseTopPalettes(scoredPool, 5);

  emit(
    "preview",
    96,
    "Preparing live design preview sandbox",
    "Instrumenting semantic element selectors and non-destructive CSS overrides"
  );
  const recolorPreview = buildRecolorPreviewBundle(rawHtml, extraction.finalUrl, extraction);

  const result: WebsiteAnalysisResult = {
    id: crypto.randomUUID(),
    url: extraction.url,
    createdAt: new Date().toISOString(),
    inputKind,
    manifest,
    repositoryContext,
    extraction,
    audit,
    brand,
    palettes: top,
    alternativePalettes: alternatives,
    selectedPaletteId: top[0]?.id ?? "",
    recolorPreview,
  };

  if (!options.skipSave) {
    await saveAnalysisRecord(result);
  }

  emit("complete", 100, "Analysis complete", "Design intelligence studio ready");
  return result;
}

/**
 * Backwards-compatible alias for single-URL callers & tests.
 */
export async function runWebsiteAnalysisPipeline(
  url: string,
  options: AnalyzeOptions = {},
  onProgress?: (event: AnalysisProgressEvent) => void
): Promise<WebsiteAnalysisResult> {
  return runUniversalAnalysisPipeline({ websiteUrl: url }, options, onProgress);
}

/**
 * Regenerates 5 fresh, context-aware palettes + alternatives for an existing
 * analysis using a new exploration seed while preserving locked semantic roles.
 */
export async function regenerateDirectionsForAnalysis(params: {
  analysis: WebsiteAnalysisResult;
  regenerationSeed: number;
  lockedRoles?: Partial<Record<SemanticRoleKey, string>>;
  preferredPolarity?: "auto" | "light" | "dark";
}): Promise<{ palettes: RecommendedPalette[]; alternativePalettes: RecommendedPalette[] }> {
  const store = await readStore();
  const pool = generateContextualPalettes(
    params.analysis.extraction,
    params.analysis.brand,
    store.feedback,
    params.preferredPolarity ?? store.settings.defaultThemePolarity,
    {
      regenerationSeed: params.regenerationSeed,
      lockedRoles: params.lockedRoles,
    }
  );

  const weights = store.settings.preferredWeights ?? DEFAULT_SCORING_WEIGHTS;
  const scored = pool
    .map((cand) => ({
      ...cand,
      scores: scorePalette(
        cand,
        params.analysis.brand,
        weights,
        store.feedback,
        params.analysis.extraction
      ),
    }))
    .sort((a, b) => {
      if (a.scores.accessibilityGatePassed !== b.scores.accessibilityGatePassed) {
        return a.scores.accessibilityGatePassed ? -1 : 1;
      }
      return b.scores.overallScore - a.scores.overallScore;
    });

  const { top, alternatives } = selectDiverseTopPalettes(scored, 5);
  return { palettes: top, alternativePalettes: alternatives };
}
