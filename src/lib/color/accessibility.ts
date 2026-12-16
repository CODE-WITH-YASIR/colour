import { converter, formatHex, type Rgb } from "culori";
import { getContrastRatio, getDeltaE2000 } from "./metrics";
import { clamp, hexToOklch, oklchToHex, parseCssColor } from "./spaces";
import type {
  AccessibilityReport,
  ContrastCheckItem,
  CvdPairWarning,
  SemanticRoleKey,
  SemanticTokenSet,
} from "@/types/chroma";

const toRgb = converter("rgb");

/**
 * Computes the minimal OKLCH lightness shift needed to achieve `targetRatio`
 * against `backgroundHex` while preserving hue and chroma as closely as possible.
 * Never silently mutates the input color; returns a suggested hex alternative.
 */
export function findAccessibleLightnessFix(
  foregroundHex: string,
  backgroundHex: string,
  targetRatio: number
): { hex: string; ratio: number } | null {
  const currentRatio = getContrastRatio(foregroundHex, backgroundHex);
  if (currentRatio >= targetRatio) {
    return { hex: foregroundHex.toUpperCase(), ratio: currentRatio };
  }

  const fg = hexToOklch(foregroundHex);
  const bg = hexToOklch(backgroundHex);

  // Search both darker and lighter directions and choose the minimal perceptual shift
  const searchDirection = (startL: number, endL: number): { hex: string; ratio: number; deltaL: number } | null => {
    let low = Math.min(startL, endL);
    let high = Math.max(startL, endL);
    const goingLighter = endL > startL;
    let bestHex: string | null = null;
    let bestRatio = 0;

    for (let i = 0; i < 18; i++) {
      const mid = (low + high) / 2;
      const candidateHex = oklchToHex(mid, fg.c, fg.h);
      const ratio = getContrastRatio(candidateHex, backgroundHex);
      if (ratio >= targetRatio) {
        bestHex = candidateHex;
        bestRatio = ratio;
        if (goingLighter) {
          high = mid;
        } else {
          low = mid;
        }
      } else if (goingLighter) {
        low = mid;
      } else {
        high = mid;
      }
    }

    if (!bestHex) return null;
    const bestL = hexToOklch(bestHex).l;
    return { hex: bestHex, ratio: bestRatio, deltaL: Math.abs(bestL - fg.l) };
  };

  const darker = searchDirection(fg.l, 0.02);
  const lighter = searchDirection(fg.l, 0.99);

  if (darker && lighter) {
    // Prefer direction moving away from background lightness if delta is close
    if (bg.l > 0.5 && darker.deltaL <= lighter.deltaL + 0.12) {
      return { hex: darker.hex, ratio: darker.ratio };
    }
    if (bg.l <= 0.5 && lighter.deltaL <= darker.deltaL + 0.12) {
      return { hex: lighter.hex, ratio: lighter.ratio };
    }
    return darker.deltaL < lighter.deltaL
      ? { hex: darker.hex, ratio: darker.ratio }
      : { hex: lighter.hex, ratio: lighter.ratio };
  }

  const chosen = darker ?? lighter;
  if (chosen) return { hex: chosen.hex, ratio: chosen.ratio };

  // Fallback to crisp near-black or near-white if chroma prevents hitting ratio
  const blackRatio = getContrastRatio("#0B0D12", backgroundHex);
  const whiteRatio = getContrastRatio("#FAFAFB", backgroundHex);
  if (blackRatio >= targetRatio || blackRatio >= whiteRatio) {
    return { hex: "#0B0D12", ratio: blackRatio };
  }
  return { hex: "#FAFAFB", ratio: whiteRatio };
}

/**
 * Simulates color vision deficiency (Viénot et al. 1999 sRGB-linear approximations)
 * to check if semantic state colors (success/warning/error) remain distinguishable.
 */
