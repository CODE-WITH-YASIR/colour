import { getContrastRatio, getDeltaE2000, getHueDistance } from "@/lib/color/metrics";
import { INDUSTRY_KNOWLEDGE_BASE } from "@/lib/knowledge/industries";
import type {
  BrandIntelligence,
  ExtractedWebsiteEvidence,
  FeedbackEvent,
  PaletteScores,
  RecommendedPalette,
  ScoringWeights,
} from "@/types/chroma";

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  brandRelevance: 0.11,
  industrySuitability: 0.1,
  audienceAlignment: 0.08,
  colorHarmony: 0.08,
  perceptualBalance: 0.08,
  visualHierarchy: 0.09,
  textReadability: 0.1,
  accessibility: 0.12,
  componentCompatibility: 0.05,
  originality: 0.04,
  visualDistinction: 0.04,
  themeAdaptability: 0.03,
  responsiveReadability: 0.03,
  chartSuitability: 0.02,
  designConsistency: 0.03,
};

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Adapts the 15 evaluation criteria weights to the specific project context.
 * Healthcare/Gov/Edu prioritize readability & accessibility; Entertainment/Creative
 * prioritize visual distinction & originality; FinTech/SaaS prioritize charts & hierarchy.
 */
export function getAdaptiveWeightsForProject(
  brand: BrandIntelligence,
  extraction?: ExtractedWebsiteEvidence,
  baseWeights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): ScoringWeights {
  const w: ScoringWeights = { ...baseWeights };
  const id = brand.primaryIndustry.id;

  if (id === "healthcare" || id === "government" || id === "education") {
    w.accessibility += 0.06;
    w.textReadability += 0.05;
    w.responsiveReadability = (w.responsiveReadability ?? 0.03) + 0.03;
    w.originality = Math.max(0.02, w.originality - 0.02);
  } else if (id === "entertainment" || id === "portfolio" || id === "fashion") {
    w.visualDistinction = (w.visualDistinction ?? 0.04) + 0.05;
    w.originality += 0.04;
    w.themeAdaptability = (w.themeAdaptability ?? 0.03) + 0.02;
  } else if (id === "finance" || id === "saas" || id === "technology") {
    w.chartSuitability = (w.chartSuitability ?? 0.02) + 0.04;
    w.componentCompatibility = (w.componentCompatibility ?? 0.05) + 0.04;
    w.visualHierarchy += 0.03;
  }

  if ((extraction?.structure.cardCount ?? 0) >= 3 || (extraction?.structure.formCount ?? 0) >= 1) {
    w.componentCompatibility = (w.componentCompatibility ?? 0.05) + 0.02;
  }

  return w;
}

/**
 * Evaluates a candidate palette across 15 context-dependent criteria.
 * Enforces a non-overridable WCAG 2.2 AA accessibility gate.
 */
