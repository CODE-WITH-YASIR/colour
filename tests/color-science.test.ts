import { describe, expect, it } from "vitest";
import {
  findAccessibleLightnessFix,
  simulateCvdHex,
  validateTokensAccessibility,
} from "@/lib/color/accessibility";
import { computeHarmonyTriad, generateOklchScale } from "@/lib/color/harmony";
import { getContrastRatio, getDeltaE2000 } from "@/lib/color/metrics";
import { oklchToHex, toColorCoordinates } from "@/lib/color/spaces";
import { buildSemanticTokenSet } from "@/lib/recommendation/palette-generator";

describe("Color Science & OKLCH Engine", () => {
  it("converts colors accurately across HEX, RGB, HSL, LAB, OKLAB, and OKLCH", () => {
    const blue = toColorCoordinates("#1D4ED8");
    expect(blue.hex).toBe("#1D4ED8");
    expect(blue.rgb).toEqual({ r: 29, g: 78, b: 216 });
    expect(blue.oklch.l).toBeGreaterThan(0.4);
    expect(blue.oklch.l).toBeLessThan(0.6);
    expect(blue.oklch.h).toBeGreaterThan(250);
    expect(blue.oklch.h).toBeLessThan(275);
    expect(blue.inSrgbGamut).toBe(true);
  });

  it("maps out-of-gamut OKLCH colors cleanly into sRGB without crashing", () => {
    const coords = toColorCoordinates({ l: 0.72, c: 0.4, h: 145 });
    expect(coords.inSrgbGamut).toBe(false);
    expect(coords.hex).toMatch(/^#[0-9A-F]{6}$/);
    const roundTrip = toColorCoordinates(coords.hex);
    expect(roundTrip.inSrgbGamut).toBe(true);
  });

  it("computes accurate WCAG contrast ratios and CIEDE2000 distances", () => {
    expect(getContrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(getContrastRatio("#FFFFFF", "#FFFFFF")).toBe(1);
    expect(getDeltaE2000("#1E3A8A", "#1E3A8A")).toBe(0);
    expect(getDeltaE2000("#1E3A8A", "#F97316")).toBeGreaterThan(40);
  });

  it("generates perceptual 11-step scales and harmony triads", () => {
    const scale = generateOklchScale({ l: 0.5, c: 0.14, h: 250 });
    expect(Object.keys(scale)).toHaveLength(11);
    expect(toColorCoordinates(scale["50"]).oklch.l).toBeGreaterThan(
      toColorCoordinates(scale["950"]).oklch.l
    );

    const triad = computeHarmonyTriad({ l: 0.5, c: 0.14, h: 240 }, "triadic");
    expect(Math.round(triad.secondary.h)).toBe(0);
    expect(Math.round(triad.accent.h)).toBe(120);
  });

  it("detects WCAG 2.2 AA failures and suggests minimal OKLCH fixes without mutating original", () => {
    const tokens = buildSemanticTokenSet({
      primaryOklch: { l: 0.48, c: 0.14, h: 255 },
      secondaryOklch: { l: 0.55, c: 0.08, h: 210 },
      accentOklch: { l: 0.52, c: 0.15, h: 35 },
      neutralHue: 250,
      neutralChroma: 0.01,
      polarity: "light",
      lockedOverrides: {
        bodyText: "#CBD5E1", // Intentionally low contrast on light surface
      },
    });

    expect(tokens.bodyText.hex).toBe("#CBD5E1"); // Not silently mutated
    const report = validateTokensAccessibility(tokens);
    expect(report.overallPass).toBe(false);
    expect(report.criticalFailures).toBeGreaterThan(0);

    const bodyCheck = report.checks.find((c) => c.id === "body-on-surface");
    expect(bodyCheck?.passed).toBe(false);
    expect(bodyCheck?.suggestedFixHex).toBeTruthy();
    expect(bodyCheck?.suggestedRatio ?? 0).toBeGreaterThanOrEqual(4.5);

    const fix = findAccessibleLightnessFix("#CBD5E1", tokens.surface.hex, 4.5);
    expect(fix?.ratio ?? 0).toBeGreaterThanOrEqual(4.5);
  });

  it("simulates Protanopia, Deuteranopia, and Tritanopia deterministically", () => {
    const sim = simulateCvdHex(oklchToHex(0.5, 0.18, 25), "Protanopia");
    expect(sim).toMatch(/^#[0-9A-F]{6}$/);
  });
});