export function simulateCvdHex(
  hex: string,
  deficiency: "Protanopia" | "Deuteranopia" | "Tritanopia"
): string {
  const parsed = parseCssColor(hex);
  if (!parsed) return hex;
  const rgb = toRgb(parsed) as Rgb;
  const r = clamp(rgb.r ?? 0, 0, 1);
  const g = clamp(rgb.g ?? 0, 0, 1);
  const b = clamp(rgb.b ?? 0, 0, 1);

  const matrices: Record<typeof deficiency, number[][]> = {
    Protanopia: [
      [0.56667, 0.43333, 0],
      [0.55833, 0.44167, 0],
      [0, 0.24167, 0.75833],
    ],
    Deuteranopia: [
      [0.625, 0.375, 0],
      [0.7, 0.3, 0],
      [0, 0.3, 0.7],
    ],
    Tritanopia: [
      [0.95, 0.05, 0],
      [0, 0.43333, 0.56667],
      [0, 0.475, 0.525],
    ],
  };

  const m = matrices[deficiency];
  const sr = clamp(m[0][0] * r + m[0][1] * g + m[0][2] * b, 0, 1);
  const sg = clamp(m[1][0] * r + m[1][1] * g + m[1][2] * b, 0, 1);
  const sb = clamp(m[2][0] * r + m[2][1] * g + m[2][2] * b, 0, 1);

  return formatHex({ mode: "rgb", r: sr, g: sg, b: sb }).toUpperCase();
}

/**
 * Runs a comprehensive WCAG 2.2 AA validation suite across all semantic token roles.
 * Returns exact pass/fail ratios and non-destructive suggested fixes.
 */
