import * as cheerio from "cheerio";
import { buildDiscoveredElementTree } from "./element-tree";
import { DEMO_FIXTURES } from "./fixtures";
import { extractDominantColorsFromPng } from "./screenshot-colors";
import { extractAnimationsFromMarkup } from "@/lib/capture/animation-extractor";
import {
  attemptMultiProviderBrowserCapture,
  type BrowserCapturePayload,
} from "@/lib/capture/browser-providers";
import {
  CAPTURE_CONTRACT_VERSION,
  createDefaultStageMap,
  normalizeCaptureResult,
  type CaptureResultContract,
} from "@/lib/capture/capture-contract";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { parseCssColor, toColorCoordinates } from "@/lib/color/spaces";
import {
  safeExternalFetch,
  validatePublicUrlWithDns,
} from "@/lib/security/ssrf-guard";
import type {
  CaptureStrategy,
  ExtractedColorSample,
  ExtractedWebsiteEvidence,
} from "@/types/chroma";

const MAX_RESPONSE_BYTES = 4 * 1024 * 1024; // 4 MB streaming HTML ceiling
const MAX_CSS_BYTES = 512 * 1024; // 512 KB per linked stylesheet

/**
 * Sanitizes extracted page copy to mitigate indirect prompt injection before
 * passing text to any classification or reasoning layer.
 */
export function sanitizeExtractedText(raw: string, maxChars = 2400): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

export function detectProtectionScreen(
  title: string,
  bodyText: string,
  httpStatus: number,
  hostname = ""
): {
  status: ExtractedWebsiteEvidence["status"];
  message: string;
} | null {
  const combined = `${title} ${bodyText.slice(0, 600)}`.toLowerCase();
  const isRestrictedCommerce = /(?:amazon\.|flipkart\.)/i.test(hostname);

  if (
    httpStatus === 403 ||
    httpStatus === 429 ||
    httpStatus === 503 && isRestrictedCommerce ||
    /attention required! \| cloudflare|just a moment\.\.\.|verify you are human|captcha|access denied|bot protection|robot check/i.test(
      combined
    )
  ) {
    const commerceHint = isRestrictedCommerce
      ? " Marketplace storefronts enforce anti-automation terms (and official product feeds like Amazon Creators API do not render visual storefront HTML). Upload a screenshot, HTML/CSS file, or ZIP export to redesign this storefront safely without bypassing restrictions."
      : "";
    return {
      status: "blocked",
      message: `Target site returned protection or rate-limit challenge (HTTP ${httpStatus}). Partial metadata only — no unverified claims generated.${commerceHint}`,
    };
  }
  if (
    httpStatus === 401 ||
    /sign in to continue|log in to your account/i.test(title.toLowerCase())
  ) {
    return {
      status: "auth_required",
      message: `Target URL requires authentication (HTTP ${httpStatus}).`,
    };
  }
  return null;
}

export function buildEmptyEvidence(
  url: string,
  hostname: string,
  status: ExtractedWebsiteEvidence["status"],
  statusMessage: string,
  captureMethod: ExtractedWebsiteEvidence["captureMethod"]
): ExtractedWebsiteEvidence {
  return {
    url,
    finalUrl: url,
    hostname,
    analyzedAt: new Date().toISOString(),
    status,
    statusMessage,
    captureMethod,
    structure: {
      domNodes: 0,
      sectionsCount: 0,
      hasHeader: false,
      hasNav: false,
      hasHero: false,
      hasFooter: false,
      navLinksCount: 0,
      buttonCount: 0,
      formCount: 0,
      cardCount: 0,
      imageCount: 0,
      svgCount: 0,
      responsiveViewportChecked: false,
      mobileOverflowDetected: false,
    },
    content: {
      title: "",
      metaDescription: "",
      ogSiteName: "",
      headings: [],
      ctaLabels: [],
      navLinks: [],
      cardSnippets: [],
      imageUrls: [],
      footerText: "",
      textExcerpt: "",
      language: "en",
    },
    visual: {
      dominantTheme: "light",
      backgroundHex: "#FFFFFF",
      surfaceHex: "#F8FAFC",
      primaryTextHex: "#0F172A",
      accentHexes: [],
      extractedColors: [],
      screenshotColors: [],
      gradients: [],
      borders: [],
      shadowsCount: 0,
      fonts: [],
      cssVariables: {},
      stylesheetsCount: 0,
    },
  };
}

