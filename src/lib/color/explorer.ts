import { getDeltaE2000 } from "./metrics";
import { normalizeHue, oklchToHex, parseCssColor, toColorCoordinates } from "./spaces";
import type { ColorCoordinates, ColorFamily } from "@/types/chroma";

export interface InfiniteColorQuery {
  query?: string;
  family?: ColorFamily | "All";
  brightness?: "All" | "Light" | "Medium" | "Dark";
  saturation?: "All" | "Neutral" | "Muted" | "Balanced" | "Vibrant";
  temperature?: "All" | "warm" | "cool" | "neutral";
  similarToHex?: string;
  page?: number;
  pageSize?: number;
}

export interface InfiniteColorPage {
  items: ColorCoordinates[];
  totalVirtualColors: number;
  page: number;
  pageSize: number;
  totalPages: number;
  directMatch?: ColorCoordinates;
}

// Continuous OKLCH lattice resolution: 72 hues × 12 lightness stops × 7 chroma stops = 6,048+ chromatic + neutral steps
// Plus arbitrary exact search/similar generation
const HUE_STEPS = 72; // every 5 deg
const LIGHTNESS_STOPS = [0.96, 0.91, 0.85, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.22, 0.14];
const CHROMA_STOPS = [0.008, 0.028, 0.055, 0.09, 0.135, 0.185, 0.24];

const FAMILY_HUE_HINTS: Record<string, number[]> = {
  red: [5, 12],
  crimson: [14, 355],
  coral: [25, 32],
  orange: [42, 48],
  amber: [65, 74],
  gold: [78, 86],
  yellow: [94, 102],
  chartreuse: [120, 128],
  olive: [115, 130],
  green: [145, 154],
  sage: [148, 160],
  emerald: [155, 164],
  teal: [176, 185],
  cyan: [200, 212],
  blue: [238, 250],
  cobalt: [255, 264],
  navy: [250, 260],
  indigo: [272, 280],
  violet: [294, 304],
  purple: [296, 306],
  magenta: [320, 328],
  pink: [338, 345],
  rose: [345, 354],
};

function passesFilters(coords: ColorCoordinates, q: InfiniteColorQuery): boolean {
  if (q.family && q.family !== "All" && coords.family !== q.family) return false;
  if (q.temperature && q.temperature !== "All" && coords.temperature !== q.temperature) {
    return false;
  }

  if (q.brightness && q.brightness !== "All") {
    const l = coords.oklch.l;
    if (q.brightness === "Light" && l < 0.72) return false;
    if (q.brightness === "Medium" && (l < 0.36 || l >= 0.72)) return false;
    if (q.brightness === "Dark" && l >= 0.36) return false;
  }

  if (q.saturation && q.saturation !== "All") {
    const c = coords.oklch.c;
    if (q.saturation === "Neutral" && c >= 0.03) return false;
    if (q.saturation === "Muted" && (c < 0.03 || c >= 0.075)) return false;
    if (q.saturation === "Balanced" && (c < 0.075 || c >= 0.145)) return false;
    if (q.saturation === "Vibrant" && c < 0.145) return false;
  }

  return true;
}

/**
 * Generates perceptually similar colors around any target HEX in continuous OKLCH space.
 */
export function findSimilarColors(targetHex: string, count = 24): ColorCoordinates[] {
  const seed = toColorCoordinates(targetHex);
  const { l, c, h } = seed.oklch;
  const results = new Map<string, { coords: ColorCoordinates; dist: number }>();

  const lOffsets = [-0.14, -0.08, -0.04, 0, 0.04, 0.08, 0.14];
  const cOffsets = [-0.04, -0.02, 0, 0.02, 0.04];
  const hOffsets = [-18, -10, -5, 0, 5, 10, 18];

  for (const dl of lOffsets) {
    for (const dc of cOffsets) {
      for (const dh of hOffsets) {
        const nl = Math.min(0.97, Math.max(0.1, l + dl));
        const nc = Math.max(0.005, c + dc);
        const nh = normalizeHue(h + dh);
        const hex = oklchToHex(nl, nc, nh);
        if (hex === seed.hex || results.has(hex)) continue;
        const dist = getDeltaE2000(seed.hex, hex);
        if (dist > 0.5 && dist < 24) {
          results.set(hex, { coords: toColorCoordinates(hex), dist });
        }
      }
    }
  }

  return Array.from(results.values())
    .sort((a, b) => a.dist - b.dist)
    .slice(0, count)
    .map((item) => item.coords);
}