export function validateTokensAccessibility(tokens: SemanticTokenSet): AccessibilityReport {
  const specs: Array<{
    id: string;
    label: string;
    fgRole: SemanticRoleKey;
    bgRole: SemanticRoleKey;
    required: number;
    standard: ContrastCheckItem["standard"];
  }> = [
    {
      id: "body-on-bg",
      label: "Body text on main background",
      fgRole: "bodyText",
      bgRole: "background",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "body-on-surface",
      label: "Body text on card surface",
      fgRole: "bodyText",
      bgRole: "surface",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "body-on-elevated",
      label: "Body text on elevated surface",
      fgRole: "bodyText",
      bgRole: "elevatedSurface",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "heading-on-bg",
      label: "Heading text on main background",
      fgRole: "headingText",
      bgRole: "background",
      required: 3.0,
      standard: "WCAG 2.2 AA Large (3:1)",
    },
    {
      id: "heading-on-surface",
      label: "Heading text on card surface",
      fgRole: "headingText",
      bgRole: "surface",
      required: 3.0,
      standard: "WCAG 2.2 AA Large (3:1)",
    },
    {
      id: "muted-on-bg",
      label: "Muted / caption text on background",
      fgRole: "mutedText",
      bgRole: "background",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "muted-on-surface",
      label: "Muted text on card surface",
      fgRole: "mutedText",
      bgRole: "surface",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "cta-text-on-cta",
      label: "CTA button label on CTA background",
      fgRole: "ctaText",
      bgRole: "cta",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "cta-text-on-hover",
      label: "CTA label on CTA hover state",
      fgRole: "ctaText",
      bgRole: "ctaHover",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "cta-on-bg",
      label: "CTA button boundary vs background",
      fgRole: "cta",
      bgRole: "background",
      required: 3.0,
      standard: "WCAG 2.2 AA UI/Focus (3:1)",
    },
    {
      id: "focus-on-bg",
      label: "Keyboard focus ring vs background (SC 2.4.13)",
      fgRole: "focusRing",
      bgRole: "background",
      required: 3.0,
      standard: "WCAG 2.2 AA UI/Focus (3:1)",
    },
    {
      id: "focus-on-surface",
      label: "Keyboard focus ring vs card surface",
      fgRole: "focusRing",
      bgRole: "surface",
      required: 3.0,
      standard: "WCAG 2.2 AA UI/Focus (3:1)",
    },
    {
      id: "primary-on-bg",
      label: "Primary brand interactive accent on background",
      fgRole: "primary",
      bgRole: "background",
      required: 3.0,
      standard: "WCAG 2.2 AA UI/Focus (3:1)",
    },
    {
      id: "error-on-bg",
      label: "Error indicator on background",
      fgRole: "error",
      bgRole: "background",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
    {
      id: "success-on-bg",
      label: "Success indicator on background",
      fgRole: "success",
      bgRole: "background",
      required: 4.5,
      standard: "WCAG 2.2 AA Normal (4.5:1)",
    },
  ];

  const checks: ContrastCheckItem[] = specs.map((spec) => {
    const fgHex = tokens[spec.fgRole].hex;
    const bgHex = tokens[spec.bgRole].hex;
    const ratio = getContrastRatio(fgHex, bgHex);
    const passed = ratio >= spec.required;
    const aaaPassed = spec.required >= 4.5 ? ratio >= 7.0 : ratio >= 4.5;
    let suggestedFixHex: string | undefined;
    let suggestedRatio: number | undefined;

    if (!passed) {
      const fix = findAccessibleLightnessFix(fgHex, bgHex, spec.required);
      if (fix) {
        suggestedFixHex = fix.hex;
        suggestedRatio = fix.ratio;
      }
    }

    return {
      id: spec.id,
      label: spec.label,
      foregroundRole: spec.fgRole,
      backgroundRole: spec.bgRole,
      foregroundHex: fgHex,
      backgroundHex: bgHex,
      ratio,
      requiredRatio: spec.required,
      standard: spec.standard,
      passed,
      aaaPassed,
      suggestedFixHex,
      suggestedRatio,
    };
  });

  // Check border visibility (advisory UI separation check; subtle borders can be decorative if shadows/surface contrast exist)
  const borderRatio = getContrastRatio(tokens.border.hex, tokens.background.hex);
  const surfaceDiff = getDeltaE2000(tokens.surface.hex, tokens.background.hex);
  const colorOnlyWarnings: string[] = [];

  if (borderRatio < 1.35 && surfaceDiff < 3.0) {
    colorOnlyWarnings.push(
      "Card surface and border have very low separation from background; pair borders with elevation shadows or increase border contrast for interactive inputs (WCAG 1.4.11)."
    );
  }

  colorOnlyWarnings.push(
    "Always pair semantic colors (Success, Warning, Error) with explicit text labels or icons so meaning is never conveyed by color alone (WCAG 1.4.1)."
  );

  // Check CVD separability between semantic status tokens
  const cvdWarnings: CvdPairWarning[] = [];
  const deficiencies: Array<"Protanopia" | "Deuteranopia" | "Tritanopia"> = [
    "Protanopia",
    "Deuteranopia",
    "Tritanopia",
  ];
  const pairs: Array<{ label: string; a: string; b: string }> = [
    { label: "Success vs Error", a: tokens.success.hex, b: tokens.error.hex },
    { label: "Success vs Warning", a: tokens.success.hex, b: tokens.warning.hex },
    { label: "Error vs Warning", a: tokens.error.hex, b: tokens.warning.hex },
  ];

  for (const def of deficiencies) {
    for (const pair of pairs) {
      const simA = simulateCvdHex(pair.a, def);
      const simB = simulateCvdHex(pair.b, def);
      const dE = getDeltaE2000(simA, simB);
      if (dE < 14) {
        cvdWarnings.push({
          pair: pair.label,
          deficiency: def,
          deltaE: dE,
          message: `${pair.label} narrows to ΔE ${dE} under ${def}; use distinct icons and labels alongside color.`,
        });
      }
    }
  }

  const aaPassCount = checks.filter((c) => c.passed).length;
  const criticalFailures = checks.filter((c) => !c.passed).length;
  const focusChecks = checks.filter((c) => c.foregroundRole === "focusRing");
  const focusRingValid = focusChecks.every((c) => c.passed);

  return {
    overallPass: criticalFailures === 0,
    criticalFailures,
    aaPassCount,
    totalChecks: checks.length,
    checks,
    colorOnlyWarnings,
    cvdWarnings,
    focusRingValid,
    summary:
      criticalFailures === 0
        ? `All ${checks.length}/${checks.length} WCAG 2.2 AA text, CTA, and focus-ring checks pass.`
        : `${criticalFailures} of ${checks.length} WCAG 2.2 AA checks require adjustment; non-destructive OKLCH fixes are available.`,
  };
}