function clusterColorCounts(
  entries: Array<{ color: string; weight: number; source: ExtractedColorSample["sources"][number] }>
): ExtractedColorSample[] {
  const aggregated = new Map<
    string,
    { weight: number; sources: Set<ExtractedColorSample["sources"][number]> }
  >();

  for (const entry of entries) {
    const parsed = parseCssColor(entry.color);
    if (!parsed) continue;
    try {
      const coords = toColorCoordinates(entry.color);
      const existing = aggregated.get(coords.hex);
      if (existing) {
        existing.weight += entry.weight;
        existing.sources.add(entry.source);
      } else {
        aggregated.set(coords.hex, {
          weight: entry.weight,
          sources: new Set([entry.source]),
        });
      }
    } catch {
      // Ignore unparseable values
    }
  }

  const sorted = Array.from(aggregated.entries()).sort((a, b) => b[1].weight - a[1].weight);
  const merged: Array<{
    hex: string;
    weight: number;
    sources: Set<ExtractedColorSample["sources"][number]>;
  }> = [];

  for (const [hex, info] of sorted) {
    const near = merged.find((m) => getDeltaE2000(m.hex, hex) < 4.5);
    if (near) {
      near.weight += info.weight;
      info.sources.forEach((s) => near.sources.add(s));
    } else {
      merged.push({ hex, weight: info.weight, sources: new Set(info.sources) });
    }
  }

  const totalWeight = merged.reduce((sum, m) => sum + m.weight, 0) || 1;

  return merged.slice(0, 14).map((m) => {
    const coords = toColorCoordinates(m.hex);
    let inferredRole: ExtractedColorSample["inferredRole"] = "surface";
    if (m.sources.has("cta")) inferredRole = "primary";
    else if (m.sources.has("accent")) inferredRole = "accent";
    else if (m.sources.has("border")) inferredRole = "border";
    else if (m.sources.has("text") && coords.oklch.c < 0.05) inferredRole = "text";
    else if (m.sources.has("background") && coords.oklch.c < 0.04) {
      inferredRole = coords.oklch.l > 0.85 || coords.oklch.l < 0.18 ? "background" : "surface";
    } else if (coords.oklch.c >= 0.07) {
      inferredRole = "accent";
    }

    return {
      hex: coords.hex,
      count: Math.round(m.weight),
      percentage: Math.round((m.weight / totalWeight) * 1000) / 10,
      sources: Array.from(m.sources),
      inferredRole,
      oklch: coords.oklch,
    };
  });
}

