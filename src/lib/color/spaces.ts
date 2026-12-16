import {
  converter,
  formatHex,
  inGamut,
  parse,
  type Color,
  type Hsl,
  type Lab,
  type Oklab,
  type Oklch,
  type Rgb,
} from "culori";
import type { ColorCoordinates, OKLCHColor } from "@/types/chroma";

const toRgb = converter("rgb");
const toHsl = converter("hsl");
const toLab = converter("lab");
const toOklab = converter("oklab");
const toOklch = converter("oklch");
const isInSrgb = inGamut("rgb");

function round(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function normalizeHue(hue: number): number {
  const h = hue % 360;
  return h < 0 ? h + 360 : h;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Parses any CSS color string (HEX, rgb(), hsl(), oklch(), oklab(), named color)
 * into a Culori color object. Returns null for invalid or transparent-only values.
 */
export function parseCssColor(input: string): Color | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed === "transparent" || trimmed === "none" || trimmed === "inherit") {
    return null;
  }
  const parsed = parse(trimmed);
  if (!parsed) return null;
  if (typeof parsed.alpha === "number" && parsed.alpha <= 0.05) {
    return null;
  }
  return parsed;
}

/**
 * Maps an OKLCH color into the sRGB gamut by binary-searching chroma while
 * preserving perceptual lightness (L) and hue (H).
 */
export function gamutMapOklchToSrgb(l: number, c: number, h: number): Oklch {
  const clampedL = clamp(l, 0, 1);
  const normalizedH = normalizeHue(h);
  const targetC = Math.max(0, c);

  const candidate: Oklch = { mode: "oklch", l: clampedL, c: targetC, h: normalizedH };
  if (isInSrgb(candidate)) {
    return candidate;
  }

  let low = 0;
  let high = targetC;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (isInSrgb({ mode: "oklch", l: clampedL, c: mid, h: normalizedH })) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return { mode: "oklch", l: clampedL, c: round(low, 5), h: normalizedH };
}

/**
 * Converts an OKLCH specification into a gamut-mapped sRGB HEX string.
 */
export function oklchToHex(l: number, c: number, h: number): string {
  const mapped = gamutMapOklchToSrgb(l, c, h);
  const rgb = toRgb(mapped) as Rgb;
  const clampedRgb: Rgb = {
    mode: "rgb",
    r: clamp(rgb.r ?? 0, 0, 1),
    g: clamp(rgb.g ?? 0, 0, 1),
    b: clamp(rgb.b ?? 0, 0, 1),
  };
  return formatHex(clampedRgb).toUpperCase();
}

/**
 * Computes full deterministic color coordinates across HEX, RGB, HSL, CIELAB, OKLAB, and OKLCH.
 */
export function toColorCoordinates(input: string | OKLCHColor): ColorCoordinates {
  let color: Color | null = null;
  let inGamutFlag = true;

  if (typeof input === "string") {
    color = parseCssColor(input);
    if (!color) {
      throw new Error(`Invalid CSS color input: "${input}"`);
    }
    inGamutFlag = isInSrgb(color);
  } else {
    const raw: Oklch = {
      mode: "oklch",
      l: clamp(input.l, 0, 1),
      c: Math.max(0, input.c),
      h: normalizeHue(input.h),
    };
    inGamutFlag = isInSrgb(raw);
    color = gamutMapOklchToSrgb(raw.l, raw.c, raw.h ?? 0);
  }

  const rgbRaw = toRgb(color) as Rgb;
  const rgbClamped: Rgb = {
    mode: "rgb",
    r: clamp(rgbRaw.r ?? 0, 0, 1),
    g: clamp(rgbRaw.g ?? 0, 0, 1),
    b: clamp(rgbRaw.b ?? 0, 0, 1),
  };

  const hex = formatHex(rgbClamped).toUpperCase();
  const hsl = toHsl(rgbClamped) as Hsl;
  const lab = toLab(rgbClamped) as Lab;
  const oklab = toOklab(rgbClamped) as Oklab;
  const oklch = toOklch(rgbClamped) as Oklch;

  return {
    hex,
    rgb: {
      r: Math.round(rgbClamped.r * 255),
      g: Math.round(rgbClamped.g * 255),
      b: Math.round(rgbClamped.b * 255),
    },
    hsl: {
      h: Math.round(normalizeHue(hsl.h ?? 0)),
      s: Math.round((hsl.s ?? 0) * 100),
      l: Math.round((hsl.l ?? 0) * 100),
    },
    lab: {
      l: round(lab.l ?? 0, 2),
      a: round(lab.a ?? 0, 2),
      b: round(lab.b ?? 0, 2),
    },
    oklab: {
      l: round(oklab.l ?? 0, 4),
      a: round(oklab.a ?? 0, 4),
      b: round(oklab.b ?? 0, 4),
    },
    oklch: {
      l: round(oklch.l ?? 0, 4),
      c: round(oklch.c ?? 0, 4),
      h: round(normalizeHue(oklch.h ?? 0), 1),
    },
    inSrgbGamut: inGamutFlag,
  };
}

export function hexToOklch(hex: string): OKLCHColor {
  return toColorCoordinates(hex).oklch;
}

export function formatOklchCss(oklch: OKLCHColor): string {
  return `oklch(${(oklch.l * 100).toFixed(1)}% ${oklch.c.toFixed(4)} ${oklch.h.toFixed(1)})`;
}

export function formatRgbCss(rgb: { r: number; g: number; b: number }): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

export function formatHslCss(hsl: { h: number; s: number; l: number }): string {
  return `hsl(${hsl.h}deg ${hsl.s}% ${hsl.l}%)`;
}
