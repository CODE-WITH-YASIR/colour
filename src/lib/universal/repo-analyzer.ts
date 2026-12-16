import { unzipSync } from "fflate";
import { parseCssColor, toColorCoordinates } from "@/lib/color/spaces";
import type {
  AnalysisManifest,
  ExtractedColorSample,
  RepositoryContext,
} from "@/types/chroma";

const MAX_ZIP_FILES = 350;
const MAX_UNCOMPRESSED_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB zip-bomb ceiling
const MAX_TEXT_FILE_BYTES = 200 * 1024;

const IGNORED_DIRS = [
  "node_modules/",
  ".git/",
  ".next/",
  "dist/",
  "build/",
  "out/",
  "coverage/",
  "__pycache__/",
  ".venv/",
];

const TEXT_CODE_EXTS = new Set([
  "json", "ts", "tsx", "js", "jsx", "css", "scss", "html", "htm", "md", "txt", "svg", "vue", "svelte", "astro",
]);

function isSafeArchivePath(entryPath: string): boolean {
  if (!entryPath || entryPath.startsWith("/") || entryPath.startsWith("\\")) return false;
  if (entryPath.includes("..")) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  return true;
}

function shouldInspectFilePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  if (IGNORED_DIRS.some((dir) => lower.includes(dir))) return false;
  const ext = lower.split(".").pop() ?? "";
  return TEXT_CODE_EXTS.has(ext);
}

