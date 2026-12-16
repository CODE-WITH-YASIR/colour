import { clamp, normalizeHue, oklchToHex, toColorCoordinates } from "./spaces";
import type { HarmonyType, OKLCHColor, PaletteScales, ScaleStep, TonalScale } from "@/types/chroma";

const SCALE_LIGHTNESS_MAP: Array<{ step: ScaleStep; l: number; chromaFactor: number }> = [
  { step: "50", l: 0.975, chromaFactor: 0.16 },
  { step: "100", l: 0.94, chromaFactor: 0.28 },
  { step: "200", l: 0.875, chromaFactor: 0.48 },
  { step: "300", l: 0.785, chromaFactor: 0.72 },
  { step: "400", l: 0.68, chromaFactor: 0.92 },
  { step: "500", l: 0.58, chromaFactor: 1.0 },
  { step: "600", l: 0.485, chromaFactor: 0.96 },
  { step: "700", l: 0.395, chromaFactor: 0.84 },
  { step: "800", l: 0.31, chromaFactor: 0.68 },
  { step: "900", l: 0.235, chromaFactor: 0.52 },
  { step: "950", l: 0.165, chromaFactor: 0.36 },
];

/**
 * Generates an 11-step perceptual tonal scale (50..950) in OKLCH space with
 * tapered chroma at the lightest and darkest stops to avoid muddy or clipped edges.
 */
export function generateOklchScale(seed: OKLCHColor, isNeutral = false): TonalScale {
  const baseChroma = isNeutral ? Math.min(seed.c, 0.018) : clamp(seed.c, 0.04, 0.24);
  const entries = SCALE_LIGHTNESS_MAP.map(({ step, l, chromaFactor }) => {
    const c = isNeutral ? baseChroma * (l > 0.9 || l < 0.2 ? 0.65 : 1) : baseChroma * chromaFactor;
    return [step, oklchToHex(l, c, seed.h)] as const;
  });
  return Object.fromEntries(entries) as TonalScale;
}

export function buildPaletteScales(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  neutralHue: number,
  neutralChroma = 0.012
): PaletteScales {
  const p = toColorCoordinates(primaryHex).oklch;
  const s = toColorCoordinates(secondaryHex).oklch;
  const a = toColorCoordinates(accentHex).oklch;

  return {
    primary: generateOklchScale(p, false),
    secondary: generateOklchScale(s, false),
    accent: generateOklchScale(a, false),
    neutral: generateOklchScale({ l: 0.5, c: neutralChroma, h: neutralHue }, true),
  };
}

/**
 * Computes harmonious secondary & accent OKLCH hues/colors from a primary anchor
 * using perceptual OKLCH relationships rather than distorted HSL wheels.
 */
export function computeHarmonyTriad(
  primary: OKLCHColor,
  harmony: HarmonyType,
  customOffsets?: [number, number]
): { primary: OKLCHColor; secondary: OKLCHColor; accent: OKLCHColor } {
  const h = normalizeHue(primary.h);
  const c = clamp(primary.c, 0.04, 0.24);
  const l = clamp(primary.l, 0.28, 0.72);

  switch (harmony) {
    case "complementary":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.08, 0.3, 0.78), c: clamp(c * 0.55, 0.03, 0.14), h: normalizeHue(h + 12) },
        accent: { l: clamp(l + 0.04, 0.38, 0.74), c: clamp(c * 1.05, 0.08, 0.22), h: normalizeHue(h + 180) },
      };
    case "analogous":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.06, 0.34, 0.78), c: clamp(c * 0.75, 0.04, 0.18), h: normalizeHue(h + 28) },
        accent: { l: clamp(l - 0.02, 0.36, 0.74), c: clamp(c * 1.1, 0.08, 0.22), h: normalizeHue(h - 32) },
      };
    case "triadic":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.04, 0.34, 0.76), c: clamp(c * 0.7, 0.04, 0.16), h: normalizeHue(h + 120) },
        accent: { l: clamp(l + 0.06, 0.38, 0.76), c: clamp(c * 0.95, 0.07, 0.21), h: normalizeHue(h + 240) },
      };
    case "split-complementary":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.05, 0.34, 0.76), c: clamp(c * 0.65, 0.04, 0.16), h: normalizeHue(h + 150) },
        accent: { l: clamp(l + 0.03, 0.38, 0.74), c: clamp(c * 1.05, 0.08, 0.22), h: normalizeHue(h + 210) },
      };
    case "tetradic":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.08, 0.34, 0.78), c: clamp(c * 0.65, 0.04, 0.15), h: normalizeHue(h + 90) },
        accent: { l: clamp(l + 0.02, 0.38, 0.74), c: clamp(c * 1.0, 0.08, 0.21), h: normalizeHue(h + 180) },
      };
    case "monochromatic":
      return {
        primary: { l, c, h },
        secondary: { l: clamp(l + 0.18, 0.45, 0.84), c: clamp(c * 0.45, 0.02, 0.1), h },
        accent: { l: clamp(l - 0.12, 0.25, 0.62), c: clamp(c * 1.15, 0.06, 0.22), h: normalizeHue(h + 6) },
      };
    case "neutral-based":
      return {
        primary: { l: clamp(l, 0.22, 0.55), c: clamp(c * 0.45, 0.015, 0.08), h },
        secondary: { l: clamp(l + 0.14, 0.38, 0.78), c: clamp(c * 0.28, 0.01, 0.05), h: normalizeHue(h + 10) },
        accent: { l: clamp(l + 0.06, 0.42, 0.7), c: clamp(Math.max(c, 0.12), 0.1, 0.22), h: normalizeHue(h + (customOffsets?.[1] ?? 35)) },
      };
    case "custom":
    default:
      return {
        primary: { l, c, h },
        secondary: {
          l: clamp(l + 0.06, 0.32, 0.78),
          c: clamp(c * 0.72, 0.04, 0.17),
          h: normalizeHue(h + (customOffsets?.[0] ?? 42)),
        },
        accent: {
          l: clamp(l + 0.02, 0.36, 0.74),
          c: clamp(c * 1.05, 0.08, 0.22),
          h: normalizeHue(h + (customOffsets?.[1] ?? 165)),
        },
      };
  }
}