function buildEvidenceFromBrowserPayload(
  normalizedUrl: string,
  payload: BrowserCapturePayload
): ExtractedWebsiteEvidence {
  const protection = detectProtectionScreen(payload.title, payload.bodyText, payload.httpStatus);
  const desktopBuf = payload.desktopPngBase64
    ? Buffer.from(payload.desktopPngBase64, "base64")
    : null;
  const screenshotColors = desktopBuf ? extractDominantColorsFromPng(desktopBuf, 8) : [];
  const desktopScreenshotDataUrl = payload.desktopPngBase64
    ? `data:image/png;base64,${payload.desktopPngBase64}`
    : undefined;
  const mobileScreenshotDataUrl = payload.mobilePngBase64
    ? `data:image/png;base64,${payload.mobilePngBase64}`
    : undefined;

  const extractedColors = clusterColorCounts(payload.colorEntries);

  const bgHex =
    extractedColors.find((c) => c.inferredRole === "background")?.hex ??
    (parseCssColor(payload.rootBg) ? toColorCoordinates(payload.rootBg).hex : "#FFFFFF");
  const surfaceHex =
    extractedColors.find((c) => c.inferredRole === "surface" && c.hex !== bgHex)?.hex ?? bgHex;
  const primaryTextHex = parseCssColor(payload.rootText)
    ? toColorCoordinates(payload.rootText).hex
    : "#0F172A";
  const accentHexes = extractedColors
    .filter((c) => c.inferredRole === "primary" || c.inferredRole === "accent" || c.oklch.c >= 0.08)
    .map((c) => c.hex)
    .slice(0, 5);

  const bgLightness = toColorCoordinates(bgHex).oklch.l;
  const dominantTheme: "light" | "dark" | "mixed" =
    bgLightness < 0.32 ? "dark" : bgLightness > 0.72 ? "light" : "mixed";

  const normalizedSvgColors: Array<{ hex: string; kind: "fill" | "stroke"; count: number }> = [];
  for (const s of payload.svgColors) {
    try {
      if (parseCssColor(s.hex)) {
        normalizedSvgColors.push({
          hex: toColorCoordinates(s.hex).hex,
          kind: s.kind,
          count: s.count,
        });
      }
    } catch {
      // ignore unparseable svg colors
    }
  }

  const uiDesignColors = extractedColors.filter(
    (c) => c.inferredRole !== "image-tone" && c.inferredRole !== "logo-brand"
  );
  const uiHexSet = new Set(uiDesignColors.map((c) => c.hex));
  const imageDominantColors = screenshotColors.filter((sc) => !uiHexSet.has(sc.hex));
  const logoColors = extractedColors.filter((c) => c.sources.includes("logo"));

  const repeatedPatterns: string[] = [];
  if (payload.hasHeader && payload.hasNav) repeatedPatterns.push("Global Header + Navigation Bar");
  if (payload.cardCount >= 2) repeatedPatterns.push(`Repeated Card Pattern (${payload.cardCount} instances)`);
  if (payload.buttonCount >= 2) repeatedPatterns.push(`CTA Button System (${payload.buttonCount} actions)`);
  if (payload.formCount >= 1) repeatedPatterns.push(`Interactive Form Controls (${payload.formCount} forms)`);
  if (payload.svgCount >= 3) repeatedPatterns.push(`Vector Iconography / SVG Graphics (${payload.svgCount})`);

  const extraction: ExtractedWebsiteEvidence = {
    url: normalizedUrl,
    finalUrl: payload.finalUrl,
    hostname: new URL(payload.finalUrl).hostname,
    analyzedAt: new Date().toISOString(),
    status: protection ? protection.status : "success",
    statusMessage: protection
      ? protection.message
      : `Full browser capture completed (${payload.providerLabel}, HTTP ${payload.httpStatus}).`,
    captureMethod: "playwright-browser",
    structure: {
      domNodes: payload.domNodes,
      sectionsCount: payload.sectionsCount,
      hasHeader: payload.hasHeader,
      hasNav: payload.hasNav,
      hasHero: payload.hasHero,
      hasFooter: payload.hasFooter,
      navLinksCount: payload.navLinksCount,
      buttonCount: payload.buttonCount,
      formCount: payload.formCount,
      cardCount: payload.cardCount,
      imageCount: payload.imageCount,
      svgCount: payload.svgCount,
      responsiveViewportChecked: true,
      mobileOverflowDetected: payload.mobileOverflowDetected,
      ecommerce: payload.ecommerce,
    },
    content: {
      title: sanitizeExtractedText(payload.title, 200),
      metaDescription: sanitizeExtractedText(payload.metaDesc, 400),
      ogSiteName: sanitizeExtractedText(payload.ogSiteName, 120),
      headings: payload.headings.map((h) => sanitizeExtractedText(h, 160)),
      ctaLabels: payload.ctas.map((c) => sanitizeExtractedText(c, 50)),
      navLinks: payload.navLinks.map((l) => ({
        label: sanitizeExtractedText(l.label, 40),
        href: l.href,
      })),
      cardSnippets: payload.cardSnippets.map((c) => ({
        title: sanitizeExtractedText(c.title, 100),
        body: sanitizeExtractedText(c.body, 180),
      })),
      imageUrls: payload.imageUrls,
      footerText: sanitizeExtractedText(payload.footerText, 180),
      textExcerpt: sanitizeExtractedText(payload.bodyText, 2400),
      language: payload.language,
    },
    visual: {
      dominantTheme,
      backgroundHex: bgHex,
      surfaceHex,
      primaryTextHex,
      accentHexes,
      extractedColors,
      screenshotColors,
      uiDesignColors,
      imageDominantColors,
      logoColors,
      gradients: payload.gradients,
      borders: payload.borders,
      shadowsCount: payload.shadowsCount,
      fonts: payload.fonts,
      cssVariables: payload.cssVariables,
      stylesheetsCount: payload.stylesheetsCount,
      logoUrl: payload.logoUrl,
      desktopScreenshotDataUrl,
      mobileScreenshotDataUrl,
    },
    technical: {
      svgColors: normalizedSvgColors.slice(0, 12),
      repeatedPatterns,
      breakpoints: payload.breakpoints,
      animations: payload.animations,
    },
  };

  extraction.elementTree = buildDiscoveredElementTree(payload.rawHtml, extraction);
  return extraction;
}

