import fs from "node:fs";
import { chromium, type Browser } from "playwright";
import { validatePublicUrlSyntax } from "@/lib/security/ssrf-guard";
import type { CaptureStrategy } from "@/types/chroma";

export interface BrowserProviderConfig {
  id: "primary-browser-service" | "secondary-browser-service" | "local-playwright";
  label: string;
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
  return ["primary-browser-service", "secondary-browser-service", "local-playwright"].map((id) => {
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

  if (env.CHROMA_PRIMARY_BROWSER_WS || env.BROWSERLESS_WS_ENDPOINT || env.CHROMA_PRIMARY_BROWSER_HTTP_URL) {
    providers.push({
      id: "primary-browser-service",
      label: "Primary Browser Service",
      wsEndpoint: (env.CHROMA_PRIMARY_BROWSER_WS || env.BROWSERLESS_WS_ENDPOINT || "").trim() || undefined,
      httpEndpoint: (env.CHROMA_PRIMARY_BROWSER_HTTP_URL || "").trim() || undefined,
      authToken: (env.CHROMA_PRIMARY_BROWSER_TOKEN || env.BROWSERLESS_TOKEN || "").trim() || undefined,
      timeoutMs: 22_000,
    });
  }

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
  mobileOverflowDetected: boolean;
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

  const res = await fetch(provider.httpEndpoint!, {
    method: "POST",
    headers,
    body: JSON.stringify({ url: normalizedUrl, viewports: ["desktop", "mobile"] }),
    signal: combined,
  });
  if (!res.ok) {
    throw new Error(`Remote worker HTTP ${res.status}`);
  }
  const json = (await res.json()) as Partial<BrowserCapturePayload>;
  if (!json.rawHtml) {
    throw new Error("Remote worker returned empty capture payload");
  }
  return {
    strategyUsed: provider.id,
    providerLabel: provider.label,
    finalUrl: json.finalUrl || normalizedUrl,
    httpStatus: json.httpStatus ?? 200,
    rawHtml: json.rawHtml,
    title: json.title ?? "",
    metaDesc: json.metaDesc ?? "",
    ogSiteName: json.ogSiteName ?? "",
    language: json.language ?? "en",
    headings: json.headings ?? [],
    ctas: json.ctas ?? [],
    navLinks: json.navLinks ?? [],
    cardSnippets: json.cardSnippets ?? [],
    imageUrls: json.imageUrls ?? [],
    footerText: json.footerText ?? "",
    bodyText: json.bodyText ?? "",
    domNodes: json.domNodes ?? 0,
    sectionsCount: json.sectionsCount ?? 0,
    hasHeader: Boolean(json.hasHeader),
    hasNav: Boolean(json.hasNav),
    hasHero: Boolean(json.hasHero),
    hasFooter: Boolean(json.hasFooter),
    navLinksCount: json.navLinksCount ?? 0,
    buttonCount: json.buttonCount ?? 0,
    formCount: json.formCount ?? 0,
    cardCount: json.cardCount ?? 0,
    imageCount: json.imageCount ?? 0,
    svgCount: json.svgCount ?? 0,
    rootBg: json.rootBg ?? "#FFFFFF",
    rootText: json.rootText ?? "#0F172A",
    colorEntries: json.colorEntries ?? [],
    gradients: json.gradients ?? [],
    borders: json.borders ?? [],
    shadowsCount: json.shadowsCount ?? 0,
    cssVariables: json.cssVariables ?? {},
    svgColors: json.svgColors ?? [],
    breakpoints: json.breakpoints ?? [],
    fonts: json.fonts ?? [],
    stylesheetsCount: json.stylesheetsCount ?? 0,
    logoUrl: json.logoUrl,
    desktopPngBase64: json.desktopPngBase64,
    mobilePngBase64: json.mobilePngBase64,
    mobileOverflowDetected: Boolean(json.mobileOverflowDetected),
  };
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

    // Dismiss common non-intrusive cookie/consent overlays & trigger lazy-loaded sections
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
        await new Promise((r) => setTimeout(r, 220));
        window.scrollTo(0, 0);
      })
      .catch(() => undefined);

    await page.waitForTimeout(300);

    const finalUrl = page.url();
    const httpStatus = response?.status() ?? 200;
    const rawHtml = (await page.content()).slice(0, 6 * 1024 * 1024);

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
      const rootStyles = window.getComputedStyle(document.documentElement);
      for (let i = 0; i < document.styleSheets.length; i++) {
        try {
          const rules = document.styleSheets[i].cssRules;
          for (let j = 0; j < rules.length; j++) {
            const rawRule = rules[j];
            if (rawRule.type === CSSRule.MEDIA_RULE && "conditionText" in rawRule && breakpoints.size < 8) {
              breakpoints.add(String((rawRule as unknown as { conditionText: string }).conditionText));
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

    const desktopPng = await page.screenshot({ type: "png", fullPage: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const mobileOverflowDetected = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 4
    );
    const mobilePng = await page.screenshot({ type: "png", fullPage: false });

    return {
      strategyUsed: provider.id,
      providerLabel: provider.label,
      finalUrl,
      httpStatus,
      rawHtml,
      ...domData,
      desktopPngBase64: desktopPng.toString("base64"),
      mobilePngBase64: mobilePng.toString("base64"),
      mobileOverflowDetected,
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
      const payload = provider.httpEndpoint
        ? await captureViaRemoteHttpWorker(provider, normalizedUrl, signal)
        : await captureViaPlaywrightBrowser(provider, normalizedUrl);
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
