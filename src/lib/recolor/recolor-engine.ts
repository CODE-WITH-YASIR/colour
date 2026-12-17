import * as cheerio from "cheerio";
import { toColorCoordinates } from "@/lib/color/spaces";
import {
  hasUsableReconstructionEvidence,
  inspectHtmlRenderability,
  reconstructPartialWebsiteHtml,
  reconstructVisualScreenshotHtml,
} from "./website-reconstructor";
import type {
  CustomTokenEntry,
  ElementOverride,
  ExtractedWebsiteEvidence,
  RecolorPreviewBundle,
  SemanticTokenSet,
} from "@/types/chroma";

function resolveAbsoluteUrl(maybeRelative: string | undefined, baseUrl: string): string | undefined {
  if (!maybeRelative) return undefined;
  const trimmed = maybeRelative.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("javascript:")) {
    return trimmed.startsWith("data:image/") ? trimmed : undefined;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return undefined;
  }
}

/**
 * Sanitizes captured website HTML and instruments semantic elements with
 * `data-chroma-el` attributes so Smart Element Selection can map clicks back
 * to the Element Explorer without executing any untrusted page scripts.
 */
export function sanitizeHtmlForPreview(rawHtml: string, baseUrl: string): string {
  if (!rawHtml) return "";

  const $ = cheerio.load(rawHtml);

  // Strip active scripts, iframes, objects, embeds, CSP meta tags, and base overrides
  $("script, noscript, iframe, object, embed, base, meta[http-equiv]").remove();

  // Strip inline event handlers & javascript: URIs
  $("*").each((_, el) => {
    if (el.type !== "tag") return;
    const attribs = el.attribs ?? {};
    for (const attrName of Object.keys(attribs)) {
      if (attrName.toLowerCase().startsWith("on")) {
        $(el).removeAttr(attrName);
      }
    }
    const href = $(el).attr("href");
    if (href && /^\s*javascript:/i.test(href)) {
      $(el).attr("href", "#");
    }
  });

  // Instrument structural elements for Smart Element Selection
  $("body").attr("data-chroma-el", "el-website");
  $("header").attr("data-chroma-el", "el-header");
  $("header nav a, nav a").attr("data-chroma-el", "el-navigation");
  $("main section:first-of-type, [class*='hero']").attr("data-chroma-el", "el-hero");
  $("h1, h2, h3, h4, h5, h6").attr("data-chroma-el", "el-headings");
  $("p, li, small").attr("data-chroma-el", "el-body-copy");
  $("button, [role='button'], a[class*='btn'], a[class*='button'], a[class*='cta'], input[type='submit']").attr(
    "data-chroma-el",
    "el-buttons"
  );
  $("a:not([class*='btn']):not([class*='button']):not(nav a)").attr("data-chroma-el", "el-links");
  $("[class*='card'], article, [class*='panel']").attr("data-chroma-el", "el-cards");
  $("form, input, select, textarea").attr("data-chroma-el", "el-forms");
  $("img, figure").attr("data-chroma-el", "el-images");
  $("svg, [class*='chart']").attr("data-chroma-el", "el-charts");
  $("footer").attr("data-chroma-el", "el-footer");

  // Resolve relative stylesheet and image URLs to absolute HTTPS/HTTP URLs
  $("link[href]").each((_, el) => {
    const abs = resolveAbsoluteUrl($(el).attr("href"), baseUrl);
    if (abs) $(el).attr("href", abs);
  });
  $("img[src]").each((_, el) => {
    const abs = resolveAbsoluteUrl($(el).attr("src"), baseUrl);
    if (abs) $(el).attr("src", abs);
  });

  // Neutralize form submissions and link navigation inside the preview sandbox
  $("a").attr("target", "_self");
  $("form").attr("action", "#");

  // Ensure SSR/static markup isn't hidden by JS-gated opacity:0 or visibility:hidden preloaders
  const baselineStyle =
    '<style id="chroma-render-baseline">html, body { visibility: visible !important; opacity: 1 !important; min-height: 100vh !important; }</style>';
  if ($("head").length > 0) {
    $("head").append(baselineStyle);
  } else {
    $.root().prepend(`<head>${baselineStyle}</head>`);
  }

  return $.html();
}

/**
 * Classifies extracted site colors into source semantic buckets for recoloring.
 */