function parseCssTokensAndColors(cssText: string): {
  cssVariables: Record<string, string>;
  colorEntries: Array<{ color: string; weight: number; source: ExtractedColorSample["sources"][number] }>;
  fonts: Array<{ family: string; usage: "heading" | "body" | "mono"; sampleSizePx: number }>;
  breakpoints: string[];
} {
  const cssVariables: Record<string, string> = {};
  const colorEntries: Array<{
    color: string;
    weight: number;
    source: ExtractedColorSample["sources"][number];
  }> = [];
  const fonts: Array<{ family: string; usage: "heading" | "body" | "mono"; sampleSizePx: number }> = [];
  const breakpoints = new Set<string>();

  const varRegex = /(--[a-zA-Z0-9-_]+)\s*:\s*([^;}\n]+)/g;
  let vm: RegExpExecArray | null;
  while ((vm = varRegex.exec(cssText)) !== null) {
    const varName = vm[1].trim();
    const val = vm[2].trim();
    if (parseCssColor(val) && Object.keys(cssVariables).length < 40) {
      cssVariables[varName] = val;
      colorEntries.push({
        color: val,
        weight: 6,
        source: /accent|brand|primary|cta/i.test(varName) ? "cta" : "css-var",
      });
    }
  }

  const hexMatches = cssText.match(/#[0-9a-fA-F]{6}\b|rgba?\([^)]+\)/g) ?? [];
  for (const raw of hexMatches.slice(0, 90)) {
    colorEntries.push({ color: raw, weight: 3, source: "background" });
  }

  const mediaMatches = cssText.match(/@media\s*\(([^)]+)\)/g) ?? [];
  for (const m of mediaMatches.slice(0, 6)) {
    breakpoints.add(m.replace(/^@media\s*/, "").trim());
  }

  const fontMatch = cssText.match(/font-family\s*:\s*([^;}\n]+)/i);
  if (fontMatch?.[1]) {
    const family = fontMatch[1].split(",")[0].replace(/['"]/g, "").trim();
    if (family && !/inherit|sans-serif|serif|monospace/i.test(family)) {
      fonts.push({ family, usage: "body", sampleSizePx: 16 });
    }
  }

  return { cssVariables, colorEntries, fonts, breakpoints: Array.from(breakpoints) };
}

/**
 * Strategy C: Hardened Static HTTP extraction using per-hop manual redirect SSRF
 * checks, streaming byte caps, and linked stylesheet CSS token extraction.
 */
async function analyzeWithHttpFallback(
  normalizedUrl: string,
  signal?: AbortSignal,
  providerNotes: string[] = []
): Promise<{ extraction: ExtractedWebsiteEvidence; rawHtml: string }> {
  const res = await safeExternalFetch(normalizedUrl, {
    maxBytes: MAX_RESPONSE_BYTES,
    maxRedirects: 5,
    timeoutMs: 12_000,
    signal,
  });

  const rawHtml = res.text;
  const $ = cheerio.load(rawHtml);
  const title = sanitizeExtractedText($("title").text(), 200);
  const metaDescription = sanitizeExtractedText(
    $('meta[name="description"]').attr("content") ?? "",
    400
  );
  const ogSiteName = sanitizeExtractedText(
    $('meta[property="og:site_name"]').attr("content") ?? "",
    120
  );
  const bodyText = sanitizeExtractedText($("body").text(), 2400);
  const parsedHostname = new URL(res.finalUrl).hostname;
  const protection = detectProtectionScreen(title, bodyText, res.status, parsedHostname);

  // Gather inline <style> + style="" attributes + linked CSS stylesheets safely
  const inlineCssParts: string[] = [$("style").text()];
  $("[style]").each((_, el) => {
    const st = $(el).attr("style");
    if (st) inlineCssParts.push(st);
  });

  const stylesheetHrefs = $('link[rel="stylesheet"][href]')
    .map((_, el) => $(el).attr("href"))
    .get()
    .filter((h): h is string => Boolean(h))
    .slice(0, 3);

  const cssResources: Array<{ url: string; bytes: number; variableCount: number }> = [];
  for (const href of stylesheetHrefs) {
    try {
      const resolvedSheet = new URL(href, res.finalUrl).toString();
      const sheetRes = await safeExternalFetch(resolvedSheet, {
        maxBytes: MAX_CSS_BYTES,
        maxRedirects: 3,
        timeoutMs: 4500,
        accept: "text/css,*/*;q=0.1",
        signal,
      });
      if (sheetRes.ok && sheetRes.text) {
        inlineCssParts.push(sheetRes.text);
        const sheetVars = (sheetRes.text.match(/--[a-zA-Z0-9-_]+\s*:/g) ?? []).length;
        cssResources.push({
          url: resolvedSheet,
          bytes: sheetRes.bytesRead,
          variableCount: sheetVars,
        });
      }
    } catch {
      // Ignore unreachable or SSRF-blocked external stylesheet without failing capture
    }
  }

  const combinedCss = inlineCssParts.join("\n");
  const parsedCss = parseCssTokensAndColors(combinedCss);
  const animations = extractAnimationsFromMarkup(rawHtml, combinedCss);
  const extractedColors = clusterColorCounts(parsedCss.colorEntries);

  const headings = $("h1, h2, h3")
    .slice(0, 12)
    .map((_, el) => sanitizeExtractedText($(el).text(), 150))
    .get()
    .filter(Boolean);

  const ctas = $("button, [role='button'], a[class*='btn'], a[class*='cta'], input[type='submit']")
    .slice(0, 10)
    .map((_, el) => sanitizeExtractedText($(el).text() || $(el).attr("value") || "", 50))
    .get()
    .filter(Boolean);

  const navLinks = $("header nav a, nav a")
    .slice(0, 8)
    .map((_, el) => ({
      label: sanitizeExtractedText($(el).text(), 40),
      href: $(el).attr("href") ?? "#",
    }))
    .get()
    .filter((l) => l.label.length > 0);

  const cardSnippets = $("[class*='card'], article, [class*='panel']")
    .slice(0, 6)
    .map((_, el) => ({
      title: sanitizeExtractedText($(el).find("h2, h3, h4").first().text(), 100),
      body: sanitizeExtractedText($(el).find("p").first().text(), 180),
    }))
    .get()
    .filter((c) => c.title.length > 0 || c.body.length > 5);

  const imageUrls = $("img")
    .slice(0, 6)
    .map((_, el) => $(el).attr("src") ?? $(el).attr("data-src") ?? "")
    .get()
    .filter(Boolean);

  const footerText = sanitizeExtractedText($("footer").first().text(), 180);

  const bgHex =
    extractedColors.find((c) => c.inferredRole === "background")?.hex ?? "#FFFFFF";
  const surfaceHex =
    extractedColors.find((c) => c.inferredRole === "surface" && c.hex !== bgHex)?.hex ??
    "#F8FAFC";
  const primaryTextHex =
    extractedColors.find((c) => c.inferredRole === "text")?.hex ?? "#0F172A";
  const accentHexes = extractedColors
    .filter((c) => c.oklch.c >= 0.07)
    .map((c) => c.hex)
    .slice(0, 4);

  const bgLightness = toColorCoordinates(bgHex).oklch.l;
  const dominantTheme: "light" | "dark" | "mixed" =
    bgLightness < 0.32 ? "dark" : bgLightness > 0.72 ? "light" : "mixed";

  const providerNoteSuffix =
    providerNotes.length > 0
      ? ` Browser service unavailable (${providerNotes[0]}).`
      : " Browser rendering unavailable in this runtime.";

  const extraction: ExtractedWebsiteEvidence = {
    ...buildEmptyEvidence(
      normalizedUrl,
      new URL(res.finalUrl).hostname,
      protection ? protection.status : "partial",
      protection
        ? protection.message
        : `Analyzed via static HTTP + stylesheet extraction (client-side JavaScript not executed).${providerNoteSuffix}`,
      "http-fallback"
    ),
    finalUrl: res.finalUrl,
    structure: {
      domNodes: $("*").length,
      sectionsCount: $("section").length,
      hasHeader: $("header").length > 0,
      hasNav: $("nav").length > 0,
      hasHero: $("h1, [class*='hero']").length > 0,
      hasFooter: $("footer").length > 0,
      navLinksCount: navLinks.length,
      buttonCount: $("button, [role='button'], input[type='submit'], a[class*='btn']").length,
      formCount: $("form").length,
      cardCount: $("[class*='card'], article, [class*='panel']").length,
      imageCount: $("img").length,
      svgCount: $("svg").length,
      ecommerce: {
        hasAnnouncementBar: $('[class*="announcement"], [class*="promo-bar"], [id*="announcement"]').length > 0,
        searchBarCount: $('input[type="search"], [role="search"], input[placeholder*="search" i]').length,
        productCardCount: $('[class*="product-card"], [class*="product_card"], [data-asin], [data-component-type*="product"], [class*="product-item"]').length,
        priceCount: $('[class*="price"], [data-testid*="price"]').length,
        ratingCount: $('[class*="rating"], [class*="stars"], [aria-label*="out of 5" i]').length,
        discountBadgeCount: $('[class*="discount"], [class*="sale-badge"], [class*="offer-badge"]').length,
        addToCartCount: $('button, a[class*="btn"], input[type="submit"]')
          .filter((_, el) => /add to cart|add to bag|buy now/i.test($(el).text() || $(el).attr("value") || ""))
          .length,
      },
      responsiveViewportChecked: false,
      mobileOverflowDetected: false,
    },
    content: {
      title,
      metaDescription,
      ogSiteName,
      headings,
      ctaLabels: ctas,
      navLinks,
      cardSnippets,
      imageUrls,
      footerText,
      textExcerpt: bodyText,
      language: $("html").attr("lang") ?? "en",
    },
    visual: {
      dominantTheme,
      backgroundHex: bgHex,
      surfaceHex,
      primaryTextHex,
      accentHexes,
      extractedColors,
      screenshotColors: [],
      uiDesignColors: extractedColors,
      imageDominantColors: [],
      logoColors: [],
      gradients: [],
      borders: [],
      shadowsCount: 0,
      fonts: parsedCss.fonts,
      cssVariables: parsedCss.cssVariables,
      stylesheetsCount: stylesheetHrefs.length + ($("style").length > 0 ? 1 : 0),
    },
    technical: {
      svgColors: [],
      repeatedPatterns: [],
      breakpoints: parsedCss.breakpoints,
      animations,
    },
  };
  extraction.elementTree = buildDiscoveredElementTree(rawHtml, extraction);
  void cssResources;

  return { extraction, rawHtml };
}

export interface WebsiteCaptureOutcome {
  extraction: ExtractedWebsiteEvidence;
  rawHtml: string;
  strategyUsed: CaptureStrategy;
  providerLabel: string;
  renderDurationMs: number;
  extractionDurationMs: number;
  limitations: string[];
  failureCategory?: "blocked" | "auth_required" | "timeout" | "dns" | "network" | "empty" | "ssrf" | "provider_unavailable";
  captureResult: CaptureResultContract;
}

/**
 * Primary Website Acquisition & Capture Orchestrator:
 * Demo specimens -> Strategy A (Primary Browser) -> Strategy B (Secondary Browser) ->
 * Strategy C (Streaming SSRF-Hardened HTTP + CSS Extraction) -> Honest Failure Reporting.
 */
export async function extractWebsiteEvidenceDetailed(
  rawUrl: string,
  options: { signal?: AbortSignal } = {}
): Promise<WebsiteCaptureOutcome> {
  const startMs = Date.now();
  const demo = DEMO_FIXTURES.find((f) => f.url === rawUrl.trim() || f.id === rawUrl.trim());
  if (demo) {
    const demoExtraction: ExtractedWebsiteEvidence = {
      ...demo.extraction,
      analyzedAt: new Date().toISOString(),
      visual: {
        ...demo.extraction.visual,
        uiDesignColors: demo.extraction.visual.extractedColors,
        imageDominantColors: [],
        logoColors: [],
      },
      technical: {
        svgColors: [],
        repeatedPatterns: [
          "Global Header + Navigation Bar",
          `Repeated Card Pattern (${demo.extraction.structure.cardCount} instances)`,
          `CTA Button System (${demo.extraction.structure.buttonCount} actions)`,
        ],
        breakpoints: ["(min-width: 768px)", "(min-width: 1024px)"],
      },
    };
    demoExtraction.elementTree = buildDiscoveredElementTree(demo.rawHtml, demoExtraction);
    const stages = createDefaultStageMap("ok");
    const captureResult = normalizeCaptureResult(
      {
        version: CAPTURE_CONTRACT_VERSION,
        kind: "full_browser",
        lifecycleState: "FULL_BROWSER_CAPTURE",
        strategy: "local-playwright",
        originalUrl: demo.url,
        finalUrl: demo.url,
        httpStatus: 200,
        title: demoExtraction.content.title,
        renderedHtml: demo.rawHtml,
        domTree: demoExtraction.elementTree,
        computedStyles: demoExtraction.visual.cssVariables,
        screenshots: { desktopDataUrl: null, mobileDataUrl: null },
        assets: { imageUrls: [], logoUrl: null, svgCount: demoExtraction.structure.svgCount },
        animations: extractAnimationsFromMarkup(demo.rawHtml),
        responsive: { desktopChecked: true, mobileChecked: true, mobileOverflowDetected: false, breakpoints: [] },
        elementMapping: { mappedCount: demoExtraction.elementTree.length, totalDomNodes: demoExtraction.structure.domNodes, coveragePct: 100 },
        fidelity: { level: "exact", reason: "Reference specimen capture", usableElementCount: demoExtraction.elementTree.length },
        warnings: [],
        errors: [],
        recoveryRecommendations: [],
        stages,
      },
      { originalUrl: demo.url }
    );
    demoExtraction.captureResult = captureResult;
    return {
      extraction: demoExtraction,
      rawHtml: demo.rawHtml,
      strategyUsed: "local-playwright",
      providerLabel: "Reference Specimen",
      renderDurationMs: Date.now() - startMs,
      extractionDurationMs: Date.now() - startMs,
      limitations: [],
      captureResult,
    };
  }

  const ssrf = await validatePublicUrlWithDns(rawUrl);
  if (!ssrf.allowed || !ssrf.normalizedUrl || !ssrf.hostname) {
    const emptyExtraction = buildEmptyEvidence(
      rawUrl,
      ssrf.hostname ?? "invalid-host",
      "blocked",
      ssrf.reason ?? "URL rejected by security policy.",
      "playwright-browser"
    );
    const stages = createDefaultStageMap("skipped");
    stages.dns_connectivity = { status: "failed", durationMs: Date.now() - startMs, note: ssrf.reason };
    const captureResult = normalizeCaptureResult(
      {
        version: CAPTURE_CONTRACT_VERSION,
        kind: "failed",
        lifecycleState: "FAILED",
        strategy: "none",
        originalUrl: rawUrl,
        finalUrl: rawUrl,
        fidelity: { level: "unavailable", reason: ssrf.reason ?? "URL rejected by SSRF policy", usableElementCount: 0 },
        errors: [{ stage: "dns_connectivity", code: "SSRF_BLOCKED", message: ssrf.reason ?? "Blocked", retryable: false }],
        recoveryRecommendations: ["Supply a public HTTPS website URL or upload project files directly."],
        stages,
      },
      { originalUrl: rawUrl, fallbackReason: ssrf.reason }
    );
    emptyExtraction.captureResult = captureResult;
    return {
      extraction: emptyExtraction,
      rawHtml: "",
      strategyUsed: "none",
      providerLabel: "SSRF Policy Gate",
      renderDurationMs: 0,
      extractionDurationMs: Date.now() - startMs,
      limitations: [ssrf.reason ?? "URL rejected by SSRF policy"],
      failureCategory: /dns/i.test(ssrf.reason ?? "") ? "dns" : "ssrf",
      captureResult,
    };
  }

  // Strategy A/B/C: Remote & Local Multi-Provider Browser Capture
  const browserAttempt = await attemptMultiProviderBrowserCapture(
    ssrf.normalizedUrl,
    options.signal
  );

  if (browserAttempt.payload) {
    const p = browserAttempt.payload;
    const renderDurationMs = Date.now() - startMs;
    const extraction = buildEvidenceFromBrowserPayload(ssrf.normalizedUrl, p);
    const failureCategory =
      extraction.status === "blocked"
        ? "blocked"
        : extraction.status === "auth_required"
          ? "auth_required"
          : undefined;
    const stages = createDefaultStageMap("ok");
    if (!p.desktopPngBase64) stages.screenshot = { status: "failed", durationMs: 0, note: p.stageNotes.screenshot ?? "Desktop screenshot unavailable" };
    if (!p.mobileChecked) stages.responsive_capture = { status: p.mobileChecked ? "ok" : "partial", durationMs: 0, note: p.stageNotes.responsive_capture };

    const captureResult = normalizeCaptureResult(
      {
        version: CAPTURE_CONTRACT_VERSION,
        kind: extraction.status === "success" ? "full_browser" : "partial_reconstruction",
        lifecycleState: extraction.status === "success" ? "FULL_BROWSER_CAPTURE" : "PARTIAL_RECONSTRUCTION",
        strategy: p.strategyUsed,
        originalUrl: rawUrl,
        finalUrl: p.finalUrl,
        httpStatus: p.httpStatus,
        title: extraction.content.title || null,
        renderedHtml: p.rawHtml,
        domTree: extraction.elementTree ?? [],
        computedStyles: extraction.visual.cssVariables,
        screenshots: {
          desktopDataUrl: extraction.visual.desktopScreenshotDataUrl ?? null,
          mobileDataUrl: extraction.visual.mobileScreenshotDataUrl ?? null,
        },
        assets: {
          imageUrls: extraction.content.imageUrls ?? [],
          logoUrl: extraction.visual.logoUrl ?? null,
          svgCount: extraction.structure.svgCount,
        },
        animations: p.animations,
        responsive: {
          desktopChecked: true,
          mobileChecked: p.mobileChecked,
          mobileOverflowDetected: p.mobileOverflowDetected,
          breakpoints: extraction.technical?.breakpoints ?? [],
        },
        elementMapping: {
          mappedCount: (extraction.elementTree ?? []).length,
          totalDomNodes: extraction.structure.domNodes,
          coveragePct: (extraction.elementTree ?? []).length > 0 ? Math.min(100, Math.round(((extraction.elementTree ?? []).length / 12) * 100)) : 0,
        },
        fidelity: {
          level: "high",
          reason: extraction.statusMessage,
          usableElementCount: extraction.structure.domNodes,
        },
        warnings: [...browserAttempt.errors, ...p.warnings],
        errors: [],
        recoveryRecommendations: [],
        stages,
      },
      { originalUrl: ssrf.normalizedUrl }
    );
    extraction.captureResult = captureResult;

    return {
      extraction,
      rawHtml: p.rawHtml,
      strategyUsed: p.strategyUsed,
      providerLabel: p.providerLabel,
      renderDurationMs,
      extractionDurationMs: Date.now() - startMs,
      limitations: [...browserAttempt.errors, ...p.warnings],
      failureCategory,
      captureResult,
    };
  }

  // Strategy D: Streaming Static HTTP + CSS Extraction
  try {
    const httpRes = await analyzeWithHttpFallback(
      ssrf.normalizedUrl,
      options.signal,
      browserAttempt.errors
    );
    const stages = createDefaultStageMap("ok");
    stages.js_execution = { status: "skipped", durationMs: 0, note: "Client JS not executed in static HTTP mode" };
    stages.screenshot = { status: "skipped", durationMs: 0, note: "Screenshots unavailable without browser worker" };
    stages.responsive_capture = { status: "skipped", durationMs: 0, note: "Mobile viewport requires browser worker" };

    const captureResult = normalizeCaptureResult(
      {
        version: CAPTURE_CONTRACT_VERSION,
        kind: "static_http",
        lifecycleState: "STATIC_HTTP_CAPTURE",
        strategy: "static-http",
        originalUrl: rawUrl,
        finalUrl: httpRes.extraction.finalUrl,
        httpStatus: 200,
        title: httpRes.extraction.content.title || null,
        renderedHtml: httpRes.rawHtml,
        domTree: httpRes.extraction.elementTree ?? [],
        computedStyles: httpRes.extraction.visual.cssVariables,
        assets: {
          imageUrls: httpRes.extraction.content.imageUrls ?? [],
          logoUrl: httpRes.extraction.visual.logoUrl ?? null,
          svgCount: httpRes.extraction.structure.svgCount,
        },
        animations: httpRes.extraction.technical?.animations,
        responsive: {
          desktopChecked: false,
          mobileChecked: false,
          mobileOverflowDetected: null,
          breakpoints: httpRes.extraction.technical?.breakpoints ?? [],
        },
        elementMapping: {
          mappedCount: (httpRes.extraction.elementTree ?? []).length,
          totalDomNodes: httpRes.extraction.structure.domNodes,
          coveragePct: (httpRes.extraction.elementTree ?? []).length > 0 ? Math.min(100, Math.round(((httpRes.extraction.elementTree ?? []).length / 12) * 100)) : 0,
        },
        fidelity: {
          level: "approximate",
          reason: httpRes.extraction.statusMessage,
          usableElementCount: httpRes.extraction.structure.domNodes,
        },
        warnings: browserAttempt.errors,
        errors: [],
        recoveryRecommendations: ["Configure Browserless or Cloudflare Browser Run credentials for full JS hydration and screenshots."],
        stages,
      },
      { originalUrl: ssrf.normalizedUrl }
    );
    httpRes.extraction.captureResult = captureResult;

    return {
      extraction: httpRes.extraction,
      rawHtml: httpRes.rawHtml,
      strategyUsed: "static-http",
      providerLabel: "Static HTTP + CSS Fallback",
      renderDurationMs: 0,
      extractionDurationMs: Date.now() - startMs,
      limitations: [
        "Browser rendering unavailable; dynamic client-side JS and visual screenshots not captured.",
        ...browserAttempt.errors,
      ],
      failureCategory:
        httpRes.extraction.status === "blocked"
          ? "blocked"
          : httpRes.extraction.status === "auth_required"
            ? "auth_required"
            : undefined,
      captureResult,
    };
  } catch (httpErr) {
    const msg = httpErr instanceof Error ? httpErr.message : "Network/fetch failure";
    const isTimeout = /timeout|abort/i.test(msg);
    const extraction = buildEmptyEvidence(
      ssrf.normalizedUrl,
      ssrf.hostname,
      isTimeout ? "timeout" : "error",
      `Could not capture target website: ${msg}`,
      "http-fallback"
    );
    const captureResult = normalizeCaptureResult(null, {
      originalUrl: ssrf.normalizedUrl,
      fallbackReason: msg,
    });
    extraction.captureResult = captureResult;

    return {
      extraction,
      rawHtml: "",
      strategyUsed: "none",
      providerLabel: "Capture Unavailable",
      renderDurationMs: 0,
      extractionDurationMs: Date.now() - startMs,
      limitations: [msg, ...browserAttempt.errors],
      failureCategory: isTimeout ? "timeout" : "network",
      captureResult,
    };
  }
}

/**
 * Backwards-compatible wrapper for callers expecting `{ extraction, rawHtml }`.
 */
export async function extractWebsiteEvidence(
  rawUrl: string
): Promise<{ extraction: ExtractedWebsiteEvidence; rawHtml: string }> {
  const outcome = await extractWebsiteEvidenceDetailed(rawUrl);
  return {
    extraction: outcome.extraction,
    rawHtml: outcome.rawHtml,
  };
}
