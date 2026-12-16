import { getContrastRatio, getDeltaE2000, getHueDistance } from "@/lib/color/metrics";
import { INDUSTRY_KNOWLEDGE_BASE } from "@/lib/knowledge/industries";
import type {
  BrandIntelligence,
  FeedbackEvent,
  PaletteScores,
  RecommendedPalette,
  ScoringWeights,
} from "@/types/chroma";

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  brandRelevance: 0.14,
  industrySuitability: 0.14,
  audienceAlignment: 0.1,
  colorHarmony: 0.11,
  perceptualBalance: 0.1,
  visualHierarchy: 0.11,
  textReadability: 0.11,
  accessibility: 0.13,
  originality: 0.03,
  designConsistency: 0.03,
};

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Evaluates a single palette across 10 configurable dimensions.
 * Enforces a non-overridable WCAG 2.2 AA accessibility gate: failing palettes
 * receive a capped ranking penalty so aesthetics can never beat accessibility failures.
 */
export function scorePalette(
  palette: RecommendedPalette,
  brand: BrandIntelligence,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  feedbackSignals: FeedbackEvent[] = []
): PaletteScores {
  const industry = INDUSTRY_KNOWLEDGE_BASE[brand.primaryIndustry.id];
  const { tokens, accessibility } = palette;

  // 1. Industry suitability (proximity of primary hue & chroma to industry envelope)
  const pHue = tokens.primary.oklch.h;
  const minHueDist = Math.min(
    ...industry.preferredHueRanges.map((r) => {
      const mid = (r.min + r.max) / 2;
      return getHueDistance(pHue, mid);
    })
  );
  const chromaInBounds =
    tokens.primary.oklch.c >= industry.chromaEnvelope.min &&
    tokens.primary.oklch.c <= industry.chromaEnvelope.max + 0.03;
  const industrySuitability = clampScore(
    94 - minHueDist * 0.45 + (chromaInBounds ? 5 : -8)
  );

  // 2. Brand relevance (polarity match + personality harmony alignment)
  const polarityMatchesBias =
    industry.lightnessBias === "balanced" ||
    industry.lightnessBias === palette.themePolarity;
  const harmonyMatches = industry.recommendedHarmonies.includes(palette.harmony);
  const brandRelevance = clampScore(
    78 + (polarityMatchesBias ? 10 : -4) + (harmonyMatches ? 9 : 2)
  );

  // 3. Audience alignment
  const audienceAlignment = clampScore(
    80 + (accessibility.overallPass ? 12 : -18) + (tokens.bodyText.oklch.c < 0.025 ? 4 : -4)
  );

  // 4. Color harmony (hue relationship & separation between primary, secondary, accent)
  const pVsS = getDeltaE2000(tokens.primary.hex, tokens.secondary.hex);
  const pVsA = getDeltaE2000(tokens.primary.hex, tokens.accent.hex);
  const colorHarmony = clampScore(
    74 + (pVsS >= 10 && pVsS <= 48 ? 12 : 4) + (pVsA >= 16 ? 10 : 2)
  );

  // 5. Perceptual balance (neutral background chroma restraint + surface stepping)
  const bgChromaLow = tokens.background.oklch.c <= 0.02;
  const surfaceDelta = getDeltaE2000(tokens.surface.hex, tokens.background.hex);
  const perceptualBalance = clampScore(
    72 + (bgChromaLow ? 16 : -10) + (surfaceDelta >= 2.2 && surfaceDelta <= 12 ? 10 : 3)
  );

  // 6. Visual hierarchy (heading vs body vs muted vs CTA prominence)
  const ctaVsSurface = getContrastRatio(tokens.cta.hex, tokens.surface.hex);
  const headingVsBody = Math.abs(tokens.headingText.oklch.l - tokens.bodyText.oklch.l);
  const visualHierarchy = clampScore(
    74 + (ctaVsSurface >= 3.0 ? 14 : 4) + (headingVsBody >= 0.05 ? 8 : 3)
  );

  // 7. Text readability (body text & muted text contrast headroom)
  const bodyRatio = getContrastRatio(tokens.bodyText.hex, tokens.surface.hex);
  const mutedRatio = getContrastRatio(tokens.mutedText.hex, tokens.background.hex);
  const textReadability = clampScore(
    Math.min(100, (bodyRatio / 7) * 58 + (mutedRatio / 4.5) * 38)
  );

  // 8. Accessibility score
  const passFraction = accessibility.aaPassCount / Math.max(1, accessibility.totalChecks);
  const accessibilityScore = clampScore(passFraction * 100 - accessibility.criticalFailures * 12);

  // 9. Originality & feedback resonance
  const likedMatches = feedbackSignals.filter(
    (f) => f.signal === "like" && typeof f.primaryHue === "number" && getHueDistance(f.primaryHue, pHue) < 28
  ).length;
  const originality = clampScore(78 + (palette.harmony !== "neutral-based" ? 9 : 4) + Math.min(10, likedMatches * 5));

  // 10. Design consistency
  const designConsistency = clampScore(
    82 + (tokens.focusRing.hex !== tokens.border.hex ? 8 : 0) + (palette.counterpartAccessibility.overallPass ? 8 : 0)
  );

  const weightSum =
    Object.values(weights).reduce((acc, val) => acc + val, 0) || 1;

  let weightedOverall =
    (brandRelevance * weights.brandRelevance +
      industrySuitability * weights.industrySuitability +
      audienceAlignment * weights.audienceAlignment +
      colorHarmony * weights.colorHarmony +
      perceptualBalance * weights.perceptualBalance +
      visualHierarchy * weights.visualHierarchy +
      textReadability * weights.textReadability +
      accessibilityScore * weights.accessibility +
      originality * weights.originality +
      designConsistency * weights.designConsistency) /
    weightSum;

  // Hard Accessibility Gate: prevent failing palettes from outranking accessible palettes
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
    originality,
    designConsistency,
    overallScore: clampScore(weightedOverall),
    accessibilityGatePassed,
    rankingExplanation: accessibilityGatePassed
      ? `Passes all ${accessibility.totalChecks} WCAG 2.2 AA checks with ${industrySuitability}/100 industry alignment and ${textReadability}/100 reading contrast.`
      : `Penalized by accessibility gate (${accessibility.criticalFailures} WCAG 2.2 AA failure${accessibility.criticalFailures === 1 ? "" : "s"}) — aesthetic metrics cannot override contrast failures.`,
    heuristicDisclaimer:
      "Brand, industry, and aesthetic scores are transparent heuristic models grounded in OKLCH geometry and domain knowledge, not empirical user-testing metrics.",
  };
}

