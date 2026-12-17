import crypto from "node:crypto";
import { CaptureResultCache, captureCache } from "@/lib/capture/capture-cache";
import { captureJobManager } from "@/lib/capture/job-queue";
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
  CaptureLifecycleState,
  CaptureTelemetry,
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
  clientKey?: string;
  idempotencyKey?: string;
  bypassCache?: boolean;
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

  const polarityPref = options.polarity ?? "auto";
  const isCacheablePublicUrl = Boolean(
    req.websiteUrl && !req.githubUrl && (!req.files || req.files.length === 0) && !options.bypassCache
  );
  const cacheKey = isCacheablePublicUrl
    ? CaptureResultCache.buildKey(req.websiteUrl!, polarityPref)
    : "";

  if (cacheKey) {
    const cached = captureCache.get(cacheKey);
    if (cached) {
      emit("complete", 100, "Loaded verified cached capture", "Using fresh cached website capture");
      return {
        ...cached,
        id: crypto.randomUUID(),
        capture: cached.capture
          ? { ...cached.capture, cacheHit: true, queueDelayMs: 0 }
          : undefined,
      };
    }

    const inFlight = captureCache.getInFlight(cacheKey);
    if (inFlight) {
      emit("browser", 30, "Coalescing concurrent capture", "Joining active capture job for this URL");
      return inFlight;
    }
  }

  let hostname = "project";
  try {
    if (req.websiteUrl && /^https?:\/\//i.test(req.websiteUrl)) {
      hostname = new URL(req.websiteUrl).hostname;
    } else if (req.websiteUrl) {
      hostname = req.websiteUrl.replace(/[^a-zA-Z0-9.-]/g, "");
    }
  } catch {
    hostname = "project";
  }

  const job = captureJobManager.createOrReuseJob({
    targetUrl: targetSummary,
    hostname,
    clientKey: options.clientKey ?? "local",
    idempotencyKey: options.idempotencyKey,
  });

  const jobPromise = captureJobManager
    .executeWithLease(job, async (signal, queueDelayMs) => {
      emit(
        "security",
        10,
        "Validating inputs & security boundaries",
        `Job ${job.id}: checking SSRF, DNS resolution, archive, and streaming caps`
      );
      const store = await readStore();

      emit(
        "browser",
        25,
        "Capturing website via multi-strategy engine",
        "Attempting live browser render, falling back cleanly to streaming HTTP + CSS extraction if unavailable"
      );
      const {
        inputKind,
        extraction,
        rawHtml,
        manifest,
        repositoryContext,
        websiteCaptureMeta,
      } = await processUniversalInputs({ ...req, signal });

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

      const llmOutcome = await enrichBrandIntelligenceWithLlm(extraction, brand);
      if (llmOutcome.patch) {
        brand = { ...brand, ...llmOutcome.patch };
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
        "Reconstructing isolated preview canvas",
        "Inspecting renderability, applying evidence reconstruction if needed, and instrumenting elements"
      );
      const reconStart = Date.now();
      const recolorPreview = buildRecolorPreviewBundle(rawHtml, extraction.finalUrl, extraction);
      const reconstructionDurationMs = Date.now() - reconStart;

      const meta = websiteCaptureMeta;
      const browserRendered = Boolean(
        meta &&
          (meta.strategyUsed === "cloudflare-browser-run" ||
            meta.strategyUsed === "browserless" ||
            meta.strategyUsed === "primary-browser-service" ||
            meta.strategyUsed === "secondary-browser-service" ||
            meta.strategyUsed === "local-playwright")
      );
      const cssExtracted =
        Object.keys(extraction.visual.cssVariables).length > 0 ||
        extraction.visual.stylesheetsCount > 0 ||
        extraction.visual.extractedColors.length > 0;
      const screenshotCaptured = Boolean(extraction.visual.desktopScreenshotDataUrl);
      const elementCount = extraction.elementTree?.length ?? 0;

      let lifecycleState: CaptureLifecycleState = "READY";
      if (!recolorPreview.available) {
        lifecycleState = "FAILED";
      } else if (recolorPreview.reconstructed) {
        lifecycleState = "PARTIAL_RECONSTRUCTION";
      } else if (browserRendered) {
        lifecycleState = "FULL_BROWSER_CAPTURE";
      } else if (meta?.strategyUsed === "static-http") {
        lifecycleState = "STATIC_HTTP_CAPTURE";
      }

      const capture: CaptureTelemetry = {
        jobId: job.id,
        strategyUsed: recolorPreview.reconstructed
          ? "partial-reconstruction"
          : (meta?.strategyUsed ?? "local-playwright"),
        providerLabel: meta?.providerLabel ?? "Universal Input Pipeline",
        lifecycleState,
        navigationOutcome: extraction.statusMessage,
        failureCategory: meta?.failureCategory,
        renderDurationMs: meta?.renderDurationMs ?? 0,
        extractionDurationMs: meta?.extractionDurationMs ?? 0,
        reconstructionDurationMs,
        queueDelayMs,
        retryCount: job.retryCount,
        cacheHit: false,
        quality: {
          browserRenderingCompleted: browserRendered,
          domExtractionCompleted:
            extraction.structure.domNodes > 0 || extraction.content.headings.length > 0,
          cssExtractionCompleted: cssExtracted,
          screenshotCaptured,
          assetCoverage:
            extraction.structure.imageCount > 0
              ? Math.min(
                  100,
                  Math.round(
                    ((extraction.content.imageUrls?.length ?? 0) /
                      Math.max(1, extraction.structure.imageCount)) *
                      100
                  )
                )
              : 100,
          elementMappingCoverage:
            elementCount > 0 ? Math.min(100, Math.round((elementCount / 12) * 100)) : 0,
          responsiveCaptureCoverage: extraction.structure.responsiveViewportChecked,
        },
        limitations: [
          ...(meta?.limitations ?? []),
          ...(recolorPreview.reconstructed ? [recolorPreview.fidelityReason] : []),
        ],
      };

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
        capture,
        captureResult: meta?.captureResult,
      };

      if (!options.skipSave) {
        await saveAnalysisRecord(result);
      }

      emit(
        "complete",
        100,
        recolorPreview.available ? "Analysis complete" : "Capture completed with limitations",
        capture.navigationOutcome
      );
      return { result };
    })
    .then(({ result }) => result);

  if (cacheKey) {
    captureCache.trackInFlight(cacheKey, jobPromise);
  }

  const finalResult = await jobPromise;
  if (cacheKey) {
    captureCache.set(cacheKey, finalResult);
  }
  return finalResult;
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
