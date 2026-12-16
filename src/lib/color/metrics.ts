import { differenceCiede2000, parse, wcagContrast } from "culori";
import { hexToOklch, parseCssColor } from "./spaces";
import type { ExtractedColorSample } from "@/types/chroma";

const ciede2000 = differenceCiede2000();

/**
 * Computes the WCAG 2.2 relative luminance contrast ratio between two colors (1..21).
 */
export function getContrastRatio(foreground: string, background: string): number {
  const fg = parseCssColor(foreground) ?? parse(foreground);
  const bg = parseCssColor(background) ?? parse(background);
  if (!fg || !bg) return 1;
  const ratio = wcagContrast(fg, bg);
  return Math.round(ratio * 100) / 100;
}

/**
 * Calculates CIEDE2000 perceptual color difference (Delta E 2000).
 * < 2: nearly indistinguishable; 2-10: subtle; 10-30: distinct; > 40: strongly contrasting.
 */
export function getDeltaE2000(colorA: string, colorB: string): number {
  const a = parse(colorA);
  const b = parse(colorB);
  if (!a || !b) return 0;
  return Math.round(ciede2000(a, b) * 100) / 100;
}

/**
 * Calculates shortest angular distance between two hue degrees (0..180).
 */
export function getHueDistance(hueA: number, hueB: number): number {
  const diff = Math.abs(((hueA - hueB) % 360 + 540) % 360 - 180);
  return Math.round(diff * 10) / 10;
}

/**
 * Classifies hue temperature in OKLCH space.
 * Warm hues cluster around red-orange-yellow (15..105 deg);
 * Cool hues cluster around cyan-blue-violet (185..310 deg).
 */
export function classifyTemperature(hex: string): "warm" | "cool" | "neutral" {
  const { c, h } = hexToOklch(hex);
  if (c < 0.035) return "neutral";
  if ((h >= 15 && h <= 110) || h >= 340) return "warm";
  if (h >= 175 && h <= 305) return "cool";
  return "neutral";
}

/**
 * Computes balance metrics for a collection of extracted colors.
 */
export function analyzeColorDistribution(samples: ExtractedColorSample[]): {
  distinctHueCount: number;
  averageChroma: number;
  neutralProportion: number;
  warmCoolBalance: "warm" | "cool" | "balanced" | "achromatic";
} {
  if (samples.length === 0) {
    return {
      distinctHueCount: 0,
      averageChroma: 0,
      neutralProportion: 1,
      warmCoolBalance: "achromatic",
    };
  }

  let totalWeight = 0;
  let weightedChroma = 0;
  let neutralWeight = 0;
  let warmWeight = 0;
  let coolWeight = 0;
  const hueBuckets = new Set<number>();

  for (const s of samples) {
    const weight = Math.max(1, s.percentage);
    totalWeight += weight;
    weightedChroma += s.oklch.c * weight;

    if (s.oklch.c < 0.04) {
      neutralWeight += weight;
    } else {
      // Bucket hues in 24-degree perceptual sectors to avoid micro-variation noise
      hueBuckets.add(Math.floor(s.oklch.h / 24));
      const temp = classifyTemperature(s.hex);
      if (temp === "warm") warmWeight += weight;
      if (temp === "cool") coolWeight += weight;
    }
  }

  const neutralProportion = Math.round((neutralWeight / totalWeight) * 100) / 100;
  const averageChroma = Math.round((weightedChroma / totalWeight) * 1000) / 1000;

  let warmCoolBalance: "warm" | "cool" | "balanced" | "achromatic" = "balanced";
  if (neutralProportion > 0.88) {
    warmCoolBalance = "achromatic";
  } else if (warmWeight > coolWeight * 1.6 && warmWeight > totalWeight * 0.08) {
    warmCoolBalance = "warm";
  } else if (coolWeight > warmWeight * 1.6 && coolWeight > totalWeight * 0.08) {
    warmCoolBalance = "cool";
  }

  return {
    distinctHueCount: hueBuckets.size,
    averageChroma,
    neutralProportion,
    warmCoolBalance,
  };
}
