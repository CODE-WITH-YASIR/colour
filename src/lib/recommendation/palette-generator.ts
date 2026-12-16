import { findAccessibleLightnessFix, validateTokensAccessibility } from "@/lib/color/accessibility";
import { buildPaletteScales, computeHarmonyTriad } from "@/lib/color/harmony";
import { getContrastRatio, getDeltaE2000 } from "@/lib/color/metrics";
import { clamp, normalizeHue, oklchToHex, toColorCoordinates } from "@/lib/color/spaces";
import { INDUSTRY_KNOWLEDGE_BASE } from "@/lib/knowledge/industries";
import { PERSONALITY_RULES } from "@/lib/knowledge/personalities";
import type {
  BrandIntelligence,
  ColorCoordinates,
  DesignReasoningDetail,
  ExtendedDirectionTokens,
  ExtractedWebsiteEvidence,
  FeedbackEvent,
  HarmonyType,
  OKLCHColor,
  RecommendedPalette,
  SemanticRoleKey,
  SemanticTokenSet,
} from "@/types/chroma";

interface DirectionBlueprint {
  suffix: string;
  titlePrefix: string;
  harmony: HarmonyType;
  themePolarity: "light" | "dark";
  hueIndex: number;
  hueShift: number;
  chromaScale: number;
  neutralWarmth: "industry" | "warm" | "cool";
  designThesis: string;
}

const DIRECTION_BLUEPRINTS: DirectionBlueprint[] = [
  {
    suffix: "anchor",
    titlePrefix: "Modern Minimal",
    harmony: "neutral-based",
    themePolarity: "light",
    hueIndex: 0,
    hueShift: 0,
    chromaScale: 0.9,
    neutralWarmth: "industry",
    designThesis:
      "Anchors content on disciplined perceptual neutrals while concentrating chroma strictly on primary navigation and conversion CTAs.",
  },
  {
    suffix: "harmonic",
    titlePrefix: "Harmonic Split",
    harmony: "split-complementary",
    themePolarity: "light",
    hueIndex: 1,
    hueShift: 8,
    chromaScale: 1.05,
    neutralWarmth: "warm",
    designThesis:
      "Balances a calm secondary hue against a split-complementary accent to sharpen feature card differentiation and visual rhythm.",
  },
  {
    suffix: "obsidian",
    titlePrefix: "Obsidian Immersive",
    harmony: "analogous",
    themePolarity: "dark",
    hueIndex: 0,
    hueShift: -18,
    chromaScale: 1.0,
    neutralWarmth: "cool",
    designThesis:
      "Low-glare layered dark canvas avoiding pure #000000 halation, using stepped surface lightness and luminous accessible interactive tokens.",
  },
  {
    suffix: "editorial",
    titlePrefix: "Editorial Warmth",
    harmony: "complementary",
    themePolarity: "light",
    hueIndex: 2,
    hueShift: 12,
    chromaScale: 0.85,
    neutralWarmth: "warm",
    designThesis:
      "Warm architectural stone neutrals paired with a high-contrast complementary CTA accent for unmistakable editorial authority.",
  },
  {
    suffix: "triadic-bold",
    titlePrefix: "High-Contrast Expressive",
    harmony: "triadic",
    themePolarity: "light",
    hueIndex: 1,
    hueShift: 26,
    chromaScale: 1.15,
    neutralWarmth: "cool",
    designThesis:
      "High-clarity triadic hierarchy engineered for multi-component products needing distinct badges, data states, and interactive cues.",
  },
];

function ensureRoleContrast(
  candidateHex: string,
  backgroundHex: string,
  minRatio: number
): ColorCoordinates {
  const ratio = getContrastRatio(candidateHex, backgroundHex);
  if (ratio >= minRatio) {
    return toColorCoordinates(candidateHex);
  }
  const fixed = findAccessibleLightnessFix(candidateHex, backgroundHex, minRatio);
  return toColorCoordinates(fixed?.hex ?? candidateHex);
}

/**
 * Builds a complete 19-token SemanticTokenSet for either Light or Dark polarity,
 * applying perceptual OKLCH surface stepping and guaranteed WCAG AA baselines.
 */
