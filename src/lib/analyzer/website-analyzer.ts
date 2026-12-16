import fs from "node:fs";
import * as cheerio from "cheerio";
import { chromium, type Browser, type Page } from "playwright";
import { buildDiscoveredElementTree } from "./element-tree";
import { extractDominantColorsFromPng } from "./screenshot-colors";
import { DEMO_FIXTURES } from "./fixtures";
import { getDeltaE2000 } from "@/lib/color/metrics";
import { parseCssColor, toColorCoordinates } from "@/lib/color/spaces";
import { validatePublicUrlSyntax, validatePublicUrlWithDns } from "@/lib/security/ssrf-guard";
import type { ExtractedColorSample, ExtractedWebsiteEvidence } from "@/types/chroma";

const MAX_RESPONSE_BYTES = 8 * 1024 * 1024; // 8 MB safety cap per fetched response
const NAVIGATION_TIMEOUT_MS = 22_000;

function resolveBrowserExecutable(): string | undefined {
  const candidates = [
    process.env.CHROMA_BROWSER_EXECUTABLE,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * Sanitizes extracted page copy to mitigate indirect prompt injection before
 * passing text to any classification or LLM layer.
 */
export function sanitizeExtractedText(raw: string, maxChars = 2400): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

function detectProtectionScreen(title: string, bodyText: string, httpStatus: number): {
  status: ExtractedWebsiteEvidence["status"];
  message: string;
} | null {
  const combined = `${title} ${bodyText.slice(0, 600)}`.toLowerCase();
  if (
    httpStatus === 403 ||
    httpStatus === 429 ||
    /attention required! \| cloudflare|just a moment\.\.\.|verify you are human|captcha|access denied|bot protection/i.test(
      combined
    )
  ) {
    return {
      status: "blocked",
      message: `Target site returned protection or rate-limit challenge (HTTP ${httpStatus}). Partial metadata only—no unverified claims generated.`,
    };
  }
  if (httpStatus === 401 || /sign in to continue|log in to your account/i.test(title.toLowerCase())) {
    return {
      status: "auth_required",
      message: `Target URL requires authentication (HTTP ${httpStatus}).`,
    };
  }
  return null;
}

function buildEmptyEvidence(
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

  // Merge perceptually near-duplicate hexes (Delta E < 4.5)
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

async function analyzeWithPlaywright(
  normalizedUrl: string
): Promise<{ extraction: ExtractedWebsiteEvidence; rawHtml: string }> {
  const executablePath = resolveBrowserExecutable();
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 ChromaIntelligence/1.0",
      ignoreHTTPSErrors: false,
      javaScriptEnabled: true,
    });

    const page: Page = await context.newPage();

    // Enforce SSRF protection on every subresource & redirect inside the browser
    await page.route("**/*", async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith("data:") || reqUrl.startsWith("blob:")) {
        return route.continue();
      }
      const syntax = validatePublicUrlSyntax(reqUrl);
      if (!syntax.allowed) {
        return route.abort("blockedbyclient");
      }
      // Block heavy video/audio/font streaming bloat while keeping stylesheets & images
      const resourceType = route.request().resourceType();
      if (resourceType === "media" || resourceType === "websocket") {
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });

    const response = await page.goto(normalizedUrl, {
      waitUntil: "domcontentloaded",
      timeout: NAVIGATION_TIMEOUT_MS,
    });

    // Wait briefly for hydration/styles to settle
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => undefined);
    await page.waitForTimeout(500);

    const finalUrl = page.url();
    const finalDnsCheck = await validatePublicUrlWithDns(finalUrl);
    if (!finalDnsCheck.allowed) {
      throw new Error(finalDnsCheck.reason ?? "Redirect target blocked by SSRF policy");
    }

    const httpStatus = response?.status() ?? 200;
    const rawHtml = (await page.content()).slice(0, MAX_RESPONSE_BYTES);

    const domData = await page.evaluate(() => {
      const textContent = document.body?.innerText ?? "";
      const title = document.title ?? "";
      const metaDesc =
        document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
      const ogSiteName =
        document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? "";
      const language = document.documentElement.getAttribute("lang") ?? "en";

      const headings = Array.from(document.querySelectorAll("h1, h2, h3"))
        .slice(0, 16)
        .map((el) => (el.textContent ?? "").trim())
        .filter((t) => t.length > 1 && t.length < 180);

      const ctas = Array.from(
        document.querySelectorAll('button, [role="button"], a[class*="btn"], a[class*="button"], a[class*="cta"], input[type="submit"]')
      )
        .slice(0, 20)
        .map((el) => (el.textContent || (el as HTMLInputElement).value || "").trim())
        .filter((t) => t.length > 0 && t.length < 60);

      const allElements = Array.from(document.querySelectorAll("*")).slice(0, 450);
      const colorEntries: Array<{
        color: string;
        weight: number;
        source: "background" | "text" | "border" | "cta" | "accent";
      }> = [];
      const gradients: string[] = [];
      const borders: string[] = [];
      let shadowsCount = 0;

      const bodyStyle = window.getComputedStyle(document.body);
      const htmlStyle = window.getComputedStyle(document.documentElement);
      const rootBg =
        bodyStyle.backgroundColor !== "rgba(0, 0, 0, 0)"
          ? bodyStyle.backgroundColor
          : htmlStyle.backgroundColor;
      const rootText = bodyStyle.color;

      if (rootBg) colorEntries.push({ color: rootBg, weight: 40, source: "background" });
      if (rootText) colorEntries.push({ color: rootText, weight: 25, source: "text" });

      for (const el of allElements) {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const area = Math.min(rect.width * rect.height, 400_000);
        const weight = Math.max(1, Math.round(area / 4000));
        const st = window.getComputedStyle(el);
        const tag = el.tagName.toLowerCase();

        if (st.backgroundColor && st.backgroundColor !== "rgba(0, 0, 0, 0)") {
          const isButton =
            tag === "button" ||
            el.getAttribute("role") === "button" ||
            /btn|button|cta/i.test(String(el.className));
          colorEntries.push({
            color: st.backgroundColor,
            weight: isButton ? Math.max(weight, 10) : weight,
            source: isButton ? "cta" : "background",
          });
        }
        if (st.color) {
          colorEntries.push({
            color: st.color,
            weight: tag === "a" ? 6 : 4,
            source: tag === "a" ? "accent" : "text",
          });
        }
        if (st.borderTopWidth !== "0px" && st.borderTopColor) {
          colorEntries.push({ color: st.borderTopColor, weight: 2, source: "border" });
          if (borders.length < 8 && !borders.includes(st.borderTopColor)) {
            borders.push(st.borderTopColor);
          }
        }
        if (st.backgroundImage && st.backgroundImage.includes("gradient") && gradients.length < 6) {
          gradients.push(st.backgroundImage.slice(0, 140));
        }
        if (st.boxShadow && st.boxShadow !== "none") {
          shadowsCount += 1;
        }
      }

      const svgColors: Array<{ hex: string; kind: "fill" | "stroke"; count: number }> = [];
      const svgCountMap = new Map<string, number>();
      Array.from(document.querySelectorAll("svg, svg path, svg circle, svg rect")).slice(0, 120).forEach((svgEl) => {
        const st = window.getComputedStyle(svgEl);
        if (st.fill && st.fill !== "none" && !st.fill.startsWith("url")) {
          const key = `fill|${st.fill}`;
          svgCountMap.set(key, (svgCountMap.get(key) ?? 0) + 1);
        }
        if (st.stroke && st.stroke !== "none" && !st.stroke.startsWith("url")) {
          const key = `stroke|${st.stroke}`;
          svgCountMap.set(key, (svgCountMap.get(key) ?? 0) + 1);
        }
      });
      svgCountMap.forEach((count, key) => {
        const [kind, rawColor] = key.split("|");
        svgColors.push({ hex: rawColor, kind: kind as "fill" | "stroke", count });
      });

      // Extract CSS custom properties & media breakpoints from accessible stylesheets
      const cssVariables: Record<string, string> = {};
      const breakpoints = new Set<string>();
      const rootStyles = window.getComputedStyle(document.documentElement);
      for (let i = 0; i < document.styleSheets.length; i++) {
        try {
          const sheet = document.styleSheets[i];
          const rules = sheet.cssRules;
          for (let j = 0; j < rules.length; j++) {
            const rawRule = rules[j];
            if (rawRule.type === CSSRule.MEDIA_RULE && "conditionText" in rawRule) {
              const cond = String((rawRule as unknown as { conditionText: string }).conditionText);
              if (breakpoints.size < 8) breakpoints.add(cond);
            }
            const rule = rawRule as CSSStyleRule;
            if (rule.selectorText === ":root" || rule.selectorText === "html") {
              for (let k = 0; k < rule.style.length; k++) {
                const prop = rule.style[k];
                if (prop.startsWith("--") && Object.keys(cssVariables).length < 40) {
                  const val = rootStyles.getPropertyValue(prop).trim();
                  if (val) cssVariables[prop] = val;
                }
              }
            }
          }
        } catch {
          // Cross-origin stylesheet rules throw SecurityError; ignore gracefully
        }
      }

      // Extract heading & body fonts
      const fonts: Array<{ family: string; usage: "heading" | "body" | "mono"; sampleSizePx: number }> = [];
      const h1 = document.querySelector("h1");
      if (h1) {
        const hs = window.getComputedStyle(h1);
        fonts.push({
          family: hs.fontFamily.split(",")[0].replace(/['"]/g, "").trim(),
          usage: "heading",
          sampleSizePx: Math.round(parseFloat(hs.fontSize) || 32),
        });
      }
      fonts.push({
        family: bodyStyle.fontFamily.split(",")[0].replace(/['"]/g, "").trim(),
        usage: "body",
        sampleSizePx: Math.round(parseFloat(bodyStyle.fontSize) || 16),
      });

      const logoCandidate = document.querySelector('header img, [class*="logo"] img');
      const logoUrl = logoCandidate?.getAttribute("src") ?? undefined;

      return {
        title,
        metaDesc,
        ogSiteName,
        language,
        headings,
        ctas: Array.from(new Set(ctas)).slice(0, 12),
        bodyText: textContent,
        domNodes: document.querySelectorAll("*").length,
        sectionsCount: document.querySelectorAll("section, main > div").length,
        hasHeader: Boolean(document.querySelector("header")),
        hasNav: Boolean(document.querySelector("nav")),
        hasHero: Boolean(document.querySelector("h1")),
        hasFooter: Boolean(document.querySelector("footer")),
        navLinksCount: document.querySelectorAll("nav a").length,
        buttonCount: document.querySelectorAll('button, [role="button"], input[type="submit"]').length,
        formCount: document.querySelectorAll("form").length,
        cardCount: document.querySelectorAll('[class*="card"], article').length,
        imageCount: document.querySelectorAll("img").length,
        svgCount: document.querySelectorAll("svg").length,
        rootBg,
        rootText,
        colorEntries,
        gradients,
        borders,
        shadowsCount,
        cssVariables,
        svgColors,
        breakpoints: Array.from(breakpoints),
        fonts,
        stylesheetsCount: document.styleSheets.length,
        logoUrl,
      };
    });

    // Protection / login check
    const protection = detectProtectionScreen(domData.title, domData.bodyText, httpStatus);

    const desktopPng = await page.screenshot({ type: "png", fullPage: false });
    const screenshotColors = extractDominantColorsFromPng(desktopPng, 8);
    const desktopScreenshotDataUrl = `data:image/png;base64,${desktopPng.toString("base64")}`;

    // Check mobile viewport responsiveness
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflowDetected = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 4
    );
    const mobilePng = await page.screenshot({ type: "png", fullPage: false });
    const mobileScreenshotDataUrl = `data:image/png;base64,${mobilePng.toString("base64")}`;

    const extractedColors = clusterColorCounts(domData.colorEntries);

    const bgHex =
      extractedColors.find((c) => c.inferredRole === "background")?.hex ??
      (parseCssColor(domData.rootBg) ? toColorCoordinates(domData.rootBg).hex : "#FFFFFF");

    const surfaceHex =
      extractedColors.find((c) => c.inferredRole === "surface" && c.hex !== bgHex)?.hex ??
      bgHex;

    const primaryTextHex =
      parseCssColor(domData.rootText)
        ? toColorCoordinates(domData.rootText).hex
        : "#0F172A";

    const accentHexes = extractedColors
      .filter((c) => c.inferredRole === "primary" || c.inferredRole === "accent" || c.oklch.c >= 0.08)
      .map((c) => c.hex)
      .slice(0, 5);

    const bgLightness = toColorCoordinates(bgHex).oklch.l;
    const dominantTheme: "light" | "dark" | "mixed" =
      bgLightness < 0.32 ? "dark" : bgLightness > 0.72 ? "light" : "mixed";

    const normalizedSvgColors: Array<{ hex: string; kind: "fill" | "stroke"; count: number }> = [];
    for (const s of domData.svgColors) {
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
    if (domData.hasHeader && domData.hasNav) repeatedPatterns.push("Global Header + Navigation Bar");
    if (domData.cardCount >= 2) repeatedPatterns.push(`Repeated Card Pattern (${domData.cardCount} instances)`);
    if (domData.buttonCount >= 2) repeatedPatterns.push(`CTA Button System (${domData.buttonCount} actions)`);
    if (domData.formCount >= 1) repeatedPatterns.push(`Interactive Form Controls (${domData.formCount} forms)`);
    if (domData.svgCount >= 3) repeatedPatterns.push(`Vector Iconography / SVG Graphics (${domData.svgCount})`);

    const extraction: ExtractedWebsiteEvidence = {
      url: normalizedUrl,
      finalUrl,
      hostname: new URL(finalUrl).hostname,
      analyzedAt: new Date().toISOString(),
      status: protection ? protection.status : "success",
      statusMessage: protection
        ? protection.message
        : `Captured live DOM, computed styles, and dual-viewport screenshots (${httpStatus}).`,
      captureMethod: "playwright-browser",
      structure: {
        domNodes: domData.domNodes,
        sectionsCount: domData.sectionsCount,
        hasHeader: domData.hasHeader,
        hasNav: domData.hasNav,
        hasHero: domData.hasHero,
        hasFooter: domData.hasFooter,
        navLinksCount: domData.navLinksCount,
        buttonCount: domData.buttonCount,
        formCount: domData.formCount,
        cardCount: domData.cardCount,
        imageCount: domData.imageCount,
        svgCount: domData.svgCount,
        responsiveViewportChecked: true,
        mobileOverflowDetected,
      },
      content: {
        title: sanitizeExtractedText(domData.title, 200),
        metaDescription: sanitizeExtractedText(domData.metaDesc, 400),
        ogSiteName: sanitizeExtractedText(domData.ogSiteName, 120),
        headings: domData.headings.map((h) => sanitizeExtractedText(h, 160)),
        ctaLabels: domData.ctas.map((c) => sanitizeExtractedText(c, 50)),
        textExcerpt: sanitizeExtractedText(domData.bodyText, 2400),
        language: domData.language,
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
        gradients: domData.gradients,
        borders: domData.borders,
        shadowsCount: domData.shadowsCount,
        fonts: domData.fonts,
        cssVariables: domData.cssVariables,
        stylesheetsCount: domData.stylesheetsCount,
        logoUrl: domData.logoUrl,
        desktopScreenshotDataUrl,
        mobileScreenshotDataUrl,
      },
      technical: {
        svgColors: normalizedSvgColors.slice(0, 12),
        repeatedPatterns,
        breakpoints: domData.breakpoints,
      },
    };
    extraction.elementTree = buildDiscoveredElementTree(rawHtml, extraction);

    return { extraction, rawHtml };
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }
}

async function analyzeWithHttpFallback(
  normalizedUrl: string
): Promise<{ extraction: ExtractedWebsiteEvidence; rawHtml: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch(normalizedUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "ChromaIntelligence/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    const finalDnsCheck = await validatePublicUrlWithDns(res.url);
    if (!finalDnsCheck.allowed) {
      throw new Error(finalDnsCheck.reason ?? "Redirect target blocked by SSRF policy");
    }

    const rawHtml = (await res.text()).slice(0, MAX_RESPONSE_BYTES);
    const $ = cheerio.load(rawHtml);
    const title = sanitizeExtractedText($("title").text(), 200);
    const bodyText = sanitizeExtractedText($("body").text(), 2400);
    const protection = detectProtectionScreen(title, bodyText, res.status);

    // Extract inline & <style> hex codes as partial evidence
    const styleText = $("style").text();
    const hexMatches = styleText.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    const colorEntries = hexMatches.slice(0, 60).map((hex) => ({
      color: hex,
      weight: 3,
      source: "background" as const,
    }));
    const extractedColors = clusterColorCounts(colorEntries);

    const extraction: ExtractedWebsiteEvidence = {
      ...buildEmptyEvidence(
        normalizedUrl,
        new URL(res.url).hostname,
        protection ? protection.status : "partial",
        protection
          ? protection.message
          : "Analyzed via static HTTP fallback (browser rendering unavailable in this environment).",
        "http-fallback"
      ),
      finalUrl: res.url,
      structure: {
        domNodes: $("*").length,
        sectionsCount: $("section").length,
        hasHeader: $("header").length > 0,
        hasNav: $("nav").length > 0,
        hasHero: $("h1").length > 0,
        hasFooter: $("footer").length > 0,
        navLinksCount: $("nav a").length,
        buttonCount: $("button, input[type='submit']").length,
        formCount: $("form").length,
        cardCount: $("[class*='card'], article").length,
        imageCount: $("img").length,
        svgCount: $("svg").length,
        responsiveViewportChecked: false,
        mobileOverflowDetected: false,
      },
      content: {
        title,
        metaDescription: sanitizeExtractedText($('meta[name="description"]').attr("content") ?? "", 400),
        ogSiteName: sanitizeExtractedText($('meta[property="og:site_name"]').attr("content") ?? "", 120),
        headings: $("h1, h2, h3")
          .slice(0, 12)
          .map((_, el) => sanitizeExtractedText($(el).text(), 150))
          .get(),
        ctaLabels: $("button, a[class*='btn']")
          .slice(0, 10)
          .map((_, el) => sanitizeExtractedText($(el).text(), 50))
          .get()
          .filter(Boolean),
        textExcerpt: bodyText,
        language: $("html").attr("lang") ?? "en",
      },
      visual: {
        dominantTheme: "light",
        backgroundHex: extractedColors[0]?.hex ?? "#FFFFFF",
        surfaceHex: extractedColors[1]?.hex ?? "#F8FAFC",
        primaryTextHex: "#0F172A",
        accentHexes: extractedColors.filter((c) => c.oklch.c >= 0.08).map((c) => c.hex).slice(0, 4),
        extractedColors,
        screenshotColors: [],
        gradients: [],
        borders: [],
        shadowsCount: 0,
        fonts: [],
        cssVariables: {},
        stylesheetsCount: $("link[rel='stylesheet']").length,
      },
    };
    extraction.elementTree = buildDiscoveredElementTree(rawHtml, extraction);

    return { extraction, rawHtml };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Primary Website Acquisition & Analysis entrypoint.
 * Handles built-in demo specimens OR live public URLs with SSRF validation.
 */
export async function extractWebsiteEvidence(
  rawUrl: string
): Promise<{ extraction: ExtractedWebsiteEvidence; rawHtml: string }> {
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
    return {
      extraction: demoExtraction,
      rawHtml: demo.rawHtml,
    };
  }

  const ssrf = await validatePublicUrlWithDns(rawUrl);
  if (!ssrf.allowed || !ssrf.normalizedUrl || !ssrf.hostname) {
    return {
      extraction: buildEmptyEvidence(
        rawUrl,
        ssrf.hostname ?? "invalid-host",
        "blocked",
        ssrf.reason ?? "URL rejected by security policy.",
        "playwright-browser"
      ),
      rawHtml: "",
    };
  }

  try {
    return await analyzeWithPlaywright(ssrf.normalizedUrl);
  } catch (browserError) {
    const msg = browserError instanceof Error ? browserError.message : "Browser capture error";
    if (/timeout/i.test(msg)) {
      return {
        extraction: buildEmptyEvidence(
          ssrf.normalizedUrl,
          ssrf.hostname,
          "timeout",
          `Website timed out after ${NAVIGATION_TIMEOUT_MS / 1000}s during browser rendering.`,
          "playwright-browser"
        ),
        rawHtml: "",
      };
    }

    // Attempt static HTTP fallback only if Playwright itself failed to launch or render
    try {
      return await analyzeWithHttpFallback(ssrf.normalizedUrl);
    } catch (httpError) {
      const httpMsg = httpError instanceof Error ? httpError.message : msg;
      return {
        extraction: buildEmptyEvidence(
          ssrf.normalizedUrl,
          ssrf.hostname,
          "error",
          `Could not access target website: ${httpMsg}`,
          "http-fallback"
        ),
        rawHtml: "",
      };
    }
  }
}