export function buildSourceColorMap(
  extraction: ExtractedWebsiteEvidence
): RecolorPreviewBundle["sourceColorMap"] {
  const backgrounds = new Set<string>([extraction.visual.backgroundHex]);
  const surfaces = new Set<string>([extraction.visual.surfaceHex]);
  const texts = new Set<string>([extraction.visual.primaryTextHex]);
  const mutedTexts = new Set<string>();
  const borders = new Set<string>();
  const primaries = new Set<string>();
  const accents = new Set<string>(extraction.visual.accentHexes);

  for (const sample of extraction.visual.extractedColors) {
    const { oklch, hex } = sample;
    if (sample.sources.includes("border")) {
      borders.add(hex);
      continue;
    }
    if (sample.sources.includes("cta") || sample.sources.includes("accent")) {
      if (primaries.size === 0) primaries.add(hex);
      else accents.add(hex);
      continue;
    }
    if (sample.inferredRole === "background") {
      backgrounds.add(hex);
    } else if (sample.inferredRole === "surface") {
      surfaces.add(hex);
    } else if (sample.inferredRole === "text") {
      if (oklch.l > 0.35 && oklch.l < 0.72) mutedTexts.add(hex);
      else texts.add(hex);
    } else if (oklch.c >= 0.06) {
      if (primaries.size < 2) primaries.add(hex);
      else accents.add(hex);
    }
  }

  return {
    backgrounds: Array.from(backgrounds).slice(0, 6),
    surfaces: Array.from(surfaces).slice(0, 6),
    texts: Array.from(texts).slice(0, 6),
    mutedTexts: Array.from(mutedTexts).slice(0, 6),
    borders: Array.from(borders).slice(0, 6),
    primaries: Array.from(primaries).slice(0, 4),
    accents: Array.from(accents).slice(0, 4),
  };
}

function buildElementOverrideRules(
  elementOverrides: Record<string, ElementOverride>
): string {
  const rules: string[] = [];

  for (const ov of Object.values(elementOverrides)) {
    const sel = ov.selector;
    if (!sel) continue;

    const baseProps: string[] = [];
    if (ov.gradient) {
      baseProps.push(`  background: ${ov.gradient} !important;`);
    } else if (ov.background) {
      baseProps.push(`  background-color: ${ov.background} !important;`);
    }
    if (ov.text) baseProps.push(`  color: ${ov.text} !important;`);
    if (ov.border) baseProps.push(`  border-color: ${ov.border} !important;`);
    if (ov.borderRadius) baseProps.push(`  border-radius: ${ov.borderRadius} !important;`);
    if (typeof ov.opacity === "number") baseProps.push(`  opacity: ${ov.opacity} !important;`);

    if (baseProps.length > 0) {
      rules.push(`${sel} {\n${baseProps.join("\n")}\n}`);
    }

    if (ov.text && (ov.elementId === "el-header" || ov.elementId === "el-cards" || ov.elementId === "el-footer" || ov.elementId === "el-hero")) {
      rules.push(`${sel} h1, ${sel} h2, ${sel} h3, ${sel} p, ${sel} span, ${sel} a { color: ${ov.text} !important; }`);
    }
    if (ov.hover) {
      rules.push(`${sel}:hover { background-color: ${ov.hover} !important; }`);
    }
    if (ov.active) {
      rules.push(`${sel}:active { background-color: ${ov.active} !important; }`);
    }
    if (ov.focus) {
      rules.push(`${sel}:focus-visible { outline: 2px solid ${ov.focus} !important; outline-offset: 2px !important; }`);
    }
    if (ov.disabled) {
      rules.push(`${sel}:disabled, ${sel}[aria-disabled="true"] { background-color: ${ov.disabled} !important; }`);
    }
    if (ov.svgFill) {
      rules.push(`${sel} svg, ${sel} path, ${sel} circle, ${sel} rect { fill: ${ov.svgFill} !important; }`);
    }
    if (ov.svgStroke) {
      rules.push(`${sel} svg, ${sel} path, ${sel} circle, ${sel} rect { stroke: ${ov.svgStroke} !important; }`);
    }
  }

  return rules.join("\n");
}

/**
 * Builds an isolated CSS stylesheet applying CHROMA semantic tokens, custom tokens,
 * and per-element overrides onto the captured website's DOM without modifying the live site.
 */
