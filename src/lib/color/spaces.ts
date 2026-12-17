import {
  converter,
  formatHex,
  formatHex8,
  inGamut,
  parse,
  type Color,
  type Hsl,
  type Hsv,
  type Lab,
  type Lch,
  type Oklab,
  type Oklch,
  type Rgb,
} from "culori";
import type { ColorCoordinates, ColorFamily, OKLCHColor } from "@/types/chroma";

const toRgb = converter("rgb");
const toHsl = converter("hsl");
const toHsv = converter("hsv");
const toLab = converter("lab");
const toLch = converter("lch");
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

export function classifyColorFamily(oklch: OKLCHColor): ColorFamily {
  if (oklch.c < 0.028) return "Neutral";
  const h = normalizeHue(oklch.h);
  if (h < 18 || h >= 348) return "Red";
  if (h < 36) return "Coral";
  if (h < 56) return "Orange";
  if (h < 82) return "Amber";
  if (h < 108) return "Yellow";
  if (h < 134) return "Chartreuse";
  if (h < 164) return "Green";
  if (h < 192) return "Teal";
  if (h < 220) return "Cyan";
  if (h < 268) return "Blue";
  if (h < 288) return "Indigo";
  if (h < 312) return "Violet";
  if (h < 332) return "Magenta";
  return "Pink";
}

export function classifyOklchTemperature(oklch: OKLCHColor): "warm" | "cool" | "neutral" {
  if (oklch.c < 0.032) return "neutral";
  const h = normalizeHue(oklch.h);
  if ((h >= 12 && h <= 112) || h >= 338) return "warm";
  if (h >= 172 && h <= 308) return "cool";
  return "neutral";
}

export function describeColorName(oklch: OKLCHColor): string {
  const family = classifyColorFamily(oklch);
  const { l, c } = oklch;

  if (family === "Neutral") {
    if (l >= 0.96) return "Porcelain White";
    if (l >= 0.88) return "Alabaster Mist";
    if (l >= 0.72) return "Silver Stone";
    if (l >= 0.52) return "Slate Ash";
    if (l >= 0.34) return "Graphite Charcoal";
    if (l >= 0.19) return "Obsidian Ink";
    return "Deep Void";
  }

  const tonePrefix =
    l >= 0.88
      ? "Pale"
      : l >= 0.74
        ? c < 0.08
          ? "Soft"
          : "Pastel"
        : l <= 0.25
          ? "Midnight"
          : l <= 0.38
            ? "Deep"
            : c >= 0.16
              ? "Vivid"
              : c <= 0.065
                ? "Muted"
                : "Pure";

  return `${tonePrefix} ${family}`;
}

/**
 * Parses any CSS color string (HEX, HEX8, rgb(), rgba(), hsl(), hsv(), lch(), oklch(), oklab(), named color)
 * into a Culori color object. Returns null for invalid or completely transparent keywords.
 */
