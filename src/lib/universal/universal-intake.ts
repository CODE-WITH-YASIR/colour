import * as cheerio from "cheerio";
import { buildDiscoveredElementTree } from "@/lib/analyzer/element-tree";
import {
  extractWebsiteEvidenceDetailed,
  type WebsiteCaptureOutcome,
} from "@/lib/analyzer/website-analyzer";
import { parseUploadedFile, type ParsedFileArtifact } from "./file-parsers";
import { analyzePublicGithubRepo, analyzeZipRepository } from "./repo-analyzer";
import type {
  AnalysisManifest,
  ExtractedColorSample,
  ExtractedWebsiteEvidence,
  InputSourceKind,
  RepositoryContext,
} from "@/types/chroma";

export interface UniversalUploadedFile {
  name: string;
  buffer: Buffer;
}

export interface UniversalInputRequest {
  websiteUrl?: string;
  githubUrl?: string;
  files?: UniversalUploadedFile[];
  signal?: AbortSignal;
}

function buildSynthesizedPreviewHtml(params: {
  title: string;
  subtitle: string;
  colors: ExtractedColorSample[];
  imageDataUrl?: string;
  svgMarkup?: string;
  isImageSimulation?: boolean;
}): string {
  const bg = params.colors.find((c) => c.inferredRole === "background")?.hex ?? "#FAFAFB";
  const surface = params.colors.find((c) => c.inferredRole === "surface")?.hex ?? "#FFFFFF";
  const text = params.colors.find((c) => c.inferredRole === "text")?.hex ?? "#0F172A";
  const accent = params.colors.find((c) => c.oklch.c >= 0.06)?.hex ?? "#2563EB";

  const mediaBlock = params.svgMarkup
    ? `<div style="margin:24px 0;padding:24px;border-radius:12px;background:${surface};border:1px solid rgba(15,23,42,0.1);display:flex;justify-content:center;">${params.svgMarkup}</div>`
    : params.imageDataUrl
      ? `<div style="margin:24px 0;padding:16px;border-radius:12px;background:${surface};border:1px solid rgba(15,23,42,0.1);text-align:center;"><img src="${params.imageDataUrl}" alt="Uploaded visual asset" style="max-width:100%;max-height:300px;border-radius:8px;object-fit:contain;" /><p style="font-size:11px;margin-top:8px;opacity:0.7;">${params.isImageSimulation ? "Image recolor simulation framing — original raster pixels preserved" : "Uploaded reference asset"}</p></div>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${params.title}</title>
  <style>
    * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
    body { margin: 0; background: ${bg}; color: ${text}; line-height: 1.6; }
    header { background: ${surface}; border-bottom: 1px solid rgba(15,23,42,0.1); padding: 16px 32px; display: flex; justify-content: space-between; align-items: center; }
    .btn { background: ${accent}; color: #FFFFFF; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; }
    main { max-width: 900px; margin: 36px auto; padding: 0 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 24px; }
    .card { background: ${surface}; border: 1px solid rgba(15,23,42,0.1); border-radius: 12px; padding: 20px; }
    footer { margin-top: 40px; padding: 20px 32px; border-top: 1px solid rgba(15,23,42,0.1); background: ${surface}; font-size: 12px; }
  </style>
</head>
<body>
  <header>
    <strong>${params.title}</strong>
    <button class="btn">Primary Action</button>
  </header>
  <main>
    <section>
      <h1>${params.title}</h1>
      <p>${params.subtitle}</p>
      ${mediaBlock}
      <button class="btn">Explore System</button>
    </section>
    <section class="grid">
      <article class="card"><h3>Surface Hierarchy</h3><p>Card and elevated container balance derived from input context.</p></article>
      <article class="card"><h3>Typography & Contrast</h3><p>Verified foreground/background readability across breakpoints.</p></article>
      <article class="card"><h3>Interactive States</h3><p>Primary CTA, hover, focus ring, and semantic status tokens.</p></article>
    </section>
  </main>
  <footer>CHROMA Universal Design Synthesis</footer>
</body>
</html>`;
}

/**
 * Unifies Website URLs, Public GitHub Repos, ZIP Repositories, Images, SVGs,
 * PDFs, Code, and Combined Multi-Inputs into a single evidence & manifest bundle.
 */