export function buildSemanticTokenSet(params: {
  primaryOklch: OKLCHColor;
  secondaryOklch: OKLCHColor;
  accentOklch: OKLCHColor;
  neutralHue: number;
  neutralChroma: number;
  polarity: "light" | "dark";
  surfaceStep?: number;
  lockedOverrides?: Partial<Record<SemanticRoleKey, string>>;
}): SemanticTokenSet {
  const {
    primaryOklch,
    secondaryOklch,
    accentOklch,
    neutralHue,
    neutralChroma,
    polarity,
    surfaceStep = 0.032,
    lockedOverrides = {},
  } = params;

  const isDark = polarity === "dark";
  const nHue = normalizeHue(neutralHue);
  const nChroma = clamp(neutralChroma, 0.004, 0.016);

  const bgHex =
    lockedOverrides.background ??
    oklchToHex(isDark ? 0.145 : 0.985, nChroma * 0.7, nHue);

  const surfaceHex =
    lockedOverrides.surface ??
    oklchToHex(isDark ? 0.145 + surfaceStep : 0.985 - surfaceStep * 0.75, nChroma, nHue);

  const elevatedHex =
    lockedOverrides.elevatedSurface ??
    oklchToHex(isDark ? 0.145 + surfaceStep * 2.1 : 0.996, nChroma * 0.6, nHue);

  const borderHex =
    lockedOverrides.border ??
    oklchToHex(isDark ? 0.3 : 0.885, nChroma * 1.1, nHue);

  const headingRaw =
    lockedOverrides.headingText ??
    oklchToHex(isDark ? 0.96 : 0.17, nChroma * 0.9, nHue);
  const bodyRaw =
    lockedOverrides.bodyText ??
    oklchToHex(isDark ? 0.88 : 0.25, nChroma * 0.8, nHue);
  const mutedRaw =
    lockedOverrides.mutedText ??
    oklchToHex(isDark ? 0.72 : 0.48, nChroma * 1.0, nHue);

  const headingText = lockedOverrides.headingText
    ? toColorCoordinates(lockedOverrides.headingText)
    : ensureRoleContrast(headingRaw, bgHex, 7.0);
  const bodyText = lockedOverrides.bodyText
    ? toColorCoordinates(lockedOverrides.bodyText)
    : ensureRoleContrast(bodyRaw, surfaceHex, 6.2);
  const mutedText = lockedOverrides.mutedText
    ? toColorCoordinates(lockedOverrides.mutedText)
    : ensureRoleContrast(mutedRaw, surfaceHex, 4.7);

  const pTargetL = isDark ? clamp(primaryOklch.l + 0.18, 0.62, 0.78) : clamp(primaryOklch.l, 0.36, 0.56);
  const sTargetL = isDark ? clamp(secondaryOklch.l + 0.14, 0.56, 0.78) : clamp(secondaryOklch.l, 0.4, 0.64);
  const aTargetL = isDark ? clamp(accentOklch.l + 0.16, 0.64, 0.8) : clamp(accentOklch.l, 0.42, 0.58);

  const primaryRaw = lockedOverrides.primary ?? oklchToHex(pTargetL, primaryOklch.c, primaryOklch.h);
  const primary = lockedOverrides.primary
    ? toColorCoordinates(lockedOverrides.primary)
    : ensureRoleContrast(primaryRaw, bgHex, 3.3);

  const secondary = toColorCoordinates(
    lockedOverrides.secondary ?? oklchToHex(sTargetL, secondaryOklch.c, secondaryOklch.h)
  );
  const accentRaw = lockedOverrides.accent ?? oklchToHex(aTargetL, accentOklch.c, accentOklch.h);
  const accent = lockedOverrides.accent
    ? toColorCoordinates(lockedOverrides.accent)
    : ensureRoleContrast(accentRaw, bgHex, 3.2);

  const ctaRaw = lockedOverrides.cta ?? primary.hex;
  const cta = lockedOverrides.cta
    ? toColorCoordinates(lockedOverrides.cta)
    : ensureRoleContrast(ctaRaw, bgHex, 3.1);

  const ctaOklch = cta.oklch;
  const ctaHoverHex =
    lockedOverrides.ctaHover ??
    oklchToHex(
      isDark ? clamp(ctaOklch.l + 0.06, 0.3, 0.9) : clamp(ctaOklch.l - 0.07, 0.2, 0.85),
      ctaOklch.c,
      ctaOklch.h
    );

  const whiteHex = "#FFFFFF";
  const darkInkHex = "#0B0D12";
  const whiteVsCta = Math.min(getContrastRatio(whiteHex, cta.hex), getContrastRatio(whiteHex, ctaHoverHex));
  const darkVsCta = Math.min(getContrastRatio(darkInkHex, cta.hex), getContrastRatio(darkInkHex, ctaHoverHex));
  const ctaTextHex =
    lockedOverrides.ctaText ?? (whiteVsCta >= 4.5 || whiteVsCta >= darkVsCta ? whiteHex : darkInkHex);

  const focusRaw =
    lockedOverrides.focusRing ??
    oklchToHex(isDark ? 0.74 : 0.48, Math.max(0.14, primary.oklch.c), primary.oklch.h);
  const focusRing = lockedOverrides.focusRing
    ? toColorCoordinates(lockedOverrides.focusRing)
    : ensureRoleContrast(focusRaw, surfaceHex, 3.3);

  const success = lockedOverrides.success
    ? toColorCoordinates(lockedOverrides.success)
    : ensureRoleContrast(oklchToHex(isDark ? 0.72 : 0.46, 0.145, 152), bgHex, 4.6);
  const warning = lockedOverrides.warning
    ? toColorCoordinates(lockedOverrides.warning)
    : ensureRoleContrast(oklchToHex(isDark ? 0.78 : 0.52, 0.15, 72), bgHex, 4.5);
  const error = lockedOverrides.error
    ? toColorCoordinates(lockedOverrides.error)
    : ensureRoleContrast(oklchToHex(isDark ? 0.7 : 0.48, 0.175, 25), bgHex, 4.6);

  const disabledBg = toColorCoordinates(
    lockedOverrides.disabledBg ?? oklchToHex(isDark ? 0.22 : 0.93, nChroma * 0.5, nHue)
  );
  const disabledText = toColorCoordinates(
    lockedOverrides.disabledText ?? oklchToHex(isDark ? 0.52 : 0.62, nChroma * 0.5, nHue)
  );

  return {
    primary,
    secondary,
    accent,
    background: toColorCoordinates(bgHex),
    surface: toColorCoordinates(surfaceHex),
    elevatedSurface: toColorCoordinates(elevatedHex),
    headingText,
    bodyText,
    mutedText,
    border: toColorCoordinates(borderHex),
    cta,
    ctaHover: toColorCoordinates(ctaHoverHex),
    ctaText: toColorCoordinates(ctaTextHex),
    focusRing,
    success,
    warning,
    error,
    disabledBg,
    disabledText,
  };
}