/**
 * Scores and ranks all generated palettes, attaching comparative explanations
 * describing why top-ranked options outrank alternatives.
 */
export function rankPalettes(
  palettes: RecommendedPalette[],
  brand: BrandIntelligence,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
  feedbackSignals: FeedbackEvent[] = []
): RecommendedPalette[] {
  const scored = palettes.map((palette) => ({
    ...palette,
    scores: scorePalette(palette, brand, weights, feedbackSignals),
  }));

  scored.sort((a, b) => {
    if (a.scores.accessibilityGatePassed !== b.scores.accessibilityGatePassed) {
      return a.scores.accessibilityGatePassed ? -1 : 1;
    }
    return b.scores.overallScore - a.scores.overallScore;
  });

  return scored.map((palette, idx) => {
    const prev = idx > 0 ? scored[idx - 1] : null;
    const comparativeNote =
      idx === 0
        ? `Ranked #1 overall (${palette.scores.overallScore}/100) for strongest combined WCAG 2.2 AA compliance (${palette.accessibility.aaPassCount}/${palette.accessibility.totalChecks}) and ${brand.primaryIndustry.label} fit.`
        : `Ranked #${idx + 1} (${palette.scores.overallScore}/100), trailing ${prev?.name} (${prev?.scores.overallScore}/100) primarily on ${
            palette.scores.accessibility < (prev?.scores.accessibility ?? 100)
              ? "accessibility margin"
              : palette.scores.industrySuitability < (prev?.scores.industrySuitability ?? 100)
                ? "industry hue convention"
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
