import fs from "node:fs";
import * as cheerio from "cheerio";
import { chromium, type Browser } from "playwright";
import { extractAnimationsFromMarkup, type AnimationMetadata } from "./animation-extractor";
import { CAPTURE_STAGES, type CaptureStageId } from "./capture-contract";
import { validatePublicUrlSyntax } from "@/lib/security/ssrf-guard";
import type { CaptureStrategy } from "@/types/chroma";

export interface BrowserProviderConfig {
  id:
    | "cloudflare-browser-run"
    | "browserless"
    | "primary-browser-service"
    | "secondary-browser-service"
    | "local-playwright";
  label: string;
  accountId?: string;
  wsEndpoint?: string;
  httpEndpoint?: string;
  authToken?: string;
  executablePath?: string;
  timeoutMs: number;
}

interface ProviderCircuit {
  failures: number;
  openUntilMs: number;
  lastError?: string;
}

const circuits = new Map<string, ProviderCircuit>();
const CIRCUIT_OPEN_MS = 90_000;
const CIRCUIT_FAILURE_THRESHOLD = 2;

export function resetBrowserProviderCircuits(): void {
  circuits.clear();
}

export function getBrowserProviderHealth(): Array<{
  id: string;
  state: "closed" | "open";
  failures: number;
  openRemainingSec: number;
  lastError?: string;
}> {
  const now = Date.now();
  const ids = [
    "cloudflare-browser-run",
    "browserless",
    "primary-browser-service",
    "secondary-browser-service",
    "local-playwright",
  ];
  return ids.map((id) => {
    const c = circuits.get(id);
    if (!c || now >= c.openUntilMs) {
      return { id, state: "closed", failures: c?.failures ?? 0, openRemainingSec: 0, lastError: c?.lastError };
    }
    return {
      id,
      state: "open",
      failures: c.failures,
      openRemainingSec: Math.ceil((c.openUntilMs - now) / 1000),
      lastError: c.lastError,
    };
  });
}

function isCircuitOpen(id: string): boolean {
  const c = circuits.get(id);
  return Boolean(c && Date.now() < c.openUntilMs);
}

function recordProviderSuccess(id: string): void {
  circuits.set(id, { failures: 0, openUntilMs: 0 });
}

function recordProviderFailure(id: string, reason: string): void {
  const prev = circuits.get(id);
  const failures = (prev?.failures ?? 0) + 1;
  const openUntilMs = failures >= CIRCUIT_FAILURE_THRESHOLD ? Date.now() + CIRCUIT_OPEN_MS : 0;
  circuits.set(id, { failures, openUntilMs, lastError: reason });
}