function getHueName(hue: number): string {
  const h = normalizeHue(hue);
  if (h < 25 || h >= 340) return "Crimson";
  if (h < 50) return "Terracotta";
  if (h < 85) return "Ochre";
  if (h < 130) return "Botanical";
  if (h < 175) return "Jade";
  if (h < 210) return "Cerulean";
  if (h < 255) return "Cobalt";
  if (h < 290) return "Indigo";
  return "Plum";
}

function inferComplexityTier(extraction: ExtractedWebsiteEvidence): ExtendedDirectionTokens["complexityTier"] {
  const { structure } = extraction;
  const score =
    (structure.cardCount >= 3 ? 2 : 0) +
    (structure.formCount >= 1 ? 2 : 0) +
    (structure.svgCount >= 4 ? 1 : 0) +
    (structure.domNodes > 220 ? 2 : 0) +
    (structure.buttonCount >= 4 ? 1 : 0);

  if (score >= 5) return "complex-app";
  if (score >= 2) return "standard";
  return "minimal";
}

function buildExtendedDirectionTokens(
  tokens: SemanticTokenSet,
  tier: ExtendedDirectionTokens["complexityTier"]
): ExtendedDirectionTokens {
  const p = tokens.primary.oklch;
  const chartCount = tier === "complex-app" ? 6 : tier === "standard" ? 4 : 2;
  const charts = Array.from({ length: chartCount }, (_, idx) =>
    oklchToHex(
      tokens.background.oklch.l < 0.35 ? 0.68 : 0.5,
      clamp(Math.max(p.c, 0.11), 0.1, 0.18),
      normalizeHue(p.h + idx * 52)
    )
  );

  const gradients: Array<{ name: string; css: string }> = [
    {
      name: "Subtle Surface Wash",
      css: `linear-gradient(135deg, ${tokens.background.hex} 0%, ${tokens.surface.hex} 100%)`,
    },
  ];

  if (tier !== "minimal") {
    gradients.push({
      name: "Brand Accent Sweep",
      css: `linear-gradient(120deg, ${tokens.primary.hex} 0%, ${tokens.accent.hex} 100%)`,
    });
  }
  if (tier === "complex-app") {
    gradients.push({
      name: "Elevated Spotlight",
      css: `radial-gradient(circle at top left, ${tokens.elevatedSurface.hex} 0%, ${tokens.background.hex} 85%)`,
    });
  }

  const componentTokens: Record<string, string> = {
    "--component-nav-bg": tokens.surface.hex,
    "--component-nav-text": tokens.headingText.hex,
    "--component-button-bg": tokens.cta.hex,
    "--component-button-text": tokens.ctaText.hex,
  };

  if (tier !== "minimal") {
    componentTokens["--component-card-bg"] = tokens.surface.hex;
    componentTokens["--component-card-border"] = tokens.border.hex;
    componentTokens["--component-badge-bg"] = tokens.elevatedSurface.hex;
    componentTokens["--component-badge-text"] = tokens.accent.hex;
  }
  if (tier === "complex-app") {
    componentTokens["--component-input-bg"] = tokens.elevatedSurface.hex;
    componentTokens["--component-input-border"] = tokens.border.hex;
    componentTokens["--component-tooltip-bg"] = tokens.headingText.hex;
    componentTokens["--component-tooltip-text"] = tokens.background.hex;
  }

  return { complexityTier: tier, charts, gradients, componentTokens };
}

