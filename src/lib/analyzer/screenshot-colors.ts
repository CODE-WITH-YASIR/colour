import { PNG } from "pngjs";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { toColorCoordinates } from "@/lib/color/spaces";
import type { ExtractedColorSample } from "@/types/chroma";

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

/**
 * Quantizes dominant colors directly from a PNG screenshot buffer using
 * grid-bucket quantization + CIEDE2000 perceptual merging.
 */
export function extractDominantColorsFromPng(
  buffer: Buffer,
  maxColors = 8
): ExtractedColorSample[] {
  const png = PNG.sync.read(buffer);
  const { width, height, data } = png;
  if (!width || !height) return [];

  // Sample grid across screenshot (target ~4,500 pixels for fast deterministic clustering)
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 4500)));
  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  let totalSampled = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const idx = (width * y + x) * 4;
      const a = data[idx + 3];
      if (a < 200) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // 24-level bucket quantization
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
      } else {
        buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
      }
      totalSampled += 1;
    }
  }

  if (totalSampled === 0) return [];

  const rawClusters = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 28)
    .map((bucket) => ({
      hex: rgbToHex(bucket.rSum / bucket.count, bucket.gSum / bucket.count, bucket.bSum / bucket.count),
      count: bucket.count,
    }));

  // Merge perceptually close clusters (Delta E < 9)
  const merged: Array<{ hex: string; count: number }> = [];
  for (const cluster of rawClusters) {
    const match = merged.find((m) => getDeltaE2000(m.hex, cluster.hex) < 9);
    if (match) {
      match.count += cluster.count;
    } else {
      merged.push({ ...cluster });
    }
  }

  return merged
    .sort((a, b) => b.count - a.count)
    .slice(0, maxColors)
    .map((item) => {
      const coords = toColorCoordinates(item.hex);
      const inferredRole: ExtractedColorSample["inferredRole"] =
        coords.oklch.c < 0.03
          ? coords.oklch.l > 0.85
            ? "background"
            : coords.oklch.l < 0.28
              ? "text"
              : "surface"
          : "image-tone";

      return {
        hex: coords.hex,
        count: item.count,
        percentage: Math.round((item.count / totalSampled) * 1000) / 10,
        sources: ["screenshot"],
        inferredRole,
        oklch: coords.oklch,
      };
    });
}