export function scorePalette(
  palette: RecommendedPalette,
  brand: BrandIntelligence,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  feedbackSignals: FeedbackEvent[] = [],
  extraction?: ExtractedWebsiteEvidence
): PaletteScores {
  const industry = INDUSTRY_KNOWLEDGE_BASE[brand.primaryIndustry.id];
  const secondaryIndustry = brand.secondaryIndustries[0]
    ? INDUSTRY_KNOWLEDGE_BASE[brand.secondaryIndustries[0].id]
    : null;
  const { tokens, accessibility } = palette;

  const pHue = tokens.primary.oklch.h;
  const targetRanges = [
    ...industry.preferredHueRanges,
    ...(secondaryIndustry?.preferredHueRanges ?? []),
  ];
  const minHueDist = Math.min(
    ...targetRanges.map((r) => {
      const mid = (r.min + r.max) / 2;
      return getHueDistance(pHue, mid);
    })
  );
  const chromaInBounds =
    tokens.primary.oklch.c >= industry.chromaEnvelope.min &&
    tokens.primary.oklch.c <= industry.chromaEnvelope.max + 0.035;
  const industrySuitability = clampScore(
    94 - minHueDist * 0.42 + (chromaInBounds ? 5 : -7)
  );

  const polarityMatchesBias =
    industry.lightnessBias === "balanced" ||
    industry.lightnessBias === palette.themePolarity;
  const harmonyMatches = industry.recommendedHarmonies.includes(palette.harmony);
  const brandRelevance = clampScore(
    78 + (polarityMatchesBias ? 10 : -3) + (harmonyMatches ? 9 : 2)
  );

  const audienceAlignment = clampScore(
    80 + (accessibility.overallPass ? 12 : -18) + (tokens.bodyText.oklch.c < 0.025 ? 4 : -4)
  );

  const pVsS = getDeltaE2000(tokens.primary.hex, tokens.secondary.hex);
  const pVsA = getDeltaE2000(tokens.primary.hex, tokens.accent.hex);
  const colorHarmony = clampScore(
    74 + (pVsS >= 10 && pVsS <= 48 ? 12 : 4) + (pVsA >= 16 ? 10 : 2)
  );

  const bgChromaLow = tokens.background.oklch.c <= 0.022;
  const surfaceDelta = getDeltaE2000(tokens.surface.hex, tokens.background.hex);
  const perceptualBalance = clampScore(
    72 + (bgChromaLow ? 16 : -10) + (surfaceDelta >= 2.0 && surfaceDelta <= 13 ? 10 : 3)
  );

  const ctaVsSurface = getContrastRatio(tokens.cta.hex, tokens.surface.hex);
  const headingVsBody = Math.abs(tokens.headingText.oklch.l - tokens.bodyText.oklch.l);
  const visualHierarchy = clampScore(
    74 + (ctaVsSurface >= 3.0 ? 14 : 4) + (headingVsBody >= 0.05 ? 8 : 3)
  );

  const bodyRatio = getContrastRatio(tokens.bodyText.hex, tokens.surface.hex);
  const mutedRatio = getContrastRatio(tokens.mutedText.hex, tokens.background.hex);
  const textReadability = clampScore(
    Math.min(100, (bodyRatio / 7) * 58 + (mutedRatio / 4.5) * 38)
  );

  const passFraction = accessibility.aaPassCount / Math.max(1, accessibility.totalChecks);
  const accessibilityScore = clampScore(passFraction * 100 - accessibility.criticalFailures * 12);

  const borderVsSurface = getContrastRatio(tokens.border.hex, tokens.surface.hex);
  const componentCompatibility = clampScore(
    76 + (borderVsSurface >= 1.15 ? 10 : 2) + (ctaVsSurface >= 3.0 ? 10 : 3)
  );

  const existingAccentHex = extraction?.visual.accentHexes[0];
  const existingDelta = existingAccentHex ? getDeltaE2000(existingAccentHex, tokens.primary.hex) : 25;
  const likedMatches = feedbackSignals.filter(
    (f) => f.signal === "like" && typeof f.primaryHue === "number" && getHueDistance(f.primaryHue, pHue) < 28
  ).length;
  const originality = clampScore(
    74 +
      (palette.harmony !== "neutral-based" ? 9 : 4) +
      (existingDelta >= 12 && existingDelta <= 55 ? 8 : 2) +
      Math.min(10, likedMatches * 5)
  );

  const visualDistinction = clampScore(
    72 + Math.min(20, pVsA * 0.4) + (tokens.cta.hex !== tokens.secondary.hex ? 6 : 0)
  );

  const themeAdaptability = clampScore(
    palette.counterpartAccessibility.overallPass ? 94 : 68
  );

  const responsiveReadability = clampScore(
    bodyRatio >= 6.5 && mutedRatio >= 4.6 ? 94 : bodyRatio >= 4.5 ? 82 : 52
  );

  const chartColors = palette.extendedTokens?.charts ?? [];
  let chartMinDelta = 18;
  if (chartColors.length >= 2) {
    chartMinDelta = getDeltaE2000(chartColors[0], chartColors[1]);
  }
  const chartSuitability = clampScore(
    74 + Math.min(22, chartMinDelta * 0.65)
  );

  const designConsistency = clampScore(
    82 + (tokens.focusRing.hex !== tokens.border.hex ? 8 : 0) + (palette.counterpartAccessibility.overallPass ? 8 : 0)
  );

  const adaptive = getAdaptiveWeightsForProject(brand, extraction, weights);
  const pairs: Array<[number, number]> = [
    [brandRelevance, adaptive.brandRelevance],
    [industrySuitability, adaptive.industrySuitability],
    [audienceAlignment, adaptive.audienceAlignment],
    [colorHarmony, adaptive.colorHarmony],
    [perceptualBalance, adaptive.perceptualBalance],
    [visualHierarchy, adaptive.visualHierarchy],
    [textReadability, adaptive.textReadability],
    [accessibilityScore, adaptive.accessibility],
    [componentCompatibility, adaptive.componentCompatibility ?? 0.05],
    [originality, adaptive.originality],
    [visualDistinction, adaptive.visualDistinction ?? 0.04],
    [themeAdaptability, adaptive.themeAdaptability ?? 0.03],
    [responsiveReadability, adaptive.responsiveReadability ?? 0.03],
    [chartSuitability, adaptive.chartSuitability ?? 0.02],
    [designConsistency, adaptive.designConsistency],
  ];

  const weightSum = pairs.reduce((acc, [, wt]) => acc + wt, 0) || 1;
  let weightedOverall =
    pairs.reduce((acc, [sc, wt]) => acc + sc * wt, 0) / weightSum;

  const accessibilityGatePassed = accessibility.overallPass;
  if (!accessibilityGatePassed) {
    weightedOverall = Math.min(64, weightedOverall - accessibility.criticalFailures * 9);
  }

  return {
    brandRelevance,
    industrySuitability,
    audienceAlignment,
    colorHarmony,
    perceptualBalance,
    visualHierarchy,
    textReadability,
    accessibility: accessibilityScore,
    componentCompatibility,
    originality,
    visualDistinction,
    themeAdaptability,
    responsiveReadability,
    chartSuitability,
    designConsistency,
    overallScore: clampScore(weightedOverall),
    accessibilityGatePassed,
    rankingExplanation: accessibilityGatePassed
      ? `Passes all ${accessibility.totalChecks} WCAG 2.2 AA checks with ${industrySuitability}/100 industry fit, ${textReadability}/100 readability, and ${visualHierarchy}/100 hierarchy.`
      : `Penalized by accessibility gate (${accessibility.criticalFailures} WCAG 2.2 AA failure${accessibility.criticalFailures === 1 ? "" : "s"}) — aesthetic metrics cannot override contrast failures.`,
    heuristicDisclaimer:
      "Scores are transparent, project-adaptive heuristic assessments grounded in OKLCH geometry and domain knowledge—not empirical user-test claims.",
  };
}

