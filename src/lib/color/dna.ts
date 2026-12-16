import { findAccessibleLightnessFix } from "./accessibility";
import { computeHarmonyTriad } from "./harmony";
import { getContrastRatio } from "./metrics";
import { clamp, normalizeHue, toColorCoordinates } from "./spaces";
import type { ColorCoordinates, ColourDnaResult, OKLCHColor } from "@/types/chroma";

function makeCoords(l: number, c: number, h: number): ColorCoordinates {
  return toColorCoordinates({
    l: clamp(l, 0.04, 0.99),
    c: clamp(c, 0, 0.28),
    h: normalizeHue(h),
  });
}

function shiftHueTowards(hue: number, targetHue: number, amountDeg: number): number {
  const diff = ((targetHue - hue + 540) % 360) - 180;
  const step = Math.sign(diff) * Math.min(Math.abs(diff), amountDeg);
  return normalizeHue(hue + step);
}

/**
 * Generates the complete Colour DNA mathematical profile for any seed colour:
 * 11 variation families, 6 harmony systems, accessible text pairings, and
 * suitable surface combinations.
 */
export function generateColourDna(seedInput: string | OKLCHColor): ColourDnaResult {
  const seed = toColorCoordinates(seedInput);
  const { l, c, h } = seed.oklch;
  const baseC = Math.max(c, 0.05);

  const extremelyLight = [0.975, 0.95, 0.92].map((lv) =>
    makeCoords(lv, Math.min(baseC * 0.28, 0.045), h)
  );
  const softPastel = [0.89, 0.84, 0.79].map((lv) =>
    makeCoords(lv, clamp(baseC * 0.48, 0.035, 0.085), h)
  );
  const neutral = [0.93, 0.72, 0.45, 0.22].map((lv) =>
    makeCoords(lv, 0.012, h)
  );
  const original = [
    makeCoords(clamp(l + 0.05, 0.1, 0.95), c, h),
    seed,
    makeCoords(clamp(l - 0.05, 0.1, 0.95), c, h),
  ];
  const rich = [0.56, 0.5, 0.44].map((lv) =>
    makeCoords(lv, clamp(baseC * 1.15, 0.09, 0.22), h)
  );
  const deep = [0.38, 0.32, 0.27].map((lv) =>
    makeCoords(lv, clamp(baseC * 0.9, 0.05, 0.16), h)
  );
  const extremelyDark = [0.21, 0.16, 0.11].map((lv) =>
    makeCoords(lv, clamp(baseC * 0.5, 0.018, 0.08), h)
  );
  const muted = [0.68, 0.52, 0.36].map((lv) =>
    makeCoords(lv, clamp(baseC * 0.38, 0.02, 0.065), h)
  );
  const vibrant = [0.66, 0.58, 0.5].map((lv) =>
    makeCoords(lv, clamp(baseC * 1.45, 0.14, 0.26), h)
  );
  const warmShifted = [12, 24, 38].map((deg) =>
    makeCoords(l, baseC, shiftHueTowards(h, 48, deg))
  );
  const coolShifted = [12, 24, 38].map((deg) =>
    makeCoords(l, baseC, shiftHueTowards(h, 245, deg))
  );

  // Harmonies
  const compTriad = computeHarmonyTriad(seed.oklch, "complementary");
  const anaTriad = computeHarmonyTriad(seed.oklch, "analogous");
  const splitTriad = computeHarmonyTriad(seed.oklch, "split-complementary");
  const triadic = computeHarmonyTriad(seed.oklch, "triadic");
  const tetradic = computeHarmonyTriad(seed.oklch, "tetradic");
  const monoTriad = computeHarmonyTriad(seed.oklch, "monochromatic");

  const harmonies = {
    complementary: [seed, toColorCoordinates(compTriad.accent)],
    analogous: [
      toColorCoordinates(anaTriad.accent),
      seed,
      toColorCoordinates(anaTriad.secondary),
    ],
    splitComplementary: [
      seed,
      toColorCoordinates(splitTriad.secondary),
      toColorCoordinates(splitTriad.accent),
    ],
    triadic: [
      seed,
      toColorCoordinates(triadic.secondary),
      toColorCoordinates(triadic.accent),
    ],
    tetradic: [
      seed,
      toColorCoordinates(tetradic.secondary),
      toColorCoordinates(tetradic.accent),
      makeCoords(l, baseC, normalizeHue(h + 270)),
    ],
    monochromatic: [
      makeCoords(clamp(l + 0.28, 0.2, 0.94), baseC * 0.55, h),
      toColorCoordinates(monoTriad.secondary),
      seed,
      toColorCoordinates(monoTriad.accent),
    ],
  };

  // Accessible text pairings when seed is used as a surface/button background
  const candidateTexts = [
    { role: "Crisp Light Text", hex: "#FAFAFB" },
    { role: "Deep Ink Text", hex: "#0B0D12" },
    {
      role: "Tinted Dark Ink",
      hex: makeCoords(0.18, 0.025, h).hex,
    },
    {
      role: "Tinted Light Text",
      hex: makeCoords(0.95, 0.015, h).hex,
    },
  ];

  const accessibleTextPairings = candidateTexts
    .map((item) => {
      const ratio = getContrastRatio(item.hex, seed.hex);
      return {
        text: toColorCoordinates(item.hex),
        role: item.role,
        ratio,
        level: (ratio >= 7.0 ? "AAA" : "AA") as "AAA" | "AA",
      };
    })
    .filter((p) => p.ratio >= 4.5);

  if (accessibleTextPairings.length === 0) {
    const fixed = findAccessibleLightnessFix("#0B0D12", seed.hex, 4.5);
    if (fixed) {
      accessibleTextPairings.push({
        text: toColorCoordinates(fixed.hex),
        role: "Auto-Calibrated Ink",
        ratio: fixed.ratio,
        level: fixed.ratio >= 7.0 ? "AAA" : "AA",
      });
    }
  }

  // Suitable surfaces when seed is used as interactive/accent foreground
  const candidateSurfaces = [
    { usage: "Clean Paper Canvas", hex: makeCoords(0.985, 0.007, h).hex },
    { usage: "Subtle Tinted Card", hex: makeCoords(0.955, 0.014, h).hex },
    { usage: "Obsidian Dark Canvas", hex: makeCoords(0.145, 0.01, h).hex },
    { usage: "Elevated Dark Surface", hex: makeCoords(0.205, 0.014, h).hex },
  ];

  const suitableSurfaces = candidateSurfaces
    .map((s) => ({
      surface: toColorCoordinates(s.hex),
      contrastWithSeed: getContrastRatio(seed.hex, s.hex),
      usage: s.usage,
    }))
    .sort((a, b) => b.contrastWithSeed - a.contrastWithSeed);

  return {
    seed,
    variations: {
      extremelyLight,
      softPastel,
      neutral,
      original,
      rich,
      deep,
      extremelyDark,
      muted,
      vibrant,
      warmShifted,
      coolShifted,
    },
    harmonies,
    accessibleTextPairings,
    suitableSurfaces,
  };
}