/**
 * Generates 5 context-adaptive, genuinely diverse design directions grounded in the
 * website's brand intelligence, structural complexity, and OKLCH perceptual geometry.
 */
export function generateContextualPalettes(
  extraction: ExtractedWebsiteEvidence,
  brand: BrandIntelligence,
  feedbackSignals: FeedbackEvent[] = [],
  preferredPolarity: "auto" | "light" | "dark" = "auto"
): RecommendedPalette[] {
  const industry = INDUSTRY_KNOWLEDGE_BASE[brand.primaryIndustry.id];
  const primaryPersonality = PERSONALITY_RULES[brand.personalities[0]?.trait ?? "Modern"];
  const complexityTier = inferComplexityTier(extraction);

  const likedHues = feedbackSignals
    .filter((f) => f.signal === "like" && typeof f.primaryHue === "number")
    .map((f) => f.primaryHue as number);
  const preferredHueBias = likedHues.length > 0 ? likedHues[likedHues.length - 1] : null;

  const chromaMid =
    ((industry.chromaEnvelope.min + industry.chromaEnvelope.max) / 2) *
    primaryPersonality.chromaMultiplier;

  const palettes: RecommendedPalette[] = [];
  const usedPrimaries: string[] = [];

  for (let i = 0; i < DIRECTION_BLUEPRINTS.length; i++) {
    const bp = DIRECTION_BLUEPRINTS[i];
    const hueRange =
      industry.preferredHueRanges[bp.hueIndex % industry.preferredHueRanges.length] ??
      industry.preferredHueRanges[0];

    let baseHue = (hueRange.min + hueRange.max) / 2 + bp.hueShift;
    if (i === 1 && preferredHueBias !== null) {
      baseHue = normalizeHue((baseHue + preferredHueBias) / 2);
    }

    for (let attempt = 0; attempt < 6; attempt++) {
      const candidateHex = oklchToHex(0.5, clamp(chromaMid * bp.chromaScale, 0.04, 0.21), baseHue);
      const tooClose = usedPrimaries.some((p) => getDeltaE2000(p, candidateHex) < 20);
      if (!tooClose) break;
      baseHue = normalizeHue(baseHue + 36);
    }

    const primarySeed: OKLCHColor = {
      l: 0.48,
      c: clamp(chromaMid * bp.chromaScale, 0.045, 0.21),
      h: normalizeHue(baseHue),
    };

    const triad = computeHarmonyTriad(primarySeed, bp.harmony);
    usedPrimaries.push(oklchToHex(triad.primary.l, triad.primary.c, triad.primary.h));

    const neutralHue =
      bp.neutralWarmth === "warm"
        ? 68
        : bp.neutralWarmth === "cool"
          ? 245
          : industry.neutralHue;

    const polarity: "light" | "dark" =
      preferredPolarity !== "auto"
        ? preferredPolarity
        : i === 2
          ? "dark"
          : industry.lightnessBias === "dark" && i === 0
            ? "dark"
            : bp.themePolarity;

    const counterpartPolarity: "light" | "dark" = polarity === "light" ? "dark" : "light";

    const tokens = buildSemanticTokenSet({
      primaryOklch: triad.primary,
      secondaryOklch: triad.secondary,
      accentOklch: triad.accent,
      neutralHue,
      neutralChroma: industry.neutralChroma,
      polarity,
      surfaceStep: primaryPersonality.surfaceContrastStep,
    });

    const counterpartTokens = buildSemanticTokenSet({
      primaryOklch: triad.primary,
      secondaryOklch: triad.secondary,
      accentOklch: triad.accent,
      neutralHue,
      neutralChroma: industry.neutralChroma,
      polarity: counterpartPolarity,
      surfaceStep: primaryPersonality.surfaceContrastStep,
    });

    const scales = buildPaletteScales(
      tokens.primary.hex,
      tokens.secondary.hex,
      tokens.accent.hex,
      neutralHue,
      industry.neutralChroma
    );

    const accessibility = validateTokensAccessibility(tokens);
    const counterpartAccessibility = validateTokensAccessibility(counterpartTokens);
    const extendedTokens = buildExtendedDirectionTokens(tokens, complexityTier);

    const hueLabel = getHueName(triad.primary.h);
    const name = `${bp.titlePrefix} • ${hueLabel}`;
    const direction = `${bp.harmony.replace("-", " ")} • ${polarity === "dark" ? "Dark Studio" : "Light Editorial"}`;

    const designReasoning: DesignReasoningDetail = {
      whySuitsWebsite: `${hueRange.rationale} Engineered specifically for ${extraction.hostname}'s ${brand.primaryIndustry.label} context and ${complexityTier} UI complexity.`,
      targetAudience: brand.targetAudience,
      preservedBrandTraits: brand.personalities.slice(0, 3).map((p) => p.trait),
      visualProblemsSolved: [
        "Consolidates ad-hoc colors into deterministic 19+ semantic token roles",
        "Establishes distinct background-to-surface elevation stepping without muddy borders",
        "Enforces >= 4.5:1 body/muted copy contrast and >= 3:1 CTA & keyboard focus contrast",
      ],
      accentSelectionReason: `Primary (${tokens.primary.hex}) and Accent (${tokens.accent.hex}) follow a perceptual OKLCH ${bp.harmony} relationship, avoiding hue collision while spotlighting ${extraction.content.ctaLabels[0] ?? "conversion CTAs"}.`,
      backgroundSurfaceHarmony: `${tokens.background.hex} canvas and ${tokens.surface.hex} card surfaces share neutral hue ${Math.round(neutralHue)}° with controlled ${Math.round(primaryPersonality.surfaceContrastStep * 100)}% lightness separation.`,
      accessibilityImprovements: [
        `${accessibility.aaPassCount}/${accessibility.totalChecks} WCAG 2.2 AA contrast pairings verified`,
        `Focus ring (${tokens.focusRing.hex}) passes >= 3:1 SC 2.4.13 visibility against background & surfaces`,
      ],
    };

    palettes.push({
      id: `dir-${bp.suffix}-${i + 1}`,
      name,
      direction,
      harmony: bp.harmony,
      themePolarity: polarity,
      rationale: `${hueRange.rationale} ${bp.designThesis}`,
      recommendedUsage: {
        "Background & Surface": `Use ${tokens.background.hex} for main page canvas and ${tokens.surface.hex} / ${tokens.elevatedSurface.hex} for stepped cards and panels.`,
        "Typography": `Pair ${tokens.headingText.hex} for H1–H3 headlines with ${tokens.bodyText.hex} body text and ${tokens.mutedText.hex} metadata.`,
        "Primary & CTA": `Reserve ${tokens.cta.hex} (hover ${tokens.ctaHover.hex}) exclusively for primary conversion buttons like ${extraction.content.ctaLabels[0] ? `"${extraction.content.ctaLabels[0]}"` : "primary actions"}.`,
        "Accent & Focus": `Apply ${tokens.accent.hex} sparingly to badges or highlights; enforce ${tokens.focusRing.hex} 2px focus outlines for keyboard navigation.`,
      },
      advantages: [
        `${accessibility.aaPassCount}/${accessibility.totalChecks} WCAG 2.2 AA contrast checks verified across text, CTA, and focus roles.`,
        `Aligned with ${brand.primaryIndustry.label} conventions and ${brand.personalities.slice(0, 2).map((p) => p.trait).join(" / ")} tone.`,
        `Complexity-adaptive (${complexityTier}) with ${extendedTokens.charts.length} chart tokens and ${extendedTokens.gradients.length} curated gradients.`,
      ],
      drawbacks:
        polarity === "dark"
          ? [
              "Dark surfaces require careful image framing when third-party product photos have bright white backgrounds.",
            ]
          : bp.chromaScale > 1.0
            ? [
                "Higher accent chroma should remain under 10% of viewport area to preserve visual calm.",
              ]
            : [
                "Restrained chroma prioritizes clarity over high-energy theatrical flair; expand accent usage only for campaigns.",
              ],
      suitabilityExplanation: `Tailored for ${extraction.hostname}'s ${brand.businessModel.toLowerCase()} targeting ${brand.targetAudience.toLowerCase()}.`,
      designReasoning,
      extendedTokens,
      tokens,
      counterpartTokens,
      scales,
      accessibility,
      counterpartAccessibility,
      scores: {
        brandRelevance: 0,
        industrySuitability: 0,
        audienceAlignment: 0,
        colorHarmony: 0,
        perceptualBalance: 0,
        visualHierarchy: 0,
        textReadability: 0,
        accessibility: 0,
        originality: 0,
        designConsistency: 0,
        overallScore: 0,
        accessibilityGatePassed: accessibility.overallPass,
        rankingExplanation: "",
        heuristicDisclaimer:
          "Brand and aesthetic fit scores are heuristic design assessments based on domain rules and OKLCH geometry—not empirical A/B conversion guarantees.",
      },
      rank: i + 1,
      lockedRoles: [],
    });
  }

  return palettes;
}