/**
 * Selects the Top N genuinely distinct palettes from a broad candidate pool using
 * ranked score + minimum perceptual DeltaE2000 diversity filtering.
 */
export function selectDiverseTopPalettes(
  rankedPool: RecommendedPalette[],
  topCount = 5
): { top: RecommendedPalette[]; alternatives: RecommendedPalette[] } {
  const chosen: RecommendedPalette[] = [];
  const leftovers: RecommendedPalette[] = [];

  for (const cand of rankedPool) {
    if (chosen.length >= topCount) {
      leftovers.push(cand);
      continue;
    }

    // Enforce meaningful perceptual & polarity diversity across selected Top 5
    const tooSimilar = chosen.some((existing) => {
      const samePolarity = existing.themePolarity === cand.themePolarity;
      const primaryDelta = getDeltaE2000(existing.tokens.primary.hex, cand.tokens.primary.hex);
      const accentDelta = getDeltaE2000(existing.tokens.accent.hex, cand.tokens.accent.hex);
      const bgDelta = getDeltaE2000(existing.tokens.background.hex, cand.tokens.background.hex);
      return samePolarity && primaryDelta < 18 && accentDelta < 18 && bgDelta < 8;
    });

    if (!tooSimilar) {
      chosen.push(cand);
    } else {
      leftovers.push(cand);
    }
  }

  // Backfill if candidate pool was unusually narrow
  while (chosen.length < topCount && leftovers.length > 0) {
    chosen.push(leftovers.shift()!);
  }

  return {
    top: chosen.map((p, idx) => ({ ...p, rank: idx + 1 })),
    alternatives: leftovers.slice(0, 10).map((p, idx) => ({ ...p, rank: topCount + idx + 1 })),
  };
}

/**
 * Scores, sorts, and diversity-selects candidate palettes for the project.
 */
export function rankPalettes(
  palettes: RecommendedPalette[],
  brand: BrandIntelligence,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  feedbackSignals: FeedbackEvent[] = [],
  extraction?: ExtractedWebsiteEvidence
): RecommendedPalette[] {
  const scored = palettes.map((palette) => ({
    ...palette,
    scores: scorePalette(palette, brand, weights, feedbackSignals, extraction),
  }));

  scored.sort((a, b) => {
    if (a.scores.accessibilityGatePassed !== b.scores.accessibilityGatePassed) {
      return a.scores.accessibilityGatePassed ? -1 : 1;
    }
    return b.scores.overallScore - a.scores.overallScore;
  });

  const { top } = selectDiverseTopPalettes(scored, Math.min(5, scored.length));

  return top.map((palette, idx) => {
    const prev = idx > 0 ? top[idx - 1] : null;
    const comparativeNote =
      idx === 0
        ? `Ranked #1 overall (${palette.scores.overallScore}/100) for strongest combined WCAG 2.2 AA compliance (${palette.accessibility.aaPassCount}/${palette.accessibility.totalChecks}) and ${brand.primaryIndustry.label} fit.`
        : `Ranked #${idx + 1} (${palette.scores.overallScore}/100), trailing ${prev?.name} (${prev?.scores.overallScore}/100) primarily on ${
            palette.scores.accessibility < (prev?.scores.accessibility ?? 100)
              ? "accessibility margin"
              : palette.scores.industrySuitability < (prev?.scores.industrySuitability ?? 100)
                ? "industry hue alignment"
                : "perceptual surface balance"
          }.`;

    return {
      ...palette,
      rank: idx + 1,
      scores: {
        ...palette.scores,
        rankingExplanation: `${comparativeNote} ${palette.scores.rankingExplanation}`,
      },
    };
  });
}