/**
 * Paginated mathematical color explorer over continuous OKLCH space.
 * Supports searching by HEX, RGB, hue degree, or natural color descriptors.
 */
export function queryInfiniteColors(rawQuery: InfiniteColorQuery): InfiniteColorPage {
  const page = Math.max(1, rawQuery.page ?? 1);
  const pageSize = Math.max(12, Math.min(96, rawQuery.pageSize ?? 48));
  const search = (rawQuery.query ?? "").trim();

  let directMatch: ColorCoordinates | undefined;

  // 1. Direct CSS / HEX / RGB parsing
  if (search) {
    const maybeRgb = search.match(/^(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})$/);
    const candidateStr = maybeRgb
      ? `rgb(${maybeRgb[1]}, ${maybeRgb[2]}, ${maybeRgb[3]})`
      : search;

    if (parseCssColor(candidateStr)) {
      try {
        directMatch = toColorCoordinates(candidateStr);
      } catch {
        // Not a direct color literal
      }
    }
  }

  // 2. Similar colors mode
  if (rawQuery.similarToHex && parseCssColor(rawQuery.similarToHex)) {
    const similar = findSimilarColors(rawQuery.similarToHex, pageSize * 2);
    const filtered = similar.filter((c) => passesFilters(c, rawQuery));
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      totalVirtualColors: filtered.length,
      page,
      pageSize,
      totalPages,
      directMatch: toColorCoordinates(rawQuery.similarToHex),
    };
  }

  // 3. Hue-angle query (e.g. "hue:240" or "240deg")
  const hueQueryMatch = search.match(/^(?:hue[:\s]*)?(\d{1,3})\s*(?:deg|°)?$/i);
  const targetHue = hueQueryMatch ? Number(hueQueryMatch[1]) % 360 : null;

  // 4. Text / color-family keyword match
  const searchLower = search.toLowerCase();
  let keywordHues: number[] | null = null;
  if (searchLower && !directMatch && targetHue === null) {
    for (const [kw, hues] of Object.entries(FAMILY_HUE_HINTS)) {
      if (searchLower.includes(kw)) {
        keywordHues = hues;
        break;
      }
    }
  }

  // Generate candidate lattice deterministically without storing 6,000+ objects in memory
  const seenHexes = new Set<string>();
  const matches: ColorCoordinates[] = [];

  if (directMatch) {
    seenHexes.add(directMatch.hex);
    matches.push(directMatch);
    for (const sim of findSimilarColors(directMatch.hex, 47)) {
      if (!seenHexes.has(sim.hex) && passesFilters(sim, rawQuery)) {
        seenHexes.add(sim.hex);
        matches.push(sim);
      }
    }
  } else {
    const hueCandidates: number[] =
      targetHue !== null
        ? [targetHue - 6, targetHue - 3, targetHue, targetHue + 3, targetHue + 6].map(normalizeHue)
        : keywordHues
          ? [
              ...keywordHues.flatMap((h) => [h - 8, h - 4, h, h + 4, h + 8].map(normalizeHue)),
            ]
          : Array.from({ length: HUE_STEPS }, (_, i) => i * (360 / HUE_STEPS));

    for (const h of hueCandidates) {
      for (const l of LIGHTNESS_STOPS) {
        for (const c of CHROMA_STOPS) {
          const hex = oklchToHex(l, c, h);
          if (seenHexes.has(hex)) continue;
          const coords = toColorCoordinates(hex);
          if (!passesFilters(coords, rawQuery)) continue;

          if (
            searchLower &&
            !keywordHues &&
            targetHue === null &&
            !coords.closestName?.toLowerCase().includes(searchLower) &&
            !coords.family?.toLowerCase().includes(searchLower) &&
            !coords.hex.toLowerCase().includes(searchLower)
          ) {
            continue;
          }

          seenHexes.add(hex);
          matches.push(coords);
        }
      }
    }
  }

  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: matches.slice(start, start + pageSize),
    totalVirtualColors: matches.length,
    page: safePage,
    pageSize,
    totalPages,
    directMatch,
  };
}