export async function processUniversalInputs(req: UniversalInputRequest): Promise<{
  inputKind: InputSourceKind;
  extraction: ExtractedWebsiteEvidence;
  rawHtml: string;
  manifest: AnalysisManifest;
  repositoryContext?: RepositoryContext;
  websiteCaptureMeta?: WebsiteCaptureOutcome;
}> {
  const manifest: AnalysisManifest = {
    sourcesAnalyzed: [],
    skippedFiles: [],
    unsupportedFormats: [],
    limitations: [],
    totalFilesInspected: 0,
  };

  let baseExtraction: ExtractedWebsiteEvidence | null = null;
  let websiteCaptureMeta: WebsiteCaptureOutcome | undefined;
  let rawHtml = "";
  let repositoryContext: RepositoryContext | undefined;

  const extraColors: ExtractedColorSample[] = [];
  const extraLogoColors: ExtractedColorSample[] = [];
  const extraCssVars: Record<string, string> = {};
  const extraHeadings: string[] = [];
  const extraTextParts: string[] = [];
  const parsedArtifacts: ParsedFileArtifact[] = [];

  // 1. Website URL
  if (req.websiteUrl && req.websiteUrl.trim()) {
    const siteRes = await extractWebsiteEvidenceDetailed(req.websiteUrl.trim(), {
      signal: req.signal,
    });
    websiteCaptureMeta = siteRes;
    baseExtraction = siteRes.extraction;
    rawHtml = siteRes.rawHtml;
    manifest.sourcesAnalyzed.push({
      kind: "website",
      name: siteRes.extraction.hostname,
      details: `${siteRes.strategyUsed} (${siteRes.extraction.status})`,
    });
    if (siteRes.extraction.status !== "success") {
      manifest.limitations.push(siteRes.extraction.statusMessage);
    }
  }

  // 2. Public GitHub Repository URL
  if (req.githubUrl && req.githubUrl.trim()) {
    const gh = await analyzePublicGithubRepo(req.githubUrl.trim());
    repositoryContext = gh.repo;
    manifest.sourcesAnalyzed.push(...gh.manifest.sourcesAnalyzed);
    manifest.skippedFiles.push(...gh.manifest.skippedFiles);
    manifest.limitations.push(...gh.manifest.limitations);
    manifest.totalFilesInspected += gh.manifest.totalFilesInspected;
    extraColors.push(...gh.colors);
    Object.assign(extraCssVars, gh.cssVariables);
    extraHeadings.push(...gh.headings);
    extraTextParts.push(gh.copyText);
    if (!rawHtml) rawHtml = gh.previewHtml;
  }

  // 3. Uploaded Files & ZIP Archives
  for (const file of req.files ?? []) {
    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
    if (ext === "zip") {
      const zipRes = analyzeZipRepository(file.name, file.buffer);
      repositoryContext = repositoryContext ?? zipRes.repo;
      manifest.sourcesAnalyzed.push(...zipRes.manifest.sourcesAnalyzed);
      manifest.skippedFiles.push(...zipRes.manifest.skippedFiles);
      manifest.limitations.push(...zipRes.manifest.limitations);
      manifest.totalFilesInspected += zipRes.manifest.totalFilesInspected;
      extraColors.push(...zipRes.colors);
      Object.assign(extraCssVars, zipRes.cssVariables);
      extraHeadings.push(...zipRes.headings);
      extraTextParts.push(zipRes.copyText);
      if (!rawHtml) rawHtml = zipRes.previewHtml;
      continue;
    }

    const parsed = parseUploadedFile(file.name, file.buffer);
    manifest.totalFilesInspected += 1;
    if (parsed.kind === "unsupported") {
      manifest.unsupportedFormats.push({
        name: file.name,
        explanation: parsed.limitations[0] ?? "Unsupported file format",
      });
      continue;
    }

    parsedArtifacts.push(parsed);
    manifest.sourcesAnalyzed.push({
      kind: parsed.kind,
      name: parsed.fileName,
      details: `${parsed.extension.toUpperCase()} (${Math.round(parsed.sizeBytes / 1024)} KB, ${parsed.colors.length} colors)`,
    });
    manifest.limitations.push(...parsed.limitations);

    if (parsed.kind === "svg" || /logo/i.test(parsed.fileName)) {
      extraLogoColors.push(...parsed.colors);
    } else {
      extraColors.push(...parsed.colors);
    }
    Object.assign(extraCssVars, parsed.cssVariables);
    extraHeadings.push(...parsed.headings);
    if (parsed.extractedText) extraTextParts.push(parsed.extractedText);
    if (!rawHtml && parsed.htmlPreview) rawHtml = parsed.htmlPreview;
  }

  // Determine input kind
  const sourceTypes = new Set(manifest.sourcesAnalyzed.map((s) => s.kind));
  const inputKind: InputSourceKind =
    sourceTypes.size > 1
      ? "combined"
      : sourceTypes.has("website")
        ? "website"
        : sourceTypes.has("github-repository")
          ? "github"
          : sourceTypes.has("zip-repository")
            ? "zip"
            : sourceTypes.has("svg")
              ? "svg"
              : sourceTypes.has("pdf")
                ? "pdf"
                : sourceTypes.has("image")
                  ? "image"
                  : sourceTypes.has("code")
                    ? "code"
                    : "document";

  if (baseExtraction) {
    // Merge supplementary files/repo/logo evidence into website extraction
    const mergedColors = [...baseExtraction.visual.extractedColors, ...extraColors].slice(0, 18);
    const mergedLogoColors = [...(baseExtraction.visual.logoColors ?? []), ...extraLogoColors];
    baseExtraction = {
      ...baseExtraction,
      content: {
        ...baseExtraction.content,
        headings: Array.from(new Set([...baseExtraction.content.headings, ...extraHeadings])).slice(0, 16),
        textExcerpt: `${baseExtraction.content.textExcerpt} ${extraTextParts.join(" ")}`.trim().slice(0, 3200),
      },
      visual: {
        ...baseExtraction.visual,
        extractedColors: mergedColors,
        logoColors: mergedLogoColors,
        cssVariables: { ...baseExtraction.visual.cssVariables, ...extraCssVars },
      },
    };
    baseExtraction.elementTree = buildDiscoveredElementTree(rawHtml, baseExtraction);

    return {
      inputKind,
      extraction: baseExtraction,
      rawHtml,
      manifest,
      repositoryContext,
      websiteCaptureMeta,
    };
  }

  // Build synthesized ExtractedWebsiteEvidence from non-URL inputs (Repo / Files)
  const allExtracted = [...extraLogoColors, ...extraColors];
  const bgHex = allExtracted.find((c) => c.inferredRole === "background")?.hex ?? "#FAFAFB";
  const surfaceHex = allExtracted.find((c) => c.inferredRole === "surface")?.hex ?? "#FFFFFF";
  const textHex = allExtracted.find((c) => c.inferredRole === "text")?.hex ?? "#0F172A";
  const accentHexes = allExtracted
    .filter((c) => c.oklch.c >= 0.06)
    .map((c) => c.hex)
    .slice(0, 5);

  const primaryLabel =
    repositoryContext?.sourceLabel ??
    parsedArtifacts[0]?.fileName ??
    "Uploaded Project";

  const firstMedia = parsedArtifacts.find((p) => p.imageDataUrl || p.svgMarkup);
  if (!rawHtml) {
    rawHtml = buildSynthesizedPreviewHtml({
      title: primaryLabel,
      subtitle:
        extraTextParts[0]?.slice(0, 220) ||
        `Design engineering synthesis from ${manifest.sourcesAnalyzed.map((s) => s.name).join(", ")}.`,
      colors: allExtracted,
      imageDataUrl: firstMedia?.imageDataUrl,
      svgMarkup: firstMedia?.svgMarkup,
      isImageSimulation: firstMedia?.kind === "image",
    });
  }

  let htmlStats: Partial<ExtractedWebsiteEvidence["structure"]> | undefined;
  if (rawHtml && rawHtml.trim().startsWith("<")) {
    try {
      const $html = cheerio.load(rawHtml);
      htmlStats = {
        domNodes: $html("*").length,
        sectionsCount: Math.max(1, $html("section, main > div").length),
        hasHeader: $html("header").length > 0,
        hasNav: $html("nav").length > 0,
        hasHero: $html("h1").length > 0,
        hasFooter: $html("footer").length > 0,
        navLinksCount: $html("nav a").length,
        buttonCount: $html('button, [role="button"], input[type="submit"], a[class*="btn"], a[class*="cta"]').length,
        formCount: $html("form").length,
        cardCount: $html('[class*="card"], article, [class*="product-card"]').length,
        imageCount: $html("img").length,
        svgCount: $html("svg").length,
        ecommerce: {
          hasAnnouncementBar:
            $html('[class*="announcement"], [class*="promo-bar"], [id*="announcement"]').length > 0,
          searchBarCount: $html('input[type="search"], [role="search"], form[action*="search"]').length,
          productCardCount: $html('[class*="product-card"], [class*="product-item"], [data-product-id]').length,
          priceCount: $html('[class*="price"], [itemprop="price"], data[value]').length,
          ratingCount: $html('[class*="rating"], [class*="stars"], [aria-label*="out of 5"]').length,
          discountBadgeCount: $html('[class*="discount"], [class*="sale-badge"], [class*="badge-sale"]').length,
          addToCartCount: $html("button, a").filter((_, el) =>
            /add to cart|buy now|add to bag/i.test($html(el).text())
          ).length,
        },
      };
    } catch {
      htmlStats = undefined;
    }
  }

  const synthExtraction: ExtractedWebsiteEvidence = {
    url: repositoryContext?.repoUrl ?? `upload://${primaryLabel}`,
    finalUrl: repositoryContext?.repoUrl ?? `upload://${primaryLabel}`,
    hostname: primaryLabel,
    analyzedAt: new Date().toISOString(),
    status: manifest.sourcesAnalyzed.length > 0 ? "success" : "error",
    statusMessage:
      manifest.sourcesAnalyzed.length > 0
        ? `Analyzed ${manifest.sourcesAnalyzed.length} source(s) across ${manifest.totalFilesInspected} inspected file(s).`
        : "No supported inputs could be parsed.",
    captureMethod: "http-fallback",
    structure: {
      domNodes: htmlStats?.domNodes ?? Math.max(48, (repositoryContext?.componentNames.length ?? 4) * 12),
      sectionsCount: htmlStats?.sectionsCount ?? 3,
      hasHeader: htmlStats?.hasHeader ?? true,
      hasNav: htmlStats?.hasNav ?? (repositoryContext?.pagesAndRoutes.length ?? 0) > 0,
      hasHero: htmlStats?.hasHero ?? true,
      hasFooter: htmlStats?.hasFooter ?? true,
      navLinksCount: htmlStats?.navLinksCount ?? repositoryContext?.pagesAndRoutes.length ?? 2,
      buttonCount: htmlStats?.buttonCount ?? 3,
      formCount: htmlStats?.formCount ?? 0,
      cardCount: htmlStats?.cardCount ?? Math.max(2, repositoryContext?.componentNames.length ?? 2),
      imageCount: htmlStats?.imageCount ?? parsedArtifacts.filter((p) => p.kind === "image").length,
      svgCount: htmlStats?.svgCount ?? parsedArtifacts.filter((p) => p.kind === "svg").length,
      responsiveViewportChecked: false,
      mobileOverflowDetected: false,
      ecommerce: htmlStats?.ecommerce,
    },
    content: {
      title: primaryLabel,
      metaDescription: extraTextParts.join(" ").slice(0, 320),
      ogSiteName: primaryLabel,
      headings: extraHeadings.length > 0 ? extraHeadings.slice(0, 12) : [primaryLabel],
      ctaLabels: ["Primary Action", "Explore System"],
      textExcerpt: extraTextParts.join(" ").slice(0, 3200),
      language: "en",
    },
    visual: {
      dominantTheme: "light",
      backgroundHex: bgHex,
      surfaceHex,
      primaryTextHex: textHex,
      accentHexes,
      extractedColors: allExtracted.slice(0, 16),
      screenshotColors: parsedArtifacts.filter((p) => p.kind === "image").flatMap((p) => p.colors),
      uiDesignColors: allExtracted.filter((c) => c.inferredRole !== "image-tone"),
      imageDominantColors: allExtracted.filter((c) => c.inferredRole === "image-tone"),
      logoColors: extraLogoColors,
      gradients: [],
      borders: [],
      shadowsCount: 0,
      fonts:
        repositoryContext || parsedArtifacts.some((p) => p.kind === "code")
          ? [{ family: "System UI", usage: "body", sampleSizePx: 16 }]
          : [],
      cssVariables: extraCssVars,
      stylesheetsCount: parsedArtifacts.filter((p) => p.extension === "css" || p.extension === "scss").length,
    },
  };

  synthExtraction.elementTree = buildDiscoveredElementTree(rawHtml, synthExtraction);

  return {
    inputKind,
    extraction: synthExtraction,
    rawHtml,
    manifest,
    repositoryContext,
  };
}
