import { z } from "zod";
import { createEmptyAnimationMetadata } from "./animation-extractor";

export const CAPTURE_CONTRACT_VERSION = "1.0.0" as const;

export const CAPTURE_STAGES = [
  "dns_connectivity",
  "navigation",
  "document",
  "js_execution",
  "dom_extraction",
  "css_extraction",
  "asset_extraction",
  "screenshot",
  "animation_capture",
  "responsive_capture",
  "reconstruction",
  "preview_rendering",
] as const;

export type CaptureStageId = (typeof CAPTURE_STAGES)[number];

export const CaptureStageStateSchema = z.object({
  status: z.enum(["ok", "partial", "failed", "skipped"]),
  durationMs: z.number().min(0),
  note: z.string().optional(),
});

export const CaptureErrorItemSchema = z.object({
  stage: z.enum([...CAPTURE_STAGES, "normalization"]),
  code: z.string().min(1),
  message: z.string().min(1),
  retryable: z.boolean(),
});

export const AnimationMetadataSchema = z.object({
  status: z.enum(["captured", "partial", "unavailable"]),
  keyframes: z.array(z.string()),
  transitionCount: z.number().int().min(0),
  animatedSvgCount: z.number().int().min(0),
  canvasWebglCount: z.number().int().min(0),
  carouselCount: z.number().int().min(0),
  libraries: z.array(z.string()),
});

export const CaptureResultSchema = z.object({
  version: z.literal(CAPTURE_CONTRACT_VERSION),
  kind: z.enum([
    "full_browser",
    "static_http",
    "partial_reconstruction",
    "visual_reconstruction",
    "failed",
  ]),
  lifecycleState: z.enum([
    "QUEUED",
    "CAPTURING",
    "FULL_BROWSER_CAPTURE",
    "STATIC_HTTP_CAPTURE",
    "PARTIAL_RECONSTRUCTION",
    "READY",
    "FAILED",
    "CANCELLED",
  ]),
  strategy: z.enum([
    "cloudflare-browser-run",
    "browserless",
    "primary-browser-service",
    "secondary-browser-service",
    "local-playwright",
    "static-http",
    "partial-reconstruction",
    "visual-reconstruction",
    "none",
  ]),
  originalUrl: z.string(),
  finalUrl: z.string(),
  httpStatus: z.number().int().nullable(),
  title: z.string().nullable(),
  renderedHtml: z.string().nullable(),
  domTree: z.array(z.any()),
  computedStyles: z.record(z.string(), z.string()),
  cssResources: z.array(
    z.object({
      url: z.string(),
      bytes: z.number().min(0),
      variableCount: z.number().int().min(0),
    })
  ),
  screenshots: z.object({
    desktopDataUrl: z.string().nullable(),
    mobileDataUrl: z.string().nullable(),
  }),
  assets: z.object({
    imageUrls: z.array(z.string()),
    logoUrl: z.string().nullable(),
    svgCount: z.number().int().min(0),
  }),
  animations: AnimationMetadataSchema,
  responsive: z.object({
    desktopChecked: z.boolean(),
    mobileChecked: z.boolean(),
    mobileOverflowDetected: z.boolean().nullable(),
    breakpoints: z.array(z.string()),
  }),
  elementMapping: z.object({
    mappedCount: z.number().int().min(0),
    totalDomNodes: z.number().int().min(0),
    coveragePct: z.number().min(0).max(100),
  }),
  fidelity: z.object({
    level: z.enum(["exact", "high", "approximate", "unavailable"]),
    reason: z.string(),
    usableElementCount: z.number().int().min(0),
  }),
  warnings: z.array(z.string()),
  errors: z.array(CaptureErrorItemSchema),
  recoveryRecommendations: z.array(z.string()),
  stages: z.record(z.enum(CAPTURE_STAGES), CaptureStageStateSchema),
});

export type CaptureResultContract = z.infer<typeof CaptureResultSchema>;

export function createDefaultStageMap(
  defaultStatus: "ok" | "partial" | "failed" | "skipped" = "skipped"
): CaptureResultContract["stages"] {
  const entries = CAPTURE_STAGES.map((s) => [s, { status: defaultStatus, durationMs: 0 }]);
  return Object.fromEntries(entries) as CaptureResultContract["stages"];
}

/**
 * Single defensive normalization layer validating any browser provider,
 * HTTP fallback, reconstruction, or failure payload against CaptureResultSchema.
 * Never throws on undefined/malformed provider responses or missing `.type` fields.
 */
