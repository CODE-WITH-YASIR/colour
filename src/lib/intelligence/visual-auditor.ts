import { analyzeColorDistribution, getContrastRatio, getDeltaE2000 } from "@/lib/color/metrics";
import type { ExtractedWebsiteEvidence, VisualAudit } from "@/types/chroma";

/**
 * Audits an extracted website's current color system, surfacing measurable
 * strengths, weaknesses, and concrete contrast failures.
 */
export function auditExtractedVisualSystem(
  extraction: ExtractedWebsiteEvidence
): VisualAudit {
  const { visual, structure } = extraction;
  const dist = analyzeColorDistribution(visual.extractedColors);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const existingContrastIssues: VisualAudit["existingContrastIssues"] = [];

  // Evaluate primary text vs background contrast
  const primaryTextContrast = getContrastRatio(visual.primaryTextHex, visual.backgroundHex);
  if (primaryTextContrast >= 7.0) {
    strengths.push(
      `Primary text (${visual.primaryTextHex}) on background (${visual.backgroundHex}) achieves strong ${primaryTextContrast}:1 AAA contrast.`
    );
  } else if (primaryTextContrast >= 4.5) {
    strengths.push(
      `Primary text (${visual.primaryTextHex}) on background (${visual.backgroundHex}) passes WCAG AA (${primaryTextContrast}:1).`
    );
  } else {
    weaknesses.push(
      `Primary body text (${visual.primaryTextHex}) on background (${visual.backgroundHex}) fails WCAG 2.2 AA normal text (${primaryTextContrast}:1 < 4.5:1).`
    );
    existingContrastIssues.push({
      context: "Primary body copy on main background",
      foregroundHex: visual.primaryTextHex,
      backgroundHex: visual.backgroundHex,
      ratio: primaryTextContrast,
      required: 4.5,
    });
  }

  // Evaluate surface separation from background
  const surfaceDiff = getDeltaE2000(visual.surfaceHex, visual.backgroundHex);
  if (surfaceDiff >= 3 && surfaceDiff <= 14) {
    strengths.push(
      `Card/surface tone (${visual.surfaceHex}) separates cleanly from background (${visual.backgroundHex}, ΔE ${surfaceDiff}).`
    );
  } else if (surfaceDiff < 2.2 && structure.cardCount > 0) {
    weaknesses.push(
      `Surface hierarchy is overly flat (${visual.surfaceHex} vs ${visual.backgroundHex}, ΔE ${surfaceDiff}); cards rely heavily on borders or shadows.`
    );
  }

  // Evaluate accent colors & hue discipline
  if (dist.distinctHueCount <= 3 && dist.neutralProportion >= 0.55) {
    strengths.push(
      `Disciplined neutral-to-chromatic balance (${Math.round(dist.neutralProportion * 100)}% neutral tokens across ${dist.distinctHueCount} hue families).`
    );
  } else if (dist.distinctHueCount >= 5) {
    weaknesses.push(
      `High hue scatter detected (${dist.distinctHueCount} distinct hue sectors), risking diluted brand recognition and competing CTAs.`
    );
  }

  // Evaluate accent vs background visibility
  for (const accent of visual.accentHexes.slice(0, 3)) {
    const ratio = getContrastRatio(accent, visual.backgroundHex);
    if (ratio < 3.0) {
      weaknesses.push(
        `Observed accent/interactive color (${accent}) has low UI contrast (${ratio}:1 < 3.0:1) against ${visual.backgroundHex}.`
      );
      existingContrastIssues.push({
        context: "Accent / interactive element vs background",
        foregroundHex: accent,
        backgroundHex: visual.backgroundHex,
        ratio,
        required: 3.0,
      });
    }
  }

  // Evaluate CSS custom property adoption
  const cssVarCount = Object.keys(visual.cssVariables).length;
  if (cssVarCount >= 6) {
    strengths.push(`Uses ${cssVarCount} CSS custom properties, enabling cleaner semantic theming.`);
  } else {
    weaknesses.push(
      `Low semantic token adoption (${cssVarCount} color CSS variables detected); hardcoded hex/rgb values increase theme drift.`
    );
  }

  if (dist.averageChroma > 0.14) {
    weaknesses.push(
      `Elevated average chromaticity (${dist.averageChroma} OKLCH chroma) can create visual fatigue in extended reading views.`
    );
  }

  if (weaknesses.length === 0) {
    weaknesses.push(
      "No severe structural contrast failures detected in top-level tokens, though refined OKLCH tonal scales and dark/light parity can elevate hierarchy."
    );
  }

  // Detect near-duplicate colors (0.5 < DeltaE < 5.5) that cause design system drift
  const duplicatedColors: Array<{ hexA: string; hexB: string; deltaE: number }> = [];
  const samples = visual.extractedColors.slice(0, 12);
  for (let i = 0; i < samples.length; i++) {
    for (let j = i + 1; j < samples.length; j++) {
      const dE = getDeltaE2000(samples[i].hex, samples[j].hex);
      if (dE > 0.5 && dE < 5.5) {
        duplicatedColors.push({ hexA: samples[i].hex, hexB: samples[j].hex, deltaE: dE });
      }
    }
  }
  if (duplicatedColors.length > 0) {
    weaknesses.push(
      `Repeated near-duplicate color tokens detected (${duplicatedColors[0].hexA} vs ${duplicatedColors[0].hexB}, ΔE ${duplicatedColors[0].deltaE}); consolidating into canonical tokens improves consistency.`
    );
  }

  // Compute deterministic consistency score (0-100)
  let consistencyScore = 76;
  consistencyScore -= Math.max(0, dist.distinctHueCount - 3) * 6;
  consistencyScore -= existingContrastIssues.length * 10;
  consistencyScore -= duplicatedColors.length * 4;
  if (cssVarCount >= 6) consistencyScore += 8;
  if (dist.neutralProportion >= 0.55) consistencyScore += 6;
  consistencyScore = Math.max(25, Math.min(96, Math.round(consistencyScore)));

  return {
    strengths,
    weaknesses,
    existingContrastIssues,
    distinctHueCount: dist.distinctHueCount,
    averageChroma: dist.averageChroma,
    neutralProportion: dist.neutralProportion,
    warmCoolBalance: dist.warmCoolBalance,
    consistencyScore,
    duplicatedColors,
  };
}