export function buildRecolorOverrideCss(
  tokens: SemanticTokenSet,
  cssVariables: Record<string, string>,
  elementOverrides: Record<string, ElementOverride> = {},
  customTokens: CustomTokenEntry[] = []
): string {
  const varOverrides: string[] = [];

  for (const [varName, value] of Object.entries(cssVariables)) {
    try {
      const coords = toColorCoordinates(value);
      const { l, c } = coords.oklch;
      let replacement = tokens.primary.hex;

      if (c < 0.035) {
        if (l > 0.9) replacement = tokens.background.hex;
        else if (l > 0.78) replacement = tokens.surface.hex;
        else if (l > 0.55) replacement = tokens.border.hex;
        else if (l > 0.36) replacement = tokens.mutedText.hex;
        else replacement = tokens.bodyText.hex;
      } else if (/accent|highlight|cta/i.test(varName)) {
        replacement = tokens.accent.hex;
      } else if (/secondary/i.test(varName)) {
        replacement = tokens.secondary.hex;
      } else {
        replacement = tokens.primary.hex;
      }

      varOverrides.push(`  ${varName}: ${replacement} !important;`);
    } catch {
      // Skip non-color custom properties safely
    }
  }

  const customVarLines = customTokens
    .map((ct) => `  --${ct.name.replace(/^--/, "")}: ${ct.hex};`)
    .join("\n");

  const elementRules = buildElementOverrideRules(elementOverrides);

  return `
/* CHROMA INTELLIGENCE — Non-Destructive Isolated Recoloring Layer */
:root {
  --chroma-primary: ${tokens.primary.hex};
  --chroma-secondary: ${tokens.secondary.hex};
  --chroma-accent: ${tokens.accent.hex};
  --chroma-bg: ${tokens.background.hex};
  --chroma-surface: ${tokens.surface.hex};
  --chroma-elevated: ${tokens.elevatedSurface.hex};
  --chroma-heading: ${tokens.headingText.hex};
  --chroma-body: ${tokens.bodyText.hex};
  --chroma-muted: ${tokens.mutedText.hex};
  --chroma-border: ${tokens.border.hex};
  --chroma-cta: ${tokens.cta.hex};
  --chroma-cta-hover: ${tokens.ctaHover.hex};
  --chroma-cta-text: ${tokens.ctaText.hex};
  --chroma-focus: ${tokens.focusRing.hex};
${varOverrides.join("\n")}
${customVarLines}
}

html, body {
  background-color: ${tokens.background.hex} !important;
  background-image: none !important;
  color: ${tokens.bodyText.hex} !important;
}

header, nav, footer {
  background-color: ${tokens.surface.hex} !important;
  background-image: none !important;
  color: ${tokens.bodyText.hex} !important;
  border-color: ${tokens.border.hex} !important;
}

header a, nav a {
  color: ${tokens.headingText.hex} !important;
}

main, section, article, aside, [class*="hero"], [class*="banner"] {
  border-color: ${tokens.border.hex} !important;
}

main, [class*="hero"], [class*="banner"], [class*="wrapper"], [class*="container"] {
  background-color: ${tokens.background.hex} !important;
  background-image: none !important;
}

[class*="card"], [class*="panel"], [class*="box"], [class*="tile"], [class*="surface"], form, table, pre, code {
  background-color: ${tokens.surface.hex} !important;
  background-image: none !important;
  border-color: ${tokens.border.hex} !important;
  color: ${tokens.bodyText.hex} !important;
}

h1, h2, h3, h4, h5, h6 {
  color: ${tokens.headingText.hex} !important;
}

p, li, span, td, th, label, blockquote {
  color: ${tokens.bodyText.hex} !important;
}

small, [class*="muted"], [class*="subtle"], [class*="caption"], [class*="meta"] {
  color: ${tokens.mutedText.hex} !important;
}

a:not([class*="btn"]):not([class*="button"]):not([role="button"]):not(nav a):not(header a) {
  color: ${tokens.primary.hex} !important;
}

button,
[role="button"],
input[type="submit"],
a[class*="btn"],
a[class*="button"],
a[class*="cta"] {
  background-color: ${tokens.cta.hex} !important;
  background-image: none !important;
  color: ${tokens.ctaText.hex} !important;
  border-color: ${tokens.cta.hex} !important;
}

button:hover,
[role="button"]:hover,
a[class*="btn"]:hover,
a[class*="button"]:hover {
  background-color: ${tokens.ctaHover.hex} !important;
}

[class*="secondary"], [class*="outline"], [class*="ghost"] {
  background-color: ${tokens.surface.hex} !important;
  color: ${tokens.headingText.hex} !important;
  border-color: ${tokens.border.hex} !important;
}

input, select, textarea {
  background-color: ${tokens.elevatedSurface.hex} !important;
  background-image: none !important;
  color: ${tokens.bodyText.hex} !important;
  border-color: ${tokens.border.hex} !important;
}

:focus-visible {
  outline: 2px solid ${tokens.focusRing.hex} !important;
  outline-offset: 2px !important;
}

[class*="badge"], [class*="tag"], [class*="pill"], [class*="chip"] {
  background-color: ${tokens.elevatedSurface.hex} !important;
  background-image: none !important;
  color: ${tokens.accent.hex} !important;
  border-color: ${tokens.border.hex} !important;
}

/* Per-element studio overrides (highest specificity layer) */
${elementRules}
`;
}