function detectStackFromFiles(files: Array<{ path: string; text: string }>): {
  framework: string;
  language: string;
  stylingApproach: string;
  dependencies: string[];
  pagesAndRoutes: string[];
  componentNames: string[];
  designSystemFiles: string[];
  tailwindColors: Record<string, string>;
  cssVariables: Record<string, string>;
  themesDetected: string[];
  colors: ExtractedColorSample[];
  copySnippets: string[];
  headings: string[];
  filesLikelyToModify: string[];
} {
  let framework = "Web Application";
  let language = "JavaScript";
  let stylingApproach = "Standard CSS";
  const dependencies: string[] = [];
  const pagesAndRoutes = new Set<string>();
  const componentNames = new Set<string>();
  const designSystemFiles = new Set<string>();
  const filesLikelyToModify = new Set<string>();
  const tailwindColors: Record<string, string> = {};
  const cssVariables: Record<string, string> = {};
  const themesDetected = new Set<string>();
  const colorCounts = new Map<string, number>();
  const copySnippets: string[] = [];
  const headings: string[] = [];

  const pkgFile = files.find((f) => f.path.endsWith("package.json"));
  if (pkgFile) {
    try {
      const pkg = JSON.parse(pkgFile.text) as {
        name?: string;
        description?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (pkg.name) headings.push(pkg.name);
      if (pkg.description) copySnippets.push(pkg.description);
      const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      dependencies.push(...Object.keys(allDeps).slice(0, 30));

      if (allDeps.next) framework = "Next.js";
      else if (allDeps["@remix-run/react"]) framework = "Remix";
      else if (allDeps.astro) framework = "Astro";
      else if (allDeps.nuxt) framework = "Nuxt";
      else if (allDeps.svelte || allDeps["@sveltejs/kit"]) framework = "SvelteKit";
      else if (allDeps.vue) framework = "Vue";
      else if (allDeps.react) framework = "React";

      if (allDeps.typescript) language = "TypeScript";
      if (allDeps.tailwindcss || allDeps["@tailwindcss/postcss"]) {
        stylingApproach = "Tailwind CSS";
      } else if (allDeps["styled-components"] || allDeps["@emotion/react"]) {
        stylingApproach = "CSS-in-JS";
      } else if (allDeps.sass) {
        stylingApproach = "SCSS / Sass";
      }
    } catch {
      // ignore malformed package.json
    }
  }

  for (const file of files) {
    const p = file.path;
    const lower = p.toLowerCase();

    if (lower.endsWith(".ts") || lower.endsWith(".tsx")) language = "TypeScript";

    if (/globals\.css|tokens|theme|tailwind\.config|variables|palette/i.test(lower)) {
      designSystemFiles.add(p);
      filesLikelyToModify.add(p);
    }
    if (/page\.(tsx|jsx|ts|js|astro|svelte|vue)$|routes\//i.test(lower)) {
      pagesAndRoutes.add(p);
      if (filesLikelyToModify.size < 12) filesLikelyToModify.add(p);
    }
    if (/components\/.*(header|nav|hero|button|card|footer|layout|theme)/i.test(lower)) {
      filesLikelyToModify.add(p);
    }

    // Extract components & headings
    const exportMatches = file.text.match(/export\s+(?:default\s+)?(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)/g) ?? [];
    for (const m of exportMatches) {
      const name = m.split(/\s+/).pop();
      if (name && componentNames.size < 35) componentNames.add(name);
    }

    if (lower.endsWith(".md")) {
      const mdHeadings = file.text.match(/^#{1,3}\s+(.+)$/gm) ?? [];
      for (const mh of mdHeadings.slice(0, 4)) {
        headings.push(mh.replace(/^#{1,3}\s+/, "").trim());
      }
      copySnippets.push(file.text.slice(0, 600));
    }

    if (lower.endsWith(".tsx") || lower.endsWith(".jsx") || lower.endsWith(".html")) {
      const hMatches = file.text.match(/<h[1-3][^>]*>([^<{]{2,120})<\/h[1-3]>/gi) ?? [];
      for (const hm of hMatches.slice(0, 5)) {
        const clean = hm.replace(/<[^>]+>/g, "").trim();
        if (clean && headings.length < 15) headings.push(clean);
      }
    }

    // Extract CSS variables & Tailwind colors
    const varRegex = /(--[a-zA-Z0-9-_]+)\s*:\s*([^;}\n]+)/g;
    let vm: RegExpExecArray | null;
    while ((vm = varRegex.exec(file.text)) !== null) {
      const varName = vm[1].trim();
      const val = vm[2].trim();
      if (parseCssColor(val) && Object.keys(cssVariables).length < 60) {
        try {
          const hex = toColorCoordinates(val).hex;
          cssVariables[varName] = hex;
          colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 4);
        } catch {
          // ignore
        }
      }
    }

    if (/dark|data-theme|prefers-color-scheme:\s*dark/i.test(file.text)) {
      themesDetected.add("Dark Theme Support");
    }
    if (/:root|data-theme=["']light/i.test(file.text)) {
      themesDetected.add("Light Theme Support");
    }

    if (/tailwind\.config/i.test(lower)) {
      const twPairRegex = /["']?([a-zA-Z0-9_-]+)["']?\s*:\s*["'](#[0-9a-fA-F]{6})["']/g;
      let twm: RegExpExecArray | null;
      while ((twm = twPairRegex.exec(file.text)) !== null && Object.keys(tailwindColors).length < 30) {
        tailwindColors[twm[1]] = twm[2].toUpperCase();
      }
    }

    for (const h of file.text.match(/#[0-9a-fA-F]{6}\b/g) ?? []) {
      const upper = h.toUpperCase();
      colorCounts.set(upper, (colorCounts.get(upper) ?? 0) + 1);
    }
  }

  const total = Array.from(colorCounts.values()).reduce((s, v) => s + v, 0) || 1;
  const colors: ExtractedColorSample[] = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([hex, count]) => {
      const coords = toColorCoordinates(hex);
      return {
        hex,
        count,
        percentage: Math.round((count / total) * 1000) / 10,
        sources: ["css-var"],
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

  return {
    framework,
    language,
    stylingApproach,
    dependencies,
    pagesAndRoutes: Array.from(pagesAndRoutes).slice(0, 25),
    componentNames: Array.from(componentNames).slice(0, 30),
    designSystemFiles: Array.from(designSystemFiles).slice(0, 15),
    tailwindColors,
    cssVariables,
    themesDetected: Array.from(themesDetected),
    colors,
    copySnippets,
    headings: Array.from(new Set(headings)).slice(0, 14),
    filesLikelyToModify: Array.from(filesLikelyToModify).slice(0, 15),
  };
}

export function buildRepositoryPreviewHtml(
  repo: RepositoryContext,
  colors: ExtractedColorSample[],
  headings: string[]
): string {
  const bg = colors.find((c) => c.inferredRole === "background")?.hex ?? "#FAFAFB";
  const surface = colors.find((c) => c.inferredRole === "surface")?.hex ?? "#FFFFFF";
  const text = colors.find((c) => c.inferredRole === "text")?.hex ?? "#0F172A";
  const accent = colors.find((c) => c.oklch.c >= 0.06)?.hex ?? "#2563EB";
  const headline = headings[0] ?? `${repo.sourceLabel} (${repo.framework})`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${repo.sourceLabel} — Reconstructed Repository Preview</title>
  <style>
    * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
    body { margin: 0; background: ${bg}; color: ${text}; line-height: 1.6; }
    header { background: ${surface}; border-bottom: 1px solid rgba(15,23,42,0.1); padding: 16px 32px; display: flex; justify-content: space-between; align-items: center; }
    nav a { margin: 0 10px; color: ${text}; text-decoration: none; font-size: 13px; font-weight: 500; }
    .btn { background: ${accent}; color: #FFFFFF; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; }
    .hero { max-width: 920px; margin: 40px auto; padding: 0 24px; }
    .grid { max-width: 920px; margin: 24px auto 48px; padding: 0 24px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
    .card { background: ${surface}; border: 1px solid rgba(15,23,42,0.1); border-radius: 12px; padding: 20px; }
    footer { border-top: 1px solid rgba(15,23,42,0.1); padding: 20px 32px; font-size: 12px; background: ${surface}; }
  </style>
</head>
<body>
  <header>
    <strong>${repo.sourceLabel}</strong>
    <nav>
      ${repo.pagesAndRoutes.slice(0, 4).map((r) => `<a href="#route">${r.split("/").slice(-2).join("/")}</a>`).join("") || '<a href="#overview">Overview</a><a href="#components">Components</a>'}
    </nav>
    <button class="btn">Primary Action</button>
  </header>
  <main>
    <section class="hero">
      <small>Reconstructed Source Preview • ${repo.framework} / ${repo.stylingApproach}</small>
      <h1>${headline}</h1>
      <p>Extracted ${repo.componentNames.length} UI components, ${Object.keys(repo.tailwindColors).length} Tailwind colors, and ${repo.designSystemFiles.length} design system files.</p>
      <div style="margin-top:18px;display:flex;gap:12px;">
        <button class="btn">Explore Product</button>
      </div>
    </section>
    <section class="grid">
      ${(repo.componentNames.slice(0, 3).length > 0 ? repo.componentNames.slice(0, 3) : ["PrimaryModule", "CardSurface", "ActionControls"])
        .map(
          (comp) => `<article class="card"><h3>${comp}</h3><p>Reconstructed component surface reflecting ${repo.framework} token mapping.</p></article>`
        )
        .join("")}
    </section>
  </main>
  <footer>${repo.sourceLabel} • ${repo.language} • ${repo.stylingApproach}</footer>
</body>
</html>`;
}

/**
 * Safely inspects a ZIP repository archive in memory with strict path-traversal
 * and zip-bomb safeguards. Never executes uploaded code.
 */
export function analyzeZipRepository(
  fileName: string,
  zipBuffer: Buffer
): {
  repo: RepositoryContext;
  manifest: AnalysisManifest;
  colors: ExtractedColorSample[];
  cssVariables: Record<string, string>;
  headings: string[];
  copyText: string;
  previewHtml: string;
} {
  const skippedFiles: AnalysisManifest["skippedFiles"] = [];
  const unsupportedFormats: AnalysisManifest["unsupportedFormats"] = [];
  const limitations: string[] = [
    "Repository preview is a safe static reconstruction from extracted design tokens and components (untrusted repo scripts are never executed).",
  ];

  let uncompressedTotal = 0;
  let inspectedCount = 0;
  const parsedFiles: Array<{ path: string; text: string }> = [];

  const entries = unzipSync(new Uint8Array(zipBuffer), {
    filter: (file) => {
      inspectedCount += 1;
      if (inspectedCount > MAX_ZIP_FILES) {
        skippedFiles.push({ path: file.name, reason: `Exceeded ${MAX_ZIP_FILES}-file inspection batch cap` });
        return false;
      }
      if (!isSafeArchivePath(file.name)) {
        skippedFiles.push({ path: file.name, reason: "Rejected unsafe path traversal entry" });
        return false;
      }
      if (file.originalSize > MAX_TEXT_FILE_BYTES) {
        skippedFiles.push({ path: file.name, reason: "Skipped large/binary file (>200 KB)" });
        return false;
      }
      if (uncompressedTotal + file.originalSize > MAX_UNCOMPRESSED_ZIP_BYTES) {
        skippedFiles.push({ path: file.name, reason: "Archive uncompressed limit (25 MB) reached" });
        return false;
      }
      if (!shouldInspectFilePath(file.name)) {
        return false;
      }
      uncompressedTotal += file.originalSize;
      return true;
    },
  });

  for (const [entryPath, bytes] of Object.entries(entries)) {
    if (!bytes || bytes.length === 0) continue;
    parsedFiles.push({
      path: entryPath,
      text: Buffer.from(bytes).toString("utf8"),
    });
  }

  const stack = detectStackFromFiles(parsedFiles);
  const repo: RepositoryContext = {
    sourceLabel: fileName.replace(/\.zip$/i, ""),
    framework: stack.framework,
    language: stack.language,
    stylingApproach: stack.stylingApproach,
    pagesAndRoutes: stack.pagesAndRoutes,
    componentNames: stack.componentNames,
    designSystemFiles: stack.designSystemFiles,
    dependencies: stack.dependencies,
    tailwindColors: stack.tailwindColors,
    themesDetected: stack.themesDetected,
    filesLikelyToModify: stack.filesLikelyToModify,
  };

  return {
    repo,
    manifest: {
      sourcesAnalyzed: [
        {
          kind: "zip-repository",
          name: fileName,
          details: `Inspected ${parsedFiles.length} code/design files (${stack.framework}, ${stack.stylingApproach})`,
        },
      ],
      skippedFiles: skippedFiles.slice(0, 40),
      unsupportedFormats,
      limitations,
      totalFilesInspected: parsedFiles.length,
    },
    colors: stack.colors,
    cssVariables: stack.cssVariables,
    headings: stack.headings,
    copyText: stack.copySnippets.join(" ").slice(0, 3500),
    previewHtml: buildRepositoryPreviewHtml(repo, stack.colors, stack.headings),
  };
}

/**
 * Fetches and inspects a public GitHub repository (`https://github.com/owner/repo`)
 * via GitHub's public REST API within strict batch/size limits. Never executes code.
 */
export async function analyzePublicGithubRepo(repoUrl: string): Promise<{
  repo: RepositoryContext;
  manifest: AnalysisManifest;
  colors: ExtractedColorSample[];
  cssVariables: Record<string, string>;
  headings: string[];
  copyText: string;
  previewHtml: string;
}> {
  const match = repoUrl
    .trim()
    .match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git|\/.*)?$/i);
  if (!match) {
    throw new Error("Invalid public GitHub repository URL (expected https://github.com/owner/repo).");
  }
  const owner = match[1];
  const repoName = match[2];
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ChromaIntelligence/2.0",
  };

  const repoMetaRes = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!repoMetaRes.ok) {
    throw new Error(`Could not access GitHub repository (${repoMetaRes.status}). Ensure it is public.`);
  }
  const repoMeta = (await repoMetaRes.json()) as {
    default_branch?: string;
    description?: string;
    language?: string;
  };
  const branch = repoMeta.default_branch || "main";

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers, signal: AbortSignal.timeout(12_000) }
  );
  if (!treeRes.ok) {
    throw new Error(`Could not list repository tree (${treeRes.status}).`);
  }
  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number }>;
  };

  const candidates = (treeData.tree ?? [])
    .filter((item) => item.type === "blob" && shouldInspectFilePath(item.path) && (item.size ?? 0) < MAX_TEXT_FILE_BYTES)
    .sort((a, b) => {
      const priority = (p: string) =>
        /package\.json$|globals\.css|tailwind\.config|tokens|theme/i.test(p)
          ? 0
          : /layout\.|page\.|app\./i.test(p)
            ? 1
            : /components\//i.test(p)
              ? 2
              : 3;
      return priority(a.path) - priority(b.path);
    });

  const batch = candidates.slice(0, 35);
  const skippedFiles = candidates.slice(35, 60).map((c) => ({
    path: c.path,
    reason: "Skipped beyond 35-file GitHub API inspection batch cap",
  }));

  const fetchedFiles: Array<{ path: string; text: string }> = [];
  let totalChars = 0;

  await Promise.all(
    batch.map(async (item) => {
      if (totalChars > 1_200_000) return;
      try {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/${encodeURIComponent(branch)}/${item.path}`;
        const r = await fetch(rawUrl, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return;
        const txt = (await r.text()).slice(0, MAX_TEXT_FILE_BYTES);
        totalChars += txt.length;
        fetchedFiles.push({ path: item.path, text: txt });
      } catch {
        // skip individual file failure
      }
    })
  );

  const stack = detectStackFromFiles(fetchedFiles);
  if (repoMeta.description && !stack.copySnippets.includes(repoMeta.description)) {
    stack.copySnippets.unshift(repoMeta.description);
  }

  const repo: RepositoryContext = {
    sourceLabel: `${owner}/${repoName}`,
    repoUrl: `https://github.com/${owner}/${repoName}`,
    framework: stack.framework,
    language: stack.language || repoMeta.language || "TypeScript",
    stylingApproach: stack.stylingApproach,
    pagesAndRoutes: stack.pagesAndRoutes,
    componentNames: stack.componentNames,
    designSystemFiles: stack.designSystemFiles,
    dependencies: stack.dependencies,
    tailwindColors: stack.tailwindColors,
    themesDetected: stack.themesDetected,
    filesLikelyToModify: stack.filesLikelyToModify,
  };

  return {
    repo,
    manifest: {
      sourcesAnalyzed: [
        {
          kind: "github-repository",
          name: `${owner}/${repoName}`,
          details: `Inspected ${fetchedFiles.length} key design & source files on branch "${branch}"`,
        },
      ],
      skippedFiles,
      unsupportedFormats: [],
      limitations: [
        "Repository preview is a static design reconstruction from extracted components and CSS/Tailwind tokens (code is never executed).",
      ],
      totalFilesInspected: fetchedFiles.length,
    },
    colors: stack.colors,
    cssVariables: stack.cssVariables,
    headings: stack.headings,
    copyText: stack.copySnippets.join(" ").slice(0, 3500),
    previewHtml: buildRepositoryPreviewHtml(repo, stack.colors, stack.headings),
  };
}