export function parseCssColor(input: string, allowLowAlpha = false): Color | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (
    !trimmed ||
    trimmed === "transparent" ||
    trimmed === "none" ||
    trimmed === "inherit" ||
    trimmed === "currentcolor" ||
    trimmed === "initial" ||
    trimmed === "unset"
  ) {
    return null;
  }
  // Skip CSS expressions/relative syntax (var(--x), calc(), color-mix(), rgb(from ...)) that culori cannot parse statically
  if (/\b(?:var|calc|env|clamp|min|max|color-mix|light-dark)\s*\(|\(\s*from\s+/i.test(trimmed)) {
    return null;
  }
  let parsed: Color | undefined;
  try {
    parsed = parse(trimmed);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  if (!allowLowAlpha && typeof parsed.alpha === "number" && parsed.alpha <= 0.05) {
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

export function hsvToHex(h: number, sPercent: number, vPercent: number): string {
  const hsvColor: Hsv = {
    mode: "hsv",
    h: normalizeHue(h),
    s: clamp(sPercent, 0, 100) / 100,
    v: clamp(vPercent, 0, 100) / 100,
  };
  const rgb = toRgb(hsvColor) as Rgb;
  return formatHex({
    mode: "rgb",
    r: clamp(rgb.r ?? 0, 0, 1),
    g: clamp(rgb.g ?? 0, 0, 1),
    b: clamp(rgb.b ?? 0, 0, 1),
  }).toUpperCase();
}

/**
 * Computes full deterministic color coordinates across HEX, HEX8, RGB, RGBA,
 * HSL, HSV, CIELAB, CIELCH, OKLAB, and OKLCH.
 */
export function toColorCoordinates(
  input: string | OKLCHColor,
  alphaOverride?: number
): ColorCoordinates {
  let color: Color | null = null;
  let inGamutFlag = true;
  let alpha = typeof alphaOverride === "number" ? clamp(alphaOverride, 0, 1) : 1;

  if (typeof input === "string") {
    color = parseCssColor(input, true);
    if (!color) {
      throw new Error(`Invalid CSS color input: "${input}"`);
    }
    inGamutFlag = isInSrgb(color);
    if (typeof color.alpha === "number" && alphaOverride === undefined) {
      alpha = clamp(color.alpha, 0, 1);
    }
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
    alpha,
  };

  const hex = formatHex({ ...rgbClamped, alpha: undefined }).toUpperCase();
  const hex8 = formatHex8(rgbClamped).toUpperCase();
  const hsl = toHsl(rgbClamped) as Hsl;
  const hsv = toHsv(rgbClamped) as Hsv;
  const lab = toLab(rgbClamped) as Lab;
  const lch = toLch(rgbClamped) as Lch;
  const oklab = toOklab(rgbClamped) as Oklab;
  const oklch = toOklch(rgbClamped) as Oklch;

  const r255 = Math.round(rgbClamped.r * 255);
  const g255 = Math.round(rgbClamped.g * 255);
  const b255 = Math.round(rgbClamped.b * 255);

  const oklchCoords: OKLCHColor = {
    l: round(oklch.l ?? 0, 4),
    c: round(oklch.c ?? 0, 4),
    h: round(normalizeHue(oklch.h ?? 0), 1),
  };

  return {
    hex,
    hex8,
    alpha: round(alpha, 2),
    rgb: { r: r255, g: g255, b: b255 },
    rgba: { r: r255, g: g255, b: b255, a: round(alpha, 2) },
    hsl: {
      h: Math.round(normalizeHue(hsl.h ?? 0)),
      s: Math.round((hsl.s ?? 0) * 100),
      l: Math.round((hsl.l ?? 0) * 100),
    },
    hsv: {
      h: Math.round(normalizeHue(hsv.h ?? 0)),
      s: Math.round((hsv.s ?? 0) * 100),
      v: Math.round((hsv.v ?? 0) * 100),
    },
    lab: {
      l: round(lab.l ?? 0, 2),
      a: round(lab.a ?? 0, 2),
      b: round(lab.b ?? 0, 2),
    },
    lch: {
      l: round(lch.l ?? 0, 2),
      c: round(lch.c ?? 0, 2),
      h: round(normalizeHue(lch.h ?? 0), 1),
    },
    oklab: {
      l: round(oklab.l ?? 0, 4),
      a: round(oklab.a ?? 0, 4),
      b: round(oklab.b ?? 0, 4),
    },
    oklch: oklchCoords,
    inSrgbGamut: inGamutFlag,
    family: classifyColorFamily(oklchCoords),
    temperature: classifyOklchTemperature(oklchCoords),
    closestName: describeColorName(oklchCoords),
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

export function formatRgbaCss(rgba: { r: number; g: number; b: number; a: number }): string {
  return `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
}

export function formatHslCss(hsl: { h: number; s: number; l: number }): string {
  return `hsl(${hsl.h}deg ${hsl.s}% ${hsl.l}%)`;
}

export function formatHsvCss(hsv: { h: number; s: number; v: number }): string {
  return `hsv(${hsv.h}deg ${hsv.s}% ${hsv.v}%)`;
}

export function formatLchCss(lch: { l: number; c: number; h: number }): string {
  return `lch(${lch.l.toFixed(1)}% ${lch.c.toFixed(1)} ${lch.h.toFixed(1)})`;
}