/**
 * Generates the RecolorPreviewBundle including renderability verification,
 * evidence-based partial reconstruction, and honest fidelity reporting.
 */
export function buildRecolorPreviewBundle(
  rawHtml: string,
  baseUrl: string,
  extraction: ExtractedWebsiteEvidence
): RecolorPreviewBundle {
  const sourceColorMap = buildSourceColorMap(extraction);
  const cssVarCount = Object.keys(extraction.visual.cssVariables).length;
  const totalColors = extraction.visual.extractedColors.length;
  const mappedTokenCount =
    cssVarCount +
    sourceColorMap.backgrounds.length +
    sourceColorMap.texts.length +
    sourceColorMap.primaries.length;

  const isHardBlocked = extraction.status === "blocked" || extraction.status === "auth_required";
  const usableEvidence = hasUsableReconstructionEvidence(extraction);
  const hasScreenshotVisual = Boolean(
    extraction.visual.desktopScreenshotDataUrl || extraction.visual.screenshotColors.length > 0
  );

  if (!rawHtml && !usableEvidence && !hasScreenshotVisual) {
    return {
      available: false,
      reconstructed: false,
      usableElementCount: 0,
      fidelity: "unavailable",
      fidelityReason: isHardBlocked
        ? extraction.statusMessage
        : "Target site returned no renderable HTML or extractable structure.",
      sanitizedHtml: "",
      mappedTokenCount: 0,
      totalExtractedColors: totalColors,
      sourceColorMap,
    };
  }

  const sanitizedHtml = rawHtml && !isHardBlocked ? sanitizeHtmlForPreview(rawHtml, baseUrl) : "";
  const renderability = inspectHtmlRenderability(sanitizedHtml);

  if (renderability.renderable) {
    let fidelity: RecolorPreviewBundle["fidelity"] = "approximate";
    let fidelityReason =
      "Static HTML + CSS structural mapping: overrides semantic backgrounds, surfaces, typography, borders, and CTAs cleanly.";

    if (extraction.captureMethod === "demo-fixture") {
      fidelity = "exact";
      fidelityReason = "Exact semantic token mapping across structured HTML architecture.";
    } else if (extraction.captureMethod === "playwright-browser" && cssVarCount >= 8) {
      fidelity = "high";
      fidelityReason = `High-fidelity hydrated capture: ${cssVarCount} CSS custom properties mapped alongside semantic element rules.`;
    } else if (extraction.captureMethod === "playwright-browser") {
      fidelity = "high";
      fidelityReason = `Live browser DOM capture (${renderability.structuralBlockCount} structural nodes) with semantic CSS overrides.`;
    }

    return {
      available: true,
      reconstructed: false,
      usableElementCount: renderability.structuralBlockCount,
      fidelity,
      fidelityReason,
      sanitizedHtml,
      mappedTokenCount,
      totalExtractedColors: totalColors,
      sourceColorMap,
    };
  }

  // Raw HTML was blank / CSR shell / blocked — fall back ONLY to authentic evidence-based reconstruction
  if (usableEvidence && !isHardBlocked) {
    const recon = reconstructPartialWebsiteHtml(extraction);
    return {
      available: true,
      reconstructed: true,
      usableElementCount: recon.reconstructedElementCount,
      fidelity: "approximate",
      fidelityReason: `Partial evidence reconstruction: ${renderability.reason} Rebuilt ${recon.reconstructedElementCount} verified components from extracted DOM metadata and stylesheets.`,
      sanitizedHtml: recon.html,
      mappedTokenCount,
      totalExtractedColors: totalColors,
      sourceColorMap,
    };
  }

  const visualRecon = reconstructVisualScreenshotHtml(extraction);
  if (visualRecon && !isHardBlocked) {
    return {
      available: true,
      reconstructed: true,
      usableElementCount: visualRecon.elementCount,
      fidelity: "approximate",
      fidelityReason:
        "Visual screenshot-based reconstruction: DOM/CSS extraction was unavailable, so pixel color extraction and live token editing use the captured screenshot frame.",
      sanitizedHtml: visualRecon.html,
      mappedTokenCount,
      totalExtractedColors: totalColors,
      sourceColorMap,
    };
  }

  return {
    available: false,
    reconstructed: false,
    usableElementCount: 0,
    fidelity: "unavailable",
    fidelityReason: isHardBlocked
      ? extraction.statusMessage
      : `${renderability.reason} Insufficient extracted evidence to reconstruct a faithful preview.`,
    sanitizedHtml: "",
    mappedTokenCount: 0,
    totalExtractedColors: totalColors,
    sourceColorMap,
  };
}
