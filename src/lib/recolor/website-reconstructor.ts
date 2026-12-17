import * as cheerio from "cheerio";
import type { ExtractedWebsiteEvidence } from "@/types/chroma";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeImageSrc(src: string | undefined, baseUrl: string): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith("javascript:") || trimmed.startsWith("vbscript:")) return null;
  if (trimmed.startsWith("data:image/")) return trimmed;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol === "https:" || resolved.protocol === "http:") {
      return resolved.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface RenderabilityReport {
  renderable: boolean;
  reason: string;
  visibleTextLength: number;
  structuralBlockCount: number;
  isLikelyEmptySpaShell: boolean;
}

/**
 * Determines whether sanitized HTML will actually paint visible DOM inside an
 * isolated iframe without client JavaScript execution, preventing silent blank canvases.
 */
export function inspectHtmlRenderability(sanitizedHtml: string): RenderabilityReport {
  if (!sanitizedHtml || !sanitizedHtml.trim()) {
    return {
      renderable: false,
      reason: "Sanitized HTML document is empty.",
      visibleTextLength: 0,
      structuralBlockCount: 0,
      isLikelyEmptySpaShell: false,
    };
  }

  const $ = cheerio.load(sanitizedHtml);
  const body = $("body");
  if (body.length === 0) {
    return {
      renderable: false,
      reason: "Captured HTML contains no <body> element.",
      visibleTextLength: 0,
      structuralBlockCount: 0,
      isLikelyEmptySpaShell: false,
    };
  }

  // Clone and strip non-visual nodes to measure real text the user would see
  const clone = body.clone();
  clone.find("style, svg, script, noscript, template").remove();
  const visibleText = clone.text().replace(/\s+/g, " ").trim();

  const structuralBlockCount = body.find(
    "header, nav, main, section, article, aside, footer, h1, h2, h3, p, button, a, form, table, ul, img"
  ).length;

  // Detect common React / Next.js / Vue / Angular client-only shells with empty mount roots
  const rootMount = body.find("#root, #__next, #app, app-root").first();
  const rootTextLen = rootMount.length ? rootMount.text().replace(/\s+/g, " ").trim().length : -1;
  const isLikelyEmptySpaShell =
    rootMount.length > 0 && rootTextLen < 25 && structuralBlockCount <= 4;

  if (isLikelyEmptySpaShell) {
    return {
      renderable: false,
      reason: "Target site is a client-rendered SPA whose root container requires JavaScript hydration.",
      visibleTextLength: visibleText.length,
      structuralBlockCount,
      isLikelyEmptySpaShell: true,
    };
  }

  if (visibleText.length < 24 && structuralBlockCount < 3) {
    return {
      renderable: false,
      reason: "Captured static HTML contains fewer than 3 structural elements and minimal visible copy.",
      visibleTextLength: visibleText.length,
      structuralBlockCount,
      isLikelyEmptySpaShell: false,
    };
  }

  return {
    renderable: true,
    reason: "Sanitized HTML contains renderable structural DOM and visible copy.",
    visibleTextLength: visibleText.length,
    structuralBlockCount,
    isLikelyEmptySpaShell: false,
  };
}

/**
 * Checks if extracted website evidence contains enough authentic facts (headings,
 * title, meta description, nav links, cards, forms, CTAs) to build an honest partial reconstruction.
 */
export function hasUsableReconstructionEvidence(extraction: ExtractedWebsiteEvidence): boolean {
  const { content, structure } = extraction;
  return Boolean(
    content.headings.length > 0 ||
      content.title.trim().length > 2 ||
      content.metaDescription.trim().length > 10 ||
      content.textExcerpt.trim().length >= 30 ||
      (content.cardSnippets && content.cardSnippets.length > 0) ||
      (content.navLinks && content.navLinks.length > 0) ||
      structure.buttonCount > 0 ||
      structure.formCount > 0
  );
}

/**
 * Builds an honest, evidence-based HTML preview strictly from extracted page
 * metadata, real headings, real navigation links, real CTAs, real card snippets,
 * real images, and original extracted colors—never fabricating unverified marketing copy.
 */
export function reconstructPartialWebsiteHtml(extraction: ExtractedWebsiteEvidence): {
  html: string;
  reconstructedElementCount: number;
} {
  const { content, structure, visual, finalUrl, hostname } = extraction;
  const bg = visual.backgroundHex || "#FFFFFF";
  const surface = visual.surfaceHex || "#F8FAFC";
  const text = visual.primaryTextHex || "#0F172A";
  const primary = visual.accentHexes[0] ?? "#2563EB";
  const border = visual.borders[0] ?? "rgba(15, 23, 42, 0.14)";
  const fontHeading = visual.fonts.find((f) => f.usage === "heading")?.family ?? "system-ui, sans-serif";
  const fontBody = visual.fonts.find((f) => f.usage === "body")?.family ?? "system-ui, sans-serif";

  const cssVarsDecl = Object.entries(visual.cssVariables ?? {})
    .slice(0, 30)
    .map(([k, v]) => `    ${k}: ${v};`)
    .join("\n");

  let elemCount = 2; // root + hero

  const brandName = escapeHtml(content.ogSiteName || content.title || hostname);
  const navLinks = (content.navLinks ?? []).slice(0, 6);
  const heroTitle = escapeHtml(
    content.headings[0] || content.title || hostname
  );
  const heroBody = escapeHtml(
    content.metaDescription ||
      content.textExcerpt.slice(0, 260) ||
      `Extracted static metadata for ${hostname}.`
  );
  const ctas = content.ctaLabels.slice(0, 2);
  const cards = (content.cardSnippets ?? []).slice(0, 6);
  const safeImages = (content.imageUrls ?? [])
    .map((src) => sanitizeImageSrc(src, finalUrl))
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  const navHtml =
    structure.hasHeader || structure.hasNav || navLinks.length > 0
      ? (() => {
          elemCount += 1 + navLinks.length;
          return `<header data-chroma-el="el-header">
            <strong class="brand">${brandName}</strong>
            ${
              navLinks.length > 0
                ? `<nav data-chroma-el="el-navigation">${navLinks
                    .map(
                      (l) =>
                        `<a href="#section" data-chroma-el="el-navigation">${escapeHtml(l.label)}</a>`
                    )
                    .join("")}</nav>`
                : ""
            }
            ${
              ctas[0]
                ? `<button type="button" class="btn-primary" data-chroma-el="el-buttons">${escapeHtml(ctas[0])}</button>`
                : ""
            }
          </header>`;
        })()
      : "";

  const mediaHtml =
    safeImages.length > 0
      ? (() => {
          elemCount += safeImages.length;
          return `<section class="media-strip" data-chroma-el="el-sections">
            ${safeImages
              .map(
                (url) =>
                  `<figure class="media-item" data-chroma-el="el-images"><img src="${escapeHtml(url)}" alt="${brandName} asset" /></figure>`
              )
              .join("")}
          </section>`;
        })()
      : "";

  const cardsSource =
    cards.length > 0
      ? cards
      : content.headings.slice(1, 4).map((h) => ({ title: h, body: "" }));

  const cardsHtml =
    cardsSource.length > 0
      ? (() => {
          elemCount += cardsSource.length;
          return `<section class="card-grid" data-chroma-el="el-sections">
            ${cardsSource
              .map(
                (c) => `<article class="card" data-chroma-el="el-cards">
                  <h3 data-chroma-el="el-headings">${escapeHtml(c.title)}</h3>
                  ${c.body ? `<p data-chroma-el="el-body-copy">${escapeHtml(c.body)}</p>` : ""}
                </article>`
              )
              .join("")}
          </section>`;
        })()
      : "";

  const formHtml =
    structure.formCount > 0
      ? (() => {
          elemCount += 2;
          return `<section class="form-wrap" data-chroma-el="el-sections">
            <form data-chroma-el="el-forms" action="#">
              <input type="text" placeholder="Extracted form field (${structure.formCount} detected)" readonly data-chroma-el="el-forms" />
              <button type="button" class="btn-primary" data-chroma-el="el-buttons">${escapeHtml(ctas[0] ?? "Submit")}</button>
            </form>
          </section>`;
        })()
      : "";

  const footerHtml =
    structure.hasFooter || content.footerText
      ? (() => {
          elemCount += 1;
          return `<footer data-chroma-el="el-footer">
            <span>${escapeHtml(content.footerText || hostname)}</span>
          </footer>`;
        })()
      : "";

  const html = `<!doctype html>
<html lang="${escapeHtml(content.language || "en")}" data-chroma-reconstructed="true">
<head>
  <meta charset="utf-8" />
  <title>${brandName} — Partial Evidence Reconstruction</title>
  <style id="chroma-render-baseline">
    :root {
${cssVarsDecl}
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      visibility: visible !important;
      opacity: 1 !important;
      min-height: 100vh;
      background-color: ${bg};
      color: ${text};
      font-family: ${fontBody};
      line-height: 1.55;
    }
    .recon-banner {
      padding: 8px 20px;
      font-size: 11px;
      border-bottom: 1px solid ${border};
      background: ${surface};
      color: ${text};
      opacity: 0.85;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 24px;
      background: ${surface};
      border-bottom: 1px solid ${border};
    }
    header nav { display: flex; flex-wrap: wrap; gap: 16px; }
    header nav a { text-decoration: none; font-size: 13px; color: ${text}; font-weight: 500; }
    main { max-width: 1020px; margin: 0 auto; padding: 32px 24px; display: flex; flex-direction: column; gap: 28px; }
    .hero { padding: 28px; border-radius: 12px; border: 1px solid ${border}; background: ${surface}; }
    h1, h2, h3 { font-family: ${fontHeading}; margin: 0 0 10px 0; color: ${text}; }
    h1 { font-size: 28px; line-height: 1.2; }
    p { margin: 0 0 14px 0; font-size: 14px; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .btn-primary {
      background: ${primary};
      color: #FFFFFF;
      border: 1px solid ${primary};
      border-radius: 8px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-secondary {
      background: ${surface};
      color: ${primary};
      border: 1px solid ${border};
      border-radius: 8px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
    }
    .card-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
    .card { padding: 18px; border-radius: 10px; background: ${surface}; border: 1px solid ${border}; }
    .media-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
    .media-item { margin: 0; border-radius: 8px; overflow: hidden; border: 1px solid ${border}; background: ${surface}; }
    .media-item img { width: 100%; max-height: 160px; object-fit: cover; display: block; }
    form { display: flex; flex-wrap: wrap; gap: 10px; padding: 18px; border-radius: 10px; background: ${surface}; border: 1px solid ${border}; }
    input { flex: 1; min-width: 180px; padding: 9px 12px; border-radius: 6px; border: 1px solid ${border}; background: ${bg}; color: ${text}; }
    footer { margin-top: 24px; padding: 18px 24px; border-top: 1px solid ${border}; background: ${surface}; font-size: 12px; }
  </style>
</head>
<body data-chroma-el="el-website">
  <div class="recon-banner">
    Partial Reconstruction from extracted HTTP metadata &amp; CSS (${escapeHtml(hostname)}) — client-side scripts disabled for isolation
  </div>
  ${navHtml}
  <main>
    <section class="hero" data-chroma-el="el-hero">
      <h1 data-chroma-el="el-headings">${heroTitle}</h1>
      <p data-chroma-el="el-body-copy">${heroBody}</p>
      <div class="btn-row">
        ${ctas.map((label, i) => `<button type="button" class="${i === 0 ? "btn-primary" : "btn-secondary"}" data-chroma-el="el-buttons">${escapeHtml(label)}</button>`).join("")}
        ${ctas.length === 0 ? `<a href="#section" class="btn-secondary" data-chroma-el="el-links">Explore Content</a>` : ""}
      </div>
    </section>
    ${cardsHtml}
    ${mediaHtml}
    ${formHtml}
  </main>
  ${footerHtml}
</body>
</html>`;

  return { html, reconstructedElementCount: elemCount };
}

/**
 * Strategy F: Visual Screenshot-Based Reconstruction when DOM/HTML extraction is
 * unavailable or blocked, while screenshot pixels or dominant visual colors exist.
 */
export function reconstructVisualScreenshotHtml(
  extraction: ExtractedWebsiteEvidence
): { html: string; elementCount: number } | null {
  const shot = extraction.visual.desktopScreenshotDataUrl;
  const pixelColors = extraction.visual.screenshotColors;
  if (!shot && pixelColors.length === 0) {
    return null;
  }

  const brandName = escapeHtml(extraction.content.title || extraction.hostname);
  const bg = extraction.visual.backgroundHex || "#FFFFFF";
  const surface = extraction.visual.surfaceHex || "#F8FAFC";
  const text = extraction.visual.primaryTextHex || "#0F172A";
  const border = "rgba(15, 23, 42, 0.14)";
  const swatches = (pixelColors.length > 0 ? pixelColors : extraction.visual.extractedColors).slice(0, 8);

  const html = `<!doctype html>
<html lang="en" data-chroma-reconstructed="visual-screenshot">
<head>
  <meta charset="utf-8" />
  <title>${brandName} — Visual Screenshot Reconstruction</title>
  <style id="chroma-render-baseline">
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      visibility: visible !important;
      opacity: 1 !important;
      min-height: 100vh;
      background-color: ${bg};
      color: ${text};
      font-family: system-ui, sans-serif;
    }
    header { padding: 14px 24px; background: ${surface}; border-bottom: 1px solid ${border}; display: flex; justify-content: space-between; align-items: center; }
    main { max-width: 980px; margin: 24px auto; padding: 0 24px; display: flex; flex-direction: column; gap: 20px; }
    .shot-frame { border-radius: 12px; border: 1px solid ${border}; background: ${surface}; padding: 14px; text-align: center; }
    .shot-frame img { max-width: 100%; max-height: 440px; border-radius: 8px; border: 1px solid ${border}; }
    .swatch-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; }
    .swatch { border-radius: 8px; border: 1px solid ${border}; background: ${surface}; padding: 10px; font-family: monospace; font-size: 11px; }
    .chip { height: 32px; border-radius: 6px; margin-bottom: 6px; border: 1px solid ${border}; }
  </style>
</head>
<body data-chroma-el="el-website">
  <header data-chroma-el="el-header">
    <strong>${brandName}</strong>
    <span style="font-size:11px;opacity:0.75;">Visual Screenshot Reconstruction (DOM/CSS limited)</span>
  </header>
  <main>
    ${
      shot
        ? `<section class="shot-frame" data-chroma-el="el-images">
            <img src="${escapeHtml(shot)}" alt="${brandName} captured screenshot" />
          </section>`
        : ""
    }
    <section class="swatch-grid" data-chroma-el="el-cards">
      ${swatches
        .map(
          (s) => `<div class="swatch"><div class="chip" style="background:${s.hex};"></div><div>${s.hex}</div></div>`
        )
        .join("")}
    </section>
  </main>
</body>
</html>`;

  return { html, elementCount: 2 + swatches.length };
}