export function resolveLocalChromeExecutable(): string | undefined {
  const candidates = [
    process.env.CHROMA_BROWSER_EXECUTABLE,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter((p): p is string => Boolean(p));

  return candidates.find((p) => fs.existsSync(p));
}

export function getConfiguredBrowserProviders(
  env: Record<string, string | undefined> = process.env
): BrowserProviderConfig[] {
  const providers: BrowserProviderConfig[] = [];

  // Primary configurable worker endpoint
  if (env.CHROMA_PRIMARY_BROWSER_WS || env.CHROMA_PRIMARY_BROWSER_HTTP_URL) {
    providers.push({
      id: "primary-browser-service",
      label: "Primary Browser Service",
      wsEndpoint: (env.CHROMA_PRIMARY_BROWSER_WS || "").trim() || undefined,
      httpEndpoint: (env.CHROMA_PRIMARY_BROWSER_HTTP_URL || "").trim() || undefined,
      authToken: (env.CHROMA_PRIMARY_BROWSER_TOKEN || "").trim() || undefined,
      timeoutMs: 22_000,
    });
  }

  // Browserless integration (official CDP WebSocket or BaaS REST)
  const blToken = (env.BROWSERLESS_API_KEY || env.BROWSERLESS_TOKEN || "").trim();
  const blWs = (env.BROWSERLESS_WS_ENDPOINT || "").trim();
  if (blWs || blToken) {
    providers.push({
      id: "browserless",
      label: "Browserless Worker",
      wsEndpoint: blWs || (blToken ? `wss://production-sfo.browserless.io?token=${encodeURIComponent(blToken)}` : undefined),
      httpEndpoint: (env.BROWSERLESS_HTTP_URL || "").trim() || (blToken ? "https://production-sfo.browserless.io" : undefined),
      authToken: blToken || undefined,
      timeoutMs: 22_000,
    });
  }

  // Cloudflare Browser Run (requires BOTH CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN)
  const cfAccount = (env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const cfToken = (env.CLOUDFLARE_API_TOKEN || "").trim();
  if (cfAccount && cfToken) {
    providers.push({
      id: "cloudflare-browser-run",
      label: "Cloudflare Browser Run",
      accountId: cfAccount,
      authToken: cfToken,
      timeoutMs: 22_000,
    });
  }

  // Secondary independent custom browser worker
  if (env.CHROMA_SECONDARY_BROWSER_WS || env.CHROMA_SECONDARY_BROWSER_HTTP_URL) {
    providers.push({
      id: "secondary-browser-service",
      label: "Secondary Browser Service",
      wsEndpoint: (env.CHROMA_SECONDARY_BROWSER_WS || "").trim() || undefined,
      httpEndpoint: (env.CHROMA_SECONDARY_BROWSER_HTTP_URL || "").trim() || undefined,
      authToken: (env.CHROMA_SECONDARY_BROWSER_TOKEN || "").trim() || undefined,
      timeoutMs: 20_000,
    });
  }

  const localExe = resolveLocalChromeExecutable();
  if (localExe && !process.env.VERCEL && env.CHROMA_DISABLE_LOCAL_BROWSER !== "true") {
    providers.push({
      id: "local-playwright",
      label: "Local Browser Runtime",
      executablePath: localExe,
      timeoutMs: 22_000,
    });
  }

  return providers;
}

export interface BrowserCapturePayload {
  strategyUsed: CaptureStrategy;
  providerLabel: string;
  finalUrl: string;
  httpStatus: number;
  rawHtml: string;
  title: string;
  metaDesc: string;
  ogSiteName: string;
  language: string;
  headings: string[];
  ctas: string[];
  navLinks: Array<{ label: string; href: string }>;
  cardSnippets: Array<{ title: string; body: string }>;
  imageUrls: string[];
  footerText: string;
  bodyText: string;
  domNodes: number;
  sectionsCount: number;
  hasHeader: boolean;
  hasNav: boolean;
  hasHero: boolean;
  hasFooter: boolean;
  navLinksCount: number;
  buttonCount: number;
  formCount: number;
  cardCount: number;
  imageCount: number;
  svgCount: number;
  ecommerce?: {
    hasAnnouncementBar: boolean;
    searchBarCount: number;
    productCardCount: number;
    priceCount: number;
    ratingCount: number;
    discountBadgeCount: number;
    addToCartCount: number;
  };
  rootBg: string;
  rootText: string;
  colorEntries: Array<{
    color: string;
    weight: number;
    source: "background" | "text" | "border" | "cta" | "accent";
  }>;
  gradients: string[];
  borders: string[];
  shadowsCount: number;
  cssVariables: Record<string, string>;
  svgColors: Array<{ hex: string; kind: "fill" | "stroke"; count: number }>;
  breakpoints: string[];
  fonts: Array<{ family: string; usage: "heading" | "body" | "mono"; sampleSizePx: number }>;
  stylesheetsCount: number;
  logoUrl?: string;
  desktopPngBase64?: string;
  mobilePngBase64?: string;
  mobileChecked: boolean;
  mobileOverflowDetected: boolean;
  animations: AnimationMetadata;
  stageNotes: Partial<Record<CaptureStageId, string>>;
  warnings: string[];
}

function hydrateHtmlSummaryDefaults(
  rawHtml: string,
  base: Partial<BrowserCapturePayload>,
  provider: BrowserProviderConfig,
  originalUrl: string
): BrowserCapturePayload {
  const safeHtml = typeof rawHtml === "string" ? rawHtml : "";
  let parsedTitle = typeof base.title === "string" ? base.title : "";
  let parsedHeadings = Array.isArray(base.headings) ? base.headings : [];
  let parsedBodyText = typeof base.bodyText === "string" ? base.bodyText : "";
  let parsedDomNodes = typeof base.domNodes === "number" ? base.domNodes : 0;
  let parsedEcommerce = base.ecommerce;

  if (safeHtml && (!parsedTitle || parsedHeadings.length === 0 || parsedDomNodes === 0 || !parsedEcommerce)) {
    const $ = cheerio.load(safeHtml);
    if (!parsedTitle) parsedTitle = $("title").text().trim();
    if (!parsedBodyText) parsedBodyText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 2400);
    if (parsedHeadings.length === 0) {
      parsedHeadings = $("h1, h2, h3")
        .slice(0, 12)
        .map((_, el) => $(el).text().trim())
        .get()
        .filter(Boolean);
    }
    if (parsedDomNodes === 0) parsedDomNodes = $("*").length;
    if (!parsedEcommerce) {
      parsedEcommerce = {
        hasAnnouncementBar: $('[class*="announcement"], [class*="promo-bar"], [id*="announcement"]').length > 0,
        searchBarCount: $('input[type="search"], [role="search"], form[action*="search"]').length,
        productCardCount: $('[class*="product-card"], [class*="product-item"], [data-product-id]').length,
        priceCount: $('[class*="price"], [itemprop="price"], data[value]').length,
        ratingCount: $('[class*="rating"], [class*="stars"], [aria-label*="out of 5"]').length,
        discountBadgeCount: $('[class*="discount"], [class*="sale-badge"], [class*="badge-sale"]').length,
        addToCartCount: $('button, a').filter((_, el) => /add to cart|buy now|add to bag/i.test($(el).text())).length,
      };
    }
  }

  return {
    strategyUsed: provider.id,
    providerLabel: provider.label,
    finalUrl: typeof base.finalUrl === "string" && base.finalUrl ? base.finalUrl : originalUrl,
    httpStatus: typeof base.httpStatus === "number" ? base.httpStatus : 200,
    rawHtml: safeHtml,
    title: parsedTitle,
    metaDesc: typeof base.metaDesc === "string" ? base.metaDesc : "",
    ogSiteName: typeof base.ogSiteName === "string" ? base.ogSiteName : "",
    language: typeof base.language === "string" ? base.language : "en",
    headings: parsedHeadings,
    ctas: Array.isArray(base.ctas) ? base.ctas : [],
    navLinks: Array.isArray(base.navLinks) ? base.navLinks : [],
    cardSnippets: Array.isArray(base.cardSnippets) ? base.cardSnippets : [],
    imageUrls: Array.isArray(base.imageUrls) ? base.imageUrls : [],
    footerText: typeof base.footerText === "string" ? base.footerText : "",
    bodyText: parsedBodyText,
    domNodes: parsedDomNodes,
    sectionsCount: typeof base.sectionsCount === "number" ? base.sectionsCount : 0,
    hasHeader: Boolean(base.hasHeader),
    hasNav: Boolean(base.hasNav),
    hasHero: Boolean(base.hasHero),
    hasFooter: Boolean(base.hasFooter),
    navLinksCount: typeof base.navLinksCount === "number" ? base.navLinksCount : 0,
    buttonCount: typeof base.buttonCount === "number" ? base.buttonCount : 0,
    formCount: typeof base.formCount === "number" ? base.formCount : 0,
    cardCount: typeof base.cardCount === "number" ? base.cardCount : 0,
    imageCount: typeof base.imageCount === "number" ? base.imageCount : 0,
    svgCount: typeof base.svgCount === "number" ? base.svgCount : 0,
    ecommerce: parsedEcommerce,
    rootBg: typeof base.rootBg === "string" ? base.rootBg : "#FFFFFF",
    rootText: typeof base.rootText === "string" ? base.rootText : "#0F172A",
    colorEntries: Array.isArray(base.colorEntries) ? base.colorEntries : [],
    gradients: Array.isArray(base.gradients) ? base.gradients : [],
    borders: Array.isArray(base.borders) ? base.borders : [],
    shadowsCount: typeof base.shadowsCount === "number" ? base.shadowsCount : 0,
    cssVariables:
      base.cssVariables && typeof base.cssVariables === "object" ? base.cssVariables : {},
    svgColors: Array.isArray(base.svgColors) ? base.svgColors : [],
    breakpoints: Array.isArray(base.breakpoints) ? base.breakpoints : [],
    fonts: Array.isArray(base.fonts) ? base.fonts : [],
    stylesheetsCount: typeof base.stylesheetsCount === "number" ? base.stylesheetsCount : 0,
    logoUrl: typeof base.logoUrl === "string" ? base.logoUrl : undefined,
    desktopPngBase64: typeof base.desktopPngBase64 === "string" ? base.desktopPngBase64 : undefined,
    mobilePngBase64: typeof base.mobilePngBase64 === "string" ? base.mobilePngBase64 : undefined,
    mobileChecked: Boolean(base.mobileChecked),
    mobileOverflowDetected: Boolean(base.mobileOverflowDetected),
    animations: base.animations ?? extractAnimationsFromMarkup(safeHtml),
    stageNotes: base.stageNotes ?? {},
    warnings: Array.isArray(base.warnings) ? base.warnings : [],
  };
}

/**
 * Normalizes and strictly validates ANY browser provider JSON/REST payload so
 * undefined, malformed JSON, or partial fields never leak downstream.
 */
export function normalizeRawProviderResponse(
  raw: unknown,
  provider: BrowserProviderConfig,
  originalUrl: string
): BrowserCapturePayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${provider.label} returned empty or malformed payload`);
  }
  const json = raw as Partial<BrowserCapturePayload> & { result?: string };
  const html = typeof json.rawHtml === "string" ? json.rawHtml : typeof json.result === "string" ? json.result : "";
  const hasDesktopPng = typeof json.desktopPngBase64 === "string" && json.desktopPngBase64.length > 0;
  if (!html && !hasDesktopPng) {
    throw new Error(`${provider.label} returned neither HTML nor screenshot evidence`);
  }
  return hydrateHtmlSummaryDefaults(html, json, provider, originalUrl);
}

async function captureViaCloudflareBrowserRun(
  provider: BrowserProviderConfig,
  normalizedUrl: string,
  signal?: AbortSignal
): Promise<BrowserCapturePayload> {
  if (!provider.accountId || !provider.authToken) {
    throw new Error("Cloudflare Browser Run requires both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN");
  }

  const baseApi = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(provider.accountId)}/browser-rendering`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${provider.authToken}`,
  };
  const timeoutSig = AbortSignal.timeout(provider.timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

  const contentRes = await fetch(`${baseApi}/content`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      url: normalizedUrl,
      gotoOptions: { waitUntil: "networkidle2", timeout: 15000 },
    }),
    signal: combined,
  });

  if (!contentRes.ok) {
    throw new Error(`Cloudflare Browser Run /content HTTP ${contentRes.status}`);
  }
  const contentJson = (await contentRes.json().catch(() => null)) as {
    success?: boolean;
    result?: string;
    errors?: Array<{ message?: string }>;
  } | null;

  if (!contentJson || !contentJson.success || typeof contentJson.result !== "string") {
    const errMsg = contentJson?.errors?.[0]?.message ?? "Malformed Cloudflare Browser Run response";
    throw new Error(errMsg);
  }

  // Stage-aware independent screenshot capture — failure here MUST preserve hydrated HTML
  let desktopPngBase64: string | undefined;
  const warnings: string[] = [];
  const stageNotes: Partial<Record<CaptureStageId, string>> = {};

  try {
    const shotRes = await fetch(`${baseApi}/screenshot`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        url: normalizedUrl,
        viewport: { width: 1440, height: 900 },
        screenshotOptions: { fullPage: false, type: "png" },
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (shotRes.ok) {
      const buf = Buffer.from(await shotRes.arrayBuffer());
      if (buf.byteLength > 100) {
        desktopPngBase64 = buf.toString("base64");
      }
    } else {
      warnings.push(`Cloudflare screenshot stage returned HTTP ${shotRes.status}; preserved hydrated HTML.`);
      stageNotes.screenshot = `HTTP ${shotRes.status}`;
    }
  } catch {
    warnings.push("Cloudflare screenshot stage failed; preserved hydrated HTML.");
    stageNotes.screenshot = "Screenshot request failed";
  }

  return hydrateHtmlSummaryDefaults(
    contentJson.result,
    {
      desktopPngBase64,
      warnings,
      stageNotes,
      mobileChecked: false,
    },
    provider,
    normalizedUrl
  );
}

async function captureViaRemoteHttpWorker(
  provider: BrowserProviderConfig,
  normalizedUrl: string,
  signal?: AbortSignal
): Promise<BrowserCapturePayload> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.authToken) {
    headers.Authorization = `Bearer ${provider.authToken}`;
  }
  const timeoutSig = AbortSignal.timeout(provider.timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

  // Browserless REST BaaS uses /content + optional ?token=
  if (provider.id === "browserless" && provider.httpEndpoint) {
    const base = provider.httpEndpoint.replace(/\/$/, "");
    const tokenQuery = provider.authToken ? `?token=${encodeURIComponent(provider.authToken)}` : "";
    const contentRes = await fetch(`${base}/content${tokenQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: normalizedUrl, gotoOptions: { waitUntil: "networkidle2" } }),
      signal: combined,
    });
    if (!contentRes.ok) {
      throw new Error(`Browserless /content HTTP ${contentRes.status}`);
    }
    const html = await contentRes.text();
    let desktopPngBase64: string | undefined;
    const warnings: string[] = [];
    try {
      const shotRes = await fetch(`${base}/screenshot${tokenQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: normalizedUrl,
          options: { type: "png", fullPage: false },
          viewport: { width: 1440, height: 900 },
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (shotRes.ok) {
        const buf = Buffer.from(await shotRes.arrayBuffer());
        if (buf.byteLength > 100) desktopPngBase64 = buf.toString("base64");
      }
    } catch {
      warnings.push("Browserless screenshot failed; preserved rendered HTML.");
    }
    return hydrateHtmlSummaryDefaults(html, { desktopPngBase64, warnings }, provider, normalizedUrl);
  }

  const res = await fetch(provider.httpEndpoint!, {
    method: "POST",
    headers,
    body: JSON.stringify({ url: normalizedUrl, viewports: ["desktop", "mobile"] }),
    signal: combined,
  });
  if (!res.ok) {
    throw new Error(`${provider.label} HTTP ${res.status}`);
  }
  const rawJson = await res.json().catch(() => undefined);
  return normalizeRawProviderResponse(rawJson, provider, normalizedUrl);
}

async function captureViaPlaywrightBrowser(
  provider: BrowserProviderConfig,
  normalizedUrl: string
): Promise<BrowserCapturePayload> {
  let browser: Browser | null = null;
  let context: Awaited<ReturnType<Browser["newContext"]>> | null = null;

  try {
    browser = provider.wsEndpoint
      ? await chromium.connectOverCDP(provider.wsEndpoint, { timeout: 10_000 })
      : await chromium.launch({
          headless: true,
          executablePath: provider.executablePath,
          args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        });

    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 ChromaIntelligence/1.0",
      ignoreHTTPSErrors: false,
      javaScriptEnabled: true,
    });

    const page = await context.newPage();

    await page.route("**/*", async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith("data:") || reqUrl.startsWith("blob:")) {
        return route.continue();
      }
      const syntax = validatePublicUrlSyntax(reqUrl);
      if (!syntax.allowed) {
        return route.abort("blockedbyclient");
      }
      const rt = route.request().resourceType();
      if (rt === "media" || rt === "websocket") {
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });

    const response = await page.goto(normalizedUrl, {
      waitUntil: "domcontentloaded",
      timeout: provider.timeoutMs,
    });

    await page.waitForLoadState("networkidle", { timeout: 5500 }).catch(() => undefined);

    await page
      .evaluate(async () => {
        const btns = Array.from(document.querySelectorAll("button, a"));
        const consent = btns.find((el) =>
          /accept all|agree|i understand|got it|close banner/i.test((el.textContent ?? "").trim())
        );
        if (consent instanceof HTMLElement && consent.offsetHeight > 0 && consent.offsetHeight < 80) {
          consent.click();
        }
        window.scrollTo(0, Math.min(document.body.scrollHeight * 0.45, 1600));
        await new Promise((r) => setTimeout(r, 200));
        window.scrollTo(0, 0);
      })
      .catch(() => undefined);

    await page.waitForTimeout(250);

    const finalUrl = page.url();
    const httpStatus = response?.status() ?? 200;
    const rawHtml = (await page.content()).slice(0, 6 * 1024 * 1024);

    const warnings: string[] = [];
    const stageNotes: Partial<Record<CaptureStageId, string>> = {};

    const domData = await page.evaluate(() => {
      const textContent = document.body?.innerText ?? "";
      const title = document.title ?? "";
      const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
      const ogSiteName = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? "";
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

      const navLinks = Array.from(document.querySelectorAll("header nav a, nav a"))
        .slice(0, 8)
        .map((a) => ({
          label: (a.textContent ?? "").trim().slice(0, 40),
          href: a.getAttribute("href") ?? "#",
        }))
        .filter((l) => l.label.length > 0);

      const cardSnippets = Array.from(document.querySelectorAll('[class*="card"], article, [class*="panel"]'))
        .slice(0, 6)
        .map((card) => ({
          title: (card.querySelector("h2, h3, h4")?.textContent ?? "").trim().slice(0, 100),
          body: (card.querySelector("p")?.textContent ?? "").trim().slice(0, 180),
        }))
        .filter((c) => c.title.length > 1 || c.body.length > 5);

      const imageUrls = Array.from(document.querySelectorAll("img"))
        .slice(0, 6)
        .map((img) => img.getAttribute("src") ?? "")
        .filter((s) => s.length > 0);

      const footerText = (document.querySelector("footer")?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 180);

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
            tag === "button" || el.getAttribute("role") === "button" || /btn|button|cta/i.test(String(el.className));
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
          if (borders.length < 8 && !borders.includes(st.borderTopColor)) borders.push(st.borderTopColor);
        }
        if (st.backgroundImage && st.backgroundImage.includes("gradient") && gradients.length < 6) {
          gradients.push(st.backgroundImage.slice(0, 140));
        }
        if (st.boxShadow && st.boxShadow !== "none") shadowsCount += 1;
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

      const cssVariables: Record<string, string> = {};
      const breakpoints = new Set<string>();
      const keyframesSet = new Set<string>();
      let transitionCount = 0;
      const rootStyles = window.getComputedStyle(document.documentElement);
      for (let i = 0; i < document.styleSheets.length; i++) {
        try {
          const rules = document.styleSheets[i].cssRules;
          for (let j = 0; j < rules.length; j++) {
            const rawRule = rules[j];
            if (rawRule.type === CSSRule.MEDIA_RULE && "conditionText" in rawRule && breakpoints.size < 8) {
              breakpoints.add(String((rawRule as unknown as { conditionText: string }).conditionText));
            }
            if (rawRule.type === CSSRule.KEYFRAMES_RULE && "name" in rawRule && keyframesSet.size < 20) {
              keyframesSet.add(String((rawRule as CSSKeyframesRule).name));
            }
            const rule = rawRule as CSSStyleRule;
            if (rule.style?.transitionProperty && rule.style.transitionProperty !== "all") {
              transitionCount++;
            }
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
          // Cross-origin CSSRules restricted
        }
      }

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
        navLinks,
        cardSnippets,
        imageUrls,
        footerText,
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
        ecommerce: {
          hasAnnouncementBar:
            document.querySelectorAll('[class*="announcement"], [class*="promo-bar"], [id*="announcement"]').length > 0,
          searchBarCount: document.querySelectorAll(
            'input[type="search"], [role="search"], form[action*="search"]'
          ).length,
          productCardCount: document.querySelectorAll(
            '[class*="product-card"], [class*="product-item"], [data-product-id]'
          ).length,
          priceCount: document.querySelectorAll('[class*="price"], [itemprop="price"], data[value]').length,
          ratingCount: document.querySelectorAll('[class*="rating"], [class*="stars"], [aria-label*="out of 5"]')
            .length,
          discountBadgeCount: document.querySelectorAll(
            '[class*="discount"], [class*="sale-badge"], [class*="badge-sale"]'
          ).length,
          addToCartCount: Array.from(document.querySelectorAll("button, a")).filter((el) =>
            /add to cart|buy now|add to bag/i.test(el.textContent ?? "")
          ).length,
        },
        rootBg,
        rootText,
        colorEntries,
        gradients,
        borders,
        shadowsCount,
        cssVariables,
        svgColors,
        breakpoints: Array.from(breakpoints),
        runtimeKeyframes: Array.from(keyframesSet),
        runtimeTransitions: transitionCount,
        fonts,
        stylesheetsCount: document.styleSheets.length,
        logoUrl,
      };
    });

    // Stage 8a: Independent desktop screenshot capture (never discards DOM/CSS if shot fails)
    let desktopPngBase64: string | undefined;
    try {
      const desktopPng = await page.screenshot({ type: "png", fullPage: false });
      desktopPngBase64 = desktopPng.toString("base64");
    } catch {
      warnings.push("Desktop screenshot failed; DOM and CSS extraction preserved.");
      stageNotes.screenshot = "Desktop screenshot capture failed";
    }

    // Stage 8b / 10: Independent mobile responsive check & screenshot (never discards desktop capture)
    let mobilePngBase64: string | undefined;
    let mobileChecked = false;
    let mobileOverflowDetected = false;
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      mobileOverflowDetected = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 4
      );
      const mobilePng = await page.screenshot({ type: "png", fullPage: false });
      mobilePngBase64 = mobilePng.toString("base64");
      mobileChecked = true;
    } catch {
      warnings.push("Mobile viewport capture unavailable; desktop capture preserved.");
      stageNotes.responsive_capture = "Mobile viewport capture failed";
    }

    // Stage 9: Animation extraction (DOM + computed keyframes)
    const markupAnim = extractAnimationsFromMarkup(rawHtml);
    const mergedKeyframes = Array.from(
      new Set([...(domData.runtimeKeyframes ?? []), ...markupAnim.keyframes])
    );

    return {
      strategyUsed: provider.id,
      providerLabel: provider.label,
      finalUrl,
      httpStatus,
      rawHtml,
      ...domData,
      desktopPngBase64,
      mobilePngBase64,
      mobileChecked,
      mobileOverflowDetected,
      animations: {
        ...markupAnim,
        status: "captured",
        keyframes: mergedKeyframes,
        transitionCount: Math.max(markupAnim.transitionCount, domData.runtimeTransitions ?? 0),
        libraries: Array.from(
          new Set([
            ...markupAnim.libraries,
            ...(mergedKeyframes.length > 0 ? ["CSS Keyframes"] : []),
          ])
        ),
      },
      stageNotes,
      warnings,
    };
  } finally {
    await context?.close().catch(() => undefined);
    await browser?.close().catch(() => undefined);
  }
}

export async function attemptMultiProviderBrowserCapture(
  normalizedUrl: string,
  signal?: AbortSignal,
  providersOverride?: BrowserProviderConfig[]
): Promise<{
  payload: BrowserCapturePayload | null;
  attemptedProviders: string[];
  errors: string[];
}> {
  const providers = providersOverride ?? getConfiguredBrowserProviders();
  const attemptedProviders: string[] = [];
  const errors: string[] = [];

  for (const provider of providers) {
    if (isCircuitOpen(provider.id)) {
      errors.push(`${provider.label}: circuit open (temporarily unavailable)`);
      continue;
    }
    attemptedProviders.push(provider.id);
    try {
      let payload: BrowserCapturePayload;
      if (provider.id === "cloudflare-browser-run") {
        payload = await captureViaCloudflareBrowserRun(provider, normalizedUrl, signal);
      } else if (provider.wsEndpoint && !provider.httpEndpoint) {
        payload = await captureViaPlaywrightBrowser(provider, normalizedUrl);
      } else if (provider.wsEndpoint && provider.id === "browserless") {
        try {
          payload = await captureViaPlaywrightBrowser(provider, normalizedUrl);
        } catch {
          payload = await captureViaRemoteHttpWorker(provider, normalizedUrl, signal);
        }
      } else if (provider.httpEndpoint) {
        payload = await captureViaRemoteHttpWorker(provider, normalizedUrl, signal);
      } else {
        payload = await captureViaPlaywrightBrowser(provider, normalizedUrl);
      }
      recordProviderSuccess(provider.id);
      return { payload, attemptedProviders, errors };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Browser provider error";
      recordProviderFailure(provider.id, msg);
      errors.push(`${provider.label}: ${msg}`);
    }
  }

  return { payload: null, attemptedProviders, errors };
}

export type { CaptureStageId };
export { CAPTURE_STAGES };