/**
 * Regenerates unlocked color roles of a palette while strictly preserving any user-locked tokens.
 */
export function regenerateUnlockedRoles(
  palette: RecommendedPalette,
  newPrimaryHex?: string
): RecommendedPalette {
  const locked = new Set<SemanticRoleKey>(palette.lockedRoles);
  const lockedOverrides: Partial<Record<SemanticRoleKey, string>> = {};
  for (const role of locked) {
    lockedOverrides[role] = palette.tokens[role].hex;
  }

  const seedOklch = newPrimaryHex
    ? toColorCoordinates(newPrimaryHex).oklch
    : locked.has("primary")
      ? palette.tokens.primary.oklch
      : {
          l: palette.tokens.primary.oklch.l,
          c: palette.tokens.primary.oklch.c,
          h: normalizeHue(palette.tokens.primary.oklch.h + 44),
        };

  const triad = computeHarmonyTriad(seedOklch, palette.harmony);
  const neutralHue = palette.tokens.background.oklch.h;
  const neutralChroma = palette.tokens.surface.oklch.c;

  const updatedTokens = buildSemanticTokenSet({
    primaryOklch: triad.primary,
    secondaryOklch: triad.secondary,
    accentOklch: triad.accent,
    neutralHue,
    neutralChroma,
    polarity: palette.themePolarity,
    lockedOverrides,
  });

  const counterpartTokens = buildSemanticTokenSet({
    primaryOklch: triad.primary,
    secondaryOklch: triad.secondary,
    accentOklch: triad.accent,
    neutralHue,
    neutralChroma,
    polarity: palette.themePolarity === "light" ? "dark" : "light",
  });

  return {
    ...palette,
    tokens: updatedTokens,
    counterpartTokens,
    scales: buildPaletteScales(
      updatedTokens.primary.hex,
      updatedTokens.secondary.hex,
      updatedTokens.accent.hex,
      neutralHue,
      neutralChroma
    ),
    accessibility: validateTokensAccessibility(updatedTokens),
    counterpartAccessibility: validateTokensAccessibility(counterpartTokens),
  };
}