export function normalizeCaptureResult(
  raw: unknown,
  context: { originalUrl: string; fallbackReason?: string }
): CaptureResultContract {
  const fallback = (): CaptureResultContract => ({
    version: CAPTURE_CONTRACT_VERSION,
    kind: "failed",
    lifecycleState: "FAILED",
    strategy: "none",
    originalUrl: context.originalUrl,
    finalUrl: context.originalUrl,
    httpStatus: null,
    title: null,
    renderedHtml: null,
    domTree: [],
    computedStyles: {},
    cssResources: [],
    screenshots: { desktopDataUrl: null, mobileDataUrl: null },
    assets: { imageUrls: [], logoUrl: null, svgCount: 0 },
    animations: createEmptyAnimationMetadata("unavailable"),
    responsive: {
      desktopChecked: false,
      mobileChecked: false,
      mobileOverflowDetected: null,
      breakpoints: [],
    },
    elementMapping: { mappedCount: 0, totalDomNodes: 0, coveragePct: 0 },
    fidelity: {
      level: "unavailable",
      reason: context.fallbackReason ?? "Capture response failed contract validation.",
      usableElementCount: 0,
    },
    warnings: [],
    errors: [
      {
        stage: "normalization",
        code: "INVALID_CAPTURE_CONTRACT",
        message:
          context.fallbackReason ??
          "Capture adapter returned undefined or non-conforming data; rejected safely.",
        retryable: true,
      },
    ],
    recoveryRecommendations: [
      "Retry capture or upload an HTML file, CSS file, screenshot image, or repository ZIP directly.",
    ],
    stages: createDefaultStageMap("failed"),
  });

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback();
  }

  const record = raw as Record<string, unknown>;
  const safeBase: Record<string, unknown> = {
    ...record,
    version: CAPTURE_CONTRACT_VERSION,
    originalUrl:
      typeof record.originalUrl === "string" && record.originalUrl
        ? record.originalUrl
        : context.originalUrl,
    finalUrl:
      typeof record.finalUrl === "string" && record.finalUrl
        ? record.finalUrl
        : context.originalUrl,
    httpStatus: typeof record.httpStatus === "number" ? record.httpStatus : null,
    title: typeof record.title === "string" ? record.title : null,
    renderedHtml: typeof record.renderedHtml === "string" ? record.renderedHtml : null,
    domTree: Array.isArray(record.domTree) ? record.domTree : [],
    computedStyles:
      record.computedStyles && typeof record.computedStyles === "object" && !Array.isArray(record.computedStyles)
        ? record.computedStyles
        : {},
    cssResources: Array.isArray(record.cssResources) ? record.cssResources : [],
    screenshots:
      record.screenshots && typeof record.screenshots === "object"
        ? {
            desktopDataUrl:
              typeof (record.screenshots as Record<string, unknown>).desktopDataUrl === "string"
                ? (record.screenshots as Record<string, unknown>).desktopDataUrl
                : null,
            mobileDataUrl:
              typeof (record.screenshots as Record<string, unknown>).mobileDataUrl === "string"
                ? (record.screenshots as Record<string, unknown>).mobileDataUrl
                : null,
          }
        : { desktopDataUrl: null, mobileDataUrl: null },
    assets:
      record.assets && typeof record.assets === "object"
        ? {
            imageUrls: Array.isArray((record.assets as Record<string, unknown>).imageUrls)
              ? (record.assets as Record<string, unknown>).imageUrls
              : [],
            logoUrl:
              typeof (record.assets as Record<string, unknown>).logoUrl === "string"
                ? (record.assets as Record<string, unknown>).logoUrl
                : null,
            svgCount: Number((record.assets as Record<string, unknown>).svgCount) || 0,
          }
        : { imageUrls: [], logoUrl: null, svgCount: 0 },
    animations:
      record.animations && typeof record.animations === "object"
        ? { ...createEmptyAnimationMetadata("partial"), ...(record.animations as object) }
        : createEmptyAnimationMetadata("unavailable"),
    responsive:
      record.responsive && typeof record.responsive === "object"
        ? record.responsive
        : {
            desktopChecked: false,
            mobileChecked: false,
            mobileOverflowDetected: null,
            breakpoints: [],
          },
    elementMapping:
      record.elementMapping && typeof record.elementMapping === "object"
        ? record.elementMapping
        : { mappedCount: 0, totalDomNodes: 0, coveragePct: 0 },
    fidelity:
      record.fidelity && typeof record.fidelity === "object"
        ? record.fidelity
        : {
            level: "unavailable",
            reason: "Fidelity metadata unavailable",
            usableElementCount: 0,
          },
    warnings: Array.isArray(record.warnings) ? record.warnings : [],
    errors: Array.isArray(record.errors) ? record.errors : [],
    recoveryRecommendations: Array.isArray(record.recoveryRecommendations)
      ? record.recoveryRecommendations
      : [],
    stages:
      record.stages && typeof record.stages === "object"
        ? { ...createDefaultStageMap("skipped"), ...(record.stages as object) }
        : createDefaultStageMap("skipped"),
  };

  const parsed = CaptureResultSchema.safeParse(safeBase);
  if (!parsed.success) {
    return fallback();
  }
  return parsed.data;
}
