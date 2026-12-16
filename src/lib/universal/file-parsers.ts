import * as cheerio from "cheerio";
import { unzlibSync } from "fflate";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { extractDominantColorsFromPng } from "@/lib/analyzer/screenshot-colors";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { parseCssColor, toColorCoordinates } from "@/lib/color/spaces";
import type { ExtractedColorSample } from "@/types/chroma";

export const MAX_SINGLE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ParsedFileArtifact {
  fileName: string;
  extension: string;
  kind: "image" | "svg" | "pdf" | "code" | "document" | "zip" | "unsupported";
  sizeBytes: number;
  extractedText: string;
  headings: string[];
  colors: ExtractedColorSample[];
  cssVariables: Record<string, string>;
  svgMarkup?: string;
  imageDataUrl?: string;
  htmlPreview?: string;
  limitations: string[];
  codeHints?: {
    framework?: string;
    componentNames: string[];
    tailwindColors: Record<string, string>;
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const b2h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${b2h(r)}${b2h(g)}${b2h(b)}`.toUpperCase();
}

function clusterRgbaPixels(
  data: Uint8Array | Buffer,
  width: number,
  height: number,
  maxColors = 8
): ExtractedColorSample[] {
  if (!width || !height) return [];
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 4500)));
  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  let totalSampled = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const idx = (width * y + x) * 4;
      const a = data[idx + 3];
      if (a < 180) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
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

  const raw = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 28)
    .map((b) => ({
      hex: rgbToHex(b.rSum / b.count, b.gSum / b.count, b.bSum / b.count),
      count: b.count,
    }));

  const merged: Array<{ hex: string; count: number }> = [];
  for (const c of raw) {
    const match = merged.find((m) => getDeltaE2000(m.hex, c.hex) < 9);
    if (match) match.count += c.count;
    else merged.push({ ...c });
  }

  return merged
    .sort((a, b) => b.count - a.count)
    .slice(0, maxColors)
    .map((m) => {
      const coords = toColorCoordinates(m.hex);
      return {
        hex: coords.hex,
        count: m.count,
        percentage: Math.round((m.count / totalSampled) * 1000) / 10,
        sources: ["screenshot"],
        inferredRole: coords.oklch.c < 0.03 ? "surface" : "image-tone",
        oklch: coords.oklch,
      };
    });
}

function extractColorLiteralsFromText(
  text: string,
  source: ExtractedColorSample["sources"][number] = "css-var"
): { colors: ExtractedColorSample[]; cssVariables: Record<string, string> } {
  const cssVariables: Record<string, string> = {};
  const counts = new Map<string, number>();

  const varRegex = /(--[a-zA-Z0-9-_]+)\s*:\s*([^;}\n]+)/g;
  let vm: RegExpExecArray | null;
  while ((vm = varRegex.exec(text)) !== null) {
    const varName = vm[1].trim();
    const rawVal = vm[2].trim();
    if (parseCssColor(rawVal) && Object.keys(cssVariables).length < 60) {
      try {
        const hex = toColorCoordinates(rawVal).hex;
        cssVariables[varName] = hex;
        counts.set(hex, (counts.get(hex) ?? 0) + 4);
      } catch {
        // skip
      }
    }
  }

  const hexRegex = /#[0-9a-fA-F]{6}\b/g;
  const hexMatches = text.match(hexRegex) ?? [];
  for (const h of hexMatches.slice(0, 300)) {
    const upper = h.toUpperCase();
    counts.set(upper, (counts.get(upper) ?? 0) + 1);
  }

  const fnRegex = /(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]{3,48}\)/gi;
  const fnMatches = text.match(fnRegex) ?? [];
  for (const fn of fnMatches.slice(0, 120)) {
    if (parseCssColor(fn)) {
      try {
        const hex = toColorCoordinates(fn).hex;
        counts.set(hex, (counts.get(hex) ?? 0) + 1);
      } catch {
        // skip
      }
    }
  }

  const total = Array.from(counts.values()).reduce((s, v) => s + v, 0) || 1;
  const colors: ExtractedColorSample[] = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([hex, count]) => {
      const coords = toColorCoordinates(hex);
      return {
        hex,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
        sources: [source],
        inferredRole:
          coords.oklch.c < 0.03
            ? coords.oklch.l > 0.85
              ? "background"
              : coords.oklch.l < 0.28
                ? "text"
                : "surface"
            : "accent",
        oklch: coords.oklch,
      };
    });

  return { colors, cssVariables };
}

function parseSvgContent(fileName: string, sizeBytes: number, rawSvg: string): ParsedFileArtifact {
  const $ = cheerio.load(rawSvg, { xmlMode: true });
  $("script, iframe, object, embed, foreignObject").remove();
  $("*").each((_, el) => {
    if (el.type !== "tag") return;
    for (const attr of Object.keys(el.attribs ?? {})) {
      if (attr.toLowerCase().startsWith("on")) {
        $(el).removeAttr(attr);
      }
    }
    const href = $(el).attr("href") || $(el).attr("xlink:href");
    if (href && /^\s*javascript:/i.test(href)) {
      $(el).removeAttr("href").removeAttr("xlink:href");
    }
  });

  const cleanSvg = $.xml("svg") || $.xml();
  const colorCounts = new Map<string, number>();

  $("[fill], [stroke], [stop-color], [style]").each((_, el) => {
    const candidates = [
      $(el).attr("fill"),
      $(el).attr("stroke"),
      $(el).attr("stop-color"),
    ].filter((c): c is string => Boolean(c));

    const style = $(el).attr("style") ?? "";
    const styleColors = style.match(/(?:fill|stroke|stop-color)\s*:\s*([^;]+)/gi) ?? [];
    for (const sc of styleColors) {
      candidates.push(sc.split(":")[1]?.trim() ?? "");
    }

    for (const cand of candidates) {
      if (parseCssColor(cand)) {
        try {
          const hex = toColorCoordinates(cand).hex;
          colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
        } catch {
          // ignore
        }
      }
    }
  });

  const total = Array.from(colorCounts.values()).reduce((s, v) => s + v, 0) || 1;
  const colors: ExtractedColorSample[] = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([hex, count]) => {
      const coords = toColorCoordinates(hex);
      return {
        hex,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
        sources: ["svg", "logo"],
        inferredRole: coords.oklch.c >= 0.05 ? "logo-brand" : "text",
        oklch: coords.oklch,
      };
    });

  const text = $("text, title, desc").text().replace(/\s+/g, " ").trim();
  return {
    fileName,
    extension: "svg",
    kind: "svg",
    sizeBytes,
    extractedText: text,
    headings: [fileName.replace(/\.svg$/i, "")],
    colors,
    cssVariables: {},
    svgMarkup: cleanSvg,
    imageDataUrl: `data:image/svg+xml;base64,${Buffer.from(cleanSvg, "utf8").toString("base64")}`,
    limitations: [],
  };
}

function parsePdfSafe(fileName: string, buffer: Buffer): ParsedFileArtifact {
  const rawLatin = buffer.toString("latin1");
  const textParts: string[] = [];
  const colorCounts = new Map<string, number>();
  const limitations: string[] = [];

  // Extract PDF Info metadata (/Title, /Subject, /Keywords)
  const metaRegex = /\/(Title|Subject|Keywords|Author)\s*\(([^()]{1,200})\)/g;
  let mm: RegExpExecArray | null;
  while ((mm = metaRegex.exec(rawLatin)) !== null) {
    textParts.push(mm[2].replace(/\\([()\\])/g, "$1"));
  }

  // Decompress FlateDecode streams safely (bounded at 2 MB total uncompressed)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;
  let decompressedBytes = 0;
  const MAX_PDF_STREAM_BYTES = 2 * 1024 * 1024;
  const decodedChunks: string[] = [rawLatin.slice(0, 120_000)];

  while ((sm = streamRegex.exec(rawLatin)) !== null && decompressedBytes < MAX_PDF_STREAM_BYTES) {
    const slice = buffer.subarray(sm.index + 7, sm.index + sm[0].length - 9);
    if (slice.length > 512 * 1024) continue;
    try {
      const inflated = unzlibSync(slice);
      if (inflated.length + decompressedBytes <= MAX_PDF_STREAM_BYTES) {
        decompressedBytes += inflated.length;
        decodedChunks.push(Buffer.from(inflated).toString("latin1"));
      }
    } catch {
      // Stream may be ASCII or non-FlateDecode; inspect raw safely if printable
      if (slice.length < 32_768) {
        decodedChunks.push(slice.toString("latin1"));
      }
    }
  }

  const combinedStreams = decodedChunks.join("\n");

  // Extract PDF text operators: (Hello) Tj or [(Hello)] TJ
  const tjRegex = /\(([^()\\]{2,180})\)\s*Tj/g;
  let tm: RegExpExecArray | null;
  while ((tm = tjRegex.exec(combinedStreams)) !== null && textParts.length < 150) {
    const clean = tm[1].replace(/[^\x20-\x7E]/g, " ").trim();
    if (clean.length >= 2) textParts.push(clean);
  }

  // Extract PDF RGB fill/stroke operators: `r g b rg` or `r g b RG`
  const pdfRgbRegex = /\b(0(?:\.\d+)?|1(?:\.0+)?)\s+(0(?:\.\d+)?|1(?:\.0+)?)\s+(0(?:\.\d+)?|1(?:\.0+)?)\s+(?:rg|RG)\b/g;
  let rm: RegExpExecArray | null;
  while ((rm = pdfRgbRegex.exec(combinedStreams)) !== null) {
    const r = Math.round(Number(rm[1]) * 255);
    const g = Math.round(Number(rm[2]) * 255);
    const b = Math.round(Number(rm[3]) * 255);
    const hex = rgbToHex(r, g, b);
    colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
  }

  // Also check explicit HEX mentions inside PDF text
  for (const h of combinedStreams.match(/#[0-9a-fA-F]{6}\b/g) ?? []) {
    colorCounts.set(h.toUpperCase(), (colorCounts.get(h.toUpperCase()) ?? 0) + 2);
  }

  const total = Array.from(colorCounts.values()).reduce((s, v) => s + v, 0) || 1;
  const colors: ExtractedColorSample[] = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([hex, count]) => {
      const coords = toColorCoordinates(hex);
      return {
        hex,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
        sources: ["css-var"],
        inferredRole: coords.oklch.c < 0.03 ? "surface" : "accent",
        oklch: coords.oklch,
      };
    });

  const extractedText = textParts.join(" ").replace(/\s+/g, " ").trim().slice(0, 4000);
  if (extractedText.length < 20) {
    limitations.push(
      "PDF appears to use custom font-glyph encoding or rasterized scans with minimal extractable ASCII text streams."
    );
  }
  if (colors.length === 0) {
    limitations.push(
      "No explicit PDF vector RGB color operators detected; recommendations will prioritize semantic document context."
    );
  }

  return {
    fileName,
    extension: "pdf",
    kind: "pdf",
    sizeBytes: buffer.length,
    extractedText,
    headings: textParts.slice(0, 5),
    colors,
    cssVariables: {},
    limitations,
  };
}

/**
 * Safely parses any uploaded file according to format-specific deterministic adapters.
 */
export function parseUploadedFile(fileName: string, buffer: Buffer): ParsedFileArtifact {
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();
  if (buffer.length > MAX_SINGLE_FILE_BYTES) {
    return {
      fileName,
      extension: ext,
      kind: "unsupported",
      sizeBytes: buffer.length,
      extractedText: "",
      headings: [],
      colors: [],
      cssVariables: {},
      limitations: [`File "${fileName}" exceeds 10 MB upload limit and was skipped.`],
    };
  }

  if (ext === "png") {
    try {
      const png = PNG.sync.read(buffer);
      const colors = extractDominantColorsFromPng(buffer, 10);
      return {
        fileName,
        extension: ext,
        kind: "image",
        sizeBytes: buffer.length,
        extractedText: `Raster PNG image (${png.width}x${png.height})`,
        headings: [fileName.replace(/\.png$/i, "")],
        colors,
        cssVariables: {},
        imageDataUrl: `data:image/png;base64,${buffer.toString("base64")}`,
        limitations: [
          "Image inputs support simulated recolor previews and color extraction rather than source-code DOM rewriting.",
        ],
      };
    } catch {
      return {
        fileName,
        extension: ext,
        kind: "unsupported",
        sizeBytes: buffer.length,
        extractedText: "",
        headings: [],
        colors: [],
        cssVariables: {},
        limitations: [`Could not decode PNG image "${fileName}".`],
      };
    }
  }

  if (ext === "jpg" || ext === "jpeg") {
    try {
      const decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
      const colors = clusterRgbaPixels(decoded.data, decoded.width, decoded.height, 10);
      return {
        fileName,
        extension: ext,
        kind: "image",
        sizeBytes: buffer.length,
        extractedText: `Raster JPEG image (${decoded.width}x${decoded.height})`,
        headings: [fileName.replace(/\.(jpg|jpeg)$/i, "")],
        colors,
        cssVariables: {},
        imageDataUrl: `data:image/jpeg;base64,${buffer.toString("base64")}`,
        limitations: [
          "Image inputs support simulated recolor previews and color extraction rather than source-code DOM rewriting.",
        ],
      };
    } catch {
      return {
        fileName,
        extension: ext,
        kind: "unsupported",
        sizeBytes: buffer.length,
        extractedText: "",
        headings: [],
        colors: [],
        cssVariables: {},
        limitations: [`Could not decode JPEG image "${fileName}".`],
      };
    }
  }

  if (ext === "webp") {
    return {
      fileName,
      extension: ext,
      kind: "image",
      sizeBytes: buffer.length,
      extractedText: `WEBP image (${Math.round(buffer.length / 1024)} KB)`,
      headings: [fileName.replace(/\.webp$/i, "")],
      colors: [],
      cssVariables: {},
      imageDataUrl: `data:image/webp;base64,${buffer.toString("base64")}`,
      limitations: [
        "WEBP pixel decoding is limited on server-side pure JS; image preview is preserved and recommendations use combined context.",
      ],
    };
  }

  if (ext === "svg") {
    return parseSvgContent(fileName, buffer.length, buffer.toString("utf8"));
  }

  if (ext === "pdf") {
    return parsePdfSafe(fileName, buffer);
  }

  if (["html", "htm", "css", "scss", "json", "ts", "tsx", "js", "jsx"].includes(ext)) {
    const text = buffer.toString("utf8").slice(0, 250_000);
    const { colors, cssVariables } = extractColorLiteralsFromText(text, "css-var");

    const componentNames = Array.from(
      new Set(
        (text.match(/(?:export\s+(?:default\s+)?(?:function|const|class)\s+)([A-Z][A-Za-z0-9_]*)/g) ?? []).map(
          (m) => m.split(/\s+/).pop()!
        )
      )
    ).slice(0, 20);

    const headings: string[] = [];
    let htmlPreview: string | undefined;
    if (ext === "html" || ext === "htm") {
      const $ = cheerio.load(text);
      $("h1, h2, h3, title").each((_, el) => {
        const t = $(el).text().trim();
        if (t && headings.length < 10) headings.push(t);
      });
      htmlPreview = text;
    }

    return {
      fileName,
      extension: ext,
      kind: "code",
      sizeBytes: buffer.length,
      extractedText: text.slice(0, 4000),
      headings: headings.length > 0 ? headings : componentNames.slice(0, 5),
      colors,
      cssVariables,
      htmlPreview,
      limitations: [],
      codeHints: {
        componentNames,
        tailwindColors: {},
      },
    };
  }

  if (["txt", "md"].includes(ext)) {
    const text = buffer.toString("utf8").slice(0, 120_000);
    const { colors, cssVariables } = extractColorLiteralsFromText(text, "css-var");
    const headings = (text.match(/^#{1,3}\s+(.+)$/gm) ?? [])
      .map((line) => line.replace(/^#{1,3}\s+/, "").trim())
      .slice(0, 10);

    return {
      fileName,
      extension: ext,
      kind: "document",
      sizeBytes: buffer.length,
      extractedText: text.slice(0, 4000),
      headings,
      colors,
      cssVariables,
      limitations: [],
    };
  }

  return {
    fileName,
    extension: ext,
    kind: "unsupported",
    sizeBytes: buffer.length,
    extractedText: "",
    headings: [],
    colors: [],
    cssVariables: {},
    limitations: [
      `Format ".${ext || "unknown"}" does not have a registered safe parser. Supported formats: PNG, JPG, JPEG, WEBP, SVG, PDF, TXT, MD, HTML, CSS, SCSS, JSON, TS, TSX, JS, JSX, ZIP.`,
    ],
  };
}
