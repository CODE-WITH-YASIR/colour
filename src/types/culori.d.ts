declare module "culori" {
  export interface Rgb {
    mode: "rgb";
    r: number;
    g: number;
    b: number;
    alpha?: number;
  }

  export interface Hsl {
    mode: "hsl";
    h?: number;
    s: number;
    l: number;
    alpha?: number;
  }

  export interface Hsv {
    mode: "hsv";
    h?: number;
    s: number;
    v: number;
    alpha?: number;
  }

  export interface Lab {
    mode: "lab";
    l: number;
    a: number;
    b: number;
    alpha?: number;
  }

  export interface Lch {
    mode: "lch";
    l: number;
    c: number;
    h?: number;
    alpha?: number;
  }

  export interface Oklab {
    mode: "oklab";
    l: number;
    a: number;
    b: number;
    alpha?: number;
  }

  export interface Oklch {
    mode: "oklch";
    l: number;
    c: number;
    h?: number;
    alpha?: number;
  }

  export type Color = Rgb | Hsl | Hsv | Lab | Lch | Oklab | Oklch | { mode: string; alpha?: number };

  export function parse(color: string): Color | undefined;
  export function formatHex(color: Color): string;
  export function formatHex8(color: Color): string;
  export function formatRgb(color: Color): string;
  export function inGamut(mode: "rgb" | "p3" | "rec2020"): (color: Color) => boolean;
  export function wcagContrast(a: Color | string, b: Color | string): number;
  export function differenceCiede2000(): (a: Color | string, b: Color | string) => number;

  export function converter(mode: "rgb"): (color: Color | string) => Rgb | undefined;
  export function converter(mode: "hsl"): (color: Color | string) => Hsl | undefined;
  export function converter(mode: "hsv"): (color: Color | string) => Hsv | undefined;
  export function converter(mode: "lab"): (color: Color | string) => Lab | undefined;
  export function converter(mode: "lch"): (color: Color | string) => Lch | undefined;
  export function converter(mode: "oklab"): (color: Color | string) => Oklab | undefined;
  export function converter(mode: "oklch"): (color: Color | string) => Oklch | undefined;
}
