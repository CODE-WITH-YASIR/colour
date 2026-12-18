import { formatHslCss, formatOklchCss, formatRgbCss, toColorCoordinates } from "@/lib/color/spaces";
import {
  exportCssVariables,
  exportDesignTokensJson,
  exportScssVariables,
  exportTailwindConfig,
} from "@/lib/export/exporters";
import type {
  CustomTokenEntry,
  ElementOverride,
  ElementStyleProps,
  RecommendedPalette,
  SemanticRoleKey,
  SemanticTokenSet,
  WebsiteAnalysisResult,
} from "@/types/chroma";

export interface GeneratedCodeFile {
  path: string;
  language: "css" | "typescript" | "scss" | "json" | "markdown";
  title: string;
  description: string;
  content: string;
}

export interface GeneratedCodePackage {
  frameworkDetected: string;
  stylingDetected: string;
  isRepositoryGrounded: boolean;
  assumptions: string[];
  versionLabel: string;
  paletteName: string;
  files: GeneratedCodeFile[];
}

export interface CodeGeneratorBuildParams {
  analysis: WebsiteAnalysisResult;
  palette: RecommendedPalette;
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  elementOverrides: Record<string, ElementOverride>;
  versionLabel?: string;
}

function buildEffectivePaletteSnapshot(
  palette: RecommendedPalette,
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>
): RecommendedPalette {
  const nextTokens: SemanticTokenSet = { ...palette.tokens };
  for (const [roleKey, hex] of Object.entries(tokenOverrides) as Array<
    [SemanticRoleKey, string | undefined]
  >) {
    if (!hex) continue;
    try {
      nextTokens[roleKey] = toColorCoordinates(hex);
    } catch {
      // Preserve valid coordinate if override string cannot be parsed
    }
  }
  return {
    ...palette,
    tokens: nextTokens,
  };
}

function sanitizeExportCssValue(val: string | number | undefined): string {
  if (val === undefined || val === null) return "";
  return String(val)
    .replace(/<\/style/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/[;{}]/g, " ")
    .trim();
}

function collectExportStyleDeclarations(props: ElementStyleProps): string[] {
  const decls: string[] = [];
  if (props.background) decls.push(`  background-color: ${sanitizeExportCssValue(props.background)};`);
  if (props.text) decls.push(`  color: ${sanitizeExportCssValue(props.text)};`);
  if (props.border) decls.push(`  border-color: ${sanitizeExportCssValue(props.border)};`);
  if (props.gradient) decls.push(`  background-image: ${sanitizeExportCssValue(props.gradient)};`);
  if (typeof props.opacity === "number") decls.push(`  opacity: ${props.opacity};`);
  if (props.fontFamily) decls.push(`  font-family: ${sanitizeExportCssValue(props.fontFamily)};`);
  if (props.fontSize) decls.push(`  font-size: ${sanitizeExportCssValue(props.fontSize)};`);
  if (props.fontWeight) decls.push(`  font-weight: ${sanitizeExportCssValue(props.fontWeight)};`);
  if (props.lineHeight) decls.push(`  line-height: ${sanitizeExportCssValue(props.lineHeight)};`);
  if (props.letterSpacing) decls.push(`  letter-spacing: ${sanitizeExportCssValue(props.letterSpacing)};`);
  if (props.textAlign) decls.push(`  text-align: ${sanitizeExportCssValue(props.textAlign)};`);
  if (props.textDecoration) decls.push(`  text-decoration: ${sanitizeExportCssValue(props.textDecoration)};`);
  if (props.width) decls.push(`  width: ${sanitizeExportCssValue(props.width)};`);
  if (props.height) decls.push(`  height: ${sanitizeExportCssValue(props.height)};`);
  if (props.padding) decls.push(`  padding: ${sanitizeExportCssValue(props.padding)};`);
  if (props.margin) decls.push(`  margin: ${sanitizeExportCssValue(props.margin)};`);
  if (props.gap) decls.push(`  gap: ${sanitizeExportCssValue(props.gap)};`);
  if (props.display) decls.push(`  display: ${sanitizeExportCssValue(props.display)};`);
  if (props.justifyContent) decls.push(`  justify-content: ${sanitizeExportCssValue(props.justifyContent)};`);
  if (props.alignItems) decls.push(`  align-items: ${sanitizeExportCssValue(props.alignItems)};`);
  if (props.position) decls.push(`  position: ${sanitizeExportCssValue(props.position)};`);
  if (props.borderRadius) decls.push(`  border-radius: ${sanitizeExportCssValue(props.borderRadius)};`);
  if (props.boxShadow) decls.push(`  box-shadow: ${sanitizeExportCssValue(props.boxShadow)};`);
  if (props.filter) decls.push(`  filter: ${sanitizeExportCssValue(props.filter)};`);
  if (props.objectFit) decls.push(`  object-fit: ${sanitizeExportCssValue(props.objectFit)};`);
  if (props.transitionDuration) {
    decls.push(`  transition-duration: ${sanitizeExportCssValue(props.transitionDuration)};`);
  }
  if (props.transitionTiming) {
    decls.push(`  transition-timing-function: ${sanitizeExportCssValue(props.transitionTiming)};`);
  }
  if (props.animationDuration) {
    decls.push(`  animation-duration: ${sanitizeExportCssValue(props.animationDuration)};`);
  }
  if (props.animationDelay) {
    decls.push(`  animation-delay: ${sanitizeExportCssValue(props.animationDelay)};`);
  }
  return decls;
}

function buildElementOverrideCss(elementOverrides: Record<string, ElementOverride>): string {
  const entries = Object.values(elementOverrides);
  if (entries.length === 0) return "";

  const rules: string[] = [];
  const tabletRules: string[] = [];
  const mobileRules: string[] = [];

  for (const el of entries) {
    const decls = collectExportStyleDeclarations(el);
    if (el.hidden) decls.push("  display: none;");
    if (decls.length > 0) {
      rules.push(`${el.selector} {\n${decls.join("\n")}\n}`);
    }
    if (el.hover) {
      rules.push(`${el.selector}:hover {\n  background-color: ${sanitizeExportCssValue(el.hover)};\n}`);
    }
    if (el.focus) {
      rules.push(
        `${el.selector}:focus-visible {\n  outline: 2px solid ${sanitizeExportCssValue(el.focus)};\n  outline-offset: 2px;\n}`
      );
    }
    if (el.tablet) {
      const tDecls = collectExportStyleDeclarations(el.tablet);
      if (tDecls.length > 0) tabletRules.push(`  ${el.selector} {\n  ${tDecls.join("\n  ")}\n  }`);
    }
    if (el.mobile) {
      const mDecls = collectExportStyleDeclarations(el.mobile);
      if (mDecls.length > 0) mobileRules.push(`  ${el.selector} {\n  ${mDecls.join("\n  ")}\n  }`);
    }
  }

  if (tabletRules.length > 0) {
    rules.push(`@media (max-width: 1024px) {\n${tabletRules.join("\n")}\n}`);
  }
  if (mobileRules.length > 0) {
    rules.push(`@media (max-width: 640px) {\n${mobileRules.join("\n")}\n}`);
  }

  if (rules.length === 0) return "";
  return `\n/* Studio Component-Level Color, Typography, Layout, Motion & Responsive Overrides */\n${rules.join("\n\n")}\n`;
}

function buildReactThemeModule(
  palette: RecommendedPalette,
  customTokens: CustomTokenEntry[],
  elementOverrides: Record<string, ElementOverride>
): string {
  const light = palette.themePolarity === "light" ? palette.tokens : palette.counterpartTokens;
  const dark = palette.themePolarity === "dark" ? palette.tokens : palette.counterpartTokens;

  const serializeSet = (set: SemanticTokenSet) =>
    Object.fromEntries(
      (Object.keys(set) as SemanticRoleKey[]).map((k) => [
        k,
        {
          hex: set[k].hex,
          rgb: formatRgbCss(set[k].rgb),
          hsl: formatHslCss(set[k].hsl),
          oklch: formatOklchCss(set[k].oklch),
        },
      ])
    );

  const customObj = Object.fromEntries(
    customTokens.map((ct) => [ct.name.replace(/^--/, ""), ct.hex])
  );

  return `// Auto-generated by CHROMA INTELLIGENCE — Single-Source-of-Truth Theme Tokens
export type ChromaPolarity = "light" | "dark";

export const CHROMA_THEME = {
  directionName: ${JSON.stringify(palette.name)},
  harmony: ${JSON.stringify(palette.harmony)},
  defaultPolarity: ${JSON.stringify(palette.themePolarity)} as ChromaPolarity,
  light: ${JSON.stringify(serializeSet(light), null, 2)},
  dark: ${JSON.stringify(serializeSet(dark), null, 2)},
  charts: ${JSON.stringify(palette.extendedTokens?.charts ?? [], null, 2)},
  customTokens: ${JSON.stringify(customObj, null, 2)},
  elementOverrides: ${JSON.stringify(Object.values(elementOverrides), null, 2)},
} as const;

export function applyChromaCssVariables(
  polarity: ChromaPolarity = CHROMA_THEME.defaultPolarity,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): void {
  if (!root) return;
  const active = CHROMA_THEME[polarity];
  root.setAttribute("data-theme", polarity);
  root.style.setProperty("--color-primary", active.primary.hex);
  root.style.setProperty("--color-secondary", active.secondary.hex);
  root.style.setProperty("--color-accent", active.accent.hex);
  root.style.setProperty("--color-background", active.background.hex);
  root.style.setProperty("--color-surface", active.surface.hex);
  root.style.setProperty("--color-surface-elevated", active.elevatedSurface.hex);
  root.style.setProperty("--color-text-heading", active.headingText.hex);
  root.style.setProperty("--color-text-primary", active.bodyText.hex);
  root.style.setProperty("--color-text-secondary", active.mutedText.hex);
  root.style.setProperty("--color-border", active.border.hex);
  root.style.setProperty("--color-cta", active.cta.hex);
  root.style.setProperty("--color-cta-hover", active.ctaHover.hex);
  root.style.setProperty("--color-cta-text", active.ctaText.hex);
  root.style.setProperty("--color-focus", active.focusRing.hex);
  root.style.setProperty("--color-success", active.success.hex);
  root.style.setProperty("--color-warning", active.warning.hex);
  root.style.setProperty("--color-error", active.error.hex);
}
`;
}

function buildReactThemeProvider(isNextJs: boolean): string {
  const directive = isNextJs ? '"use client";\n\n' : "";
  return `${directive}import React, { createContext, useContext, useEffect, useState } from "react";
import { applyChromaCssVariables, CHROMA_THEME, type ChromaPolarity } from "./chromaTheme";

interface ThemeContextValue {
  polarity: ChromaPolarity;
  setPolarity: (next: ChromaPolarity) => void;
  togglePolarity: () => void;
}

const ChromaThemeContext = createContext<ThemeContextValue | null>(null);

export function ChromaThemeProvider({ children }: { children: React.ReactNode }) {
  const [polarity, setPolarity] = useState<ChromaPolarity>(CHROMA_THEME.defaultPolarity);

  useEffect(() => {
    applyChromaCssVariables(polarity);
  }, [polarity]);

  return (
    <ChromaThemeContext.Provider
      value={{
        polarity,
        setPolarity,
        togglePolarity: () => setPolarity((p) => (p === "light" ? "dark" : "light")),
      }}
    >
      {children}
    </ChromaThemeContext.Provider>
  );
}

export function useChromaTheme(): ThemeContextValue {
  const ctx = useContext(ChromaThemeContext);
  if (!ctx) {
    throw new Error("useChromaTheme must be used inside <ChromaThemeProvider>");
  }
  return ctx;
}
`;
}

/**
 * Generates actual, framework-aware implementation code directly from the user's final live design state.
 */
export function buildGeneratedCodePackage(
  params: CodeGeneratorBuildParams
): GeneratedCodePackage {
  const { analysis, palette, tokenOverrides, customTokens, elementOverrides, versionLabel } =
    params;
  const effectivePalette = buildEffectivePaletteSnapshot(palette, tokenOverrides);
  const repo = analysis.repositoryContext;
  const isRepositoryGrounded = Boolean(repo);

  const cssVarCount = Object.keys(analysis.extraction.visual.cssVariables ?? {}).length;
  const frameworkDetected = repo
    ? `${repo.framework} (${repo.language})`
    : `Web UI (${analysis.extraction.visual.stylesheetsCount} stylesheets detected)`;
  const stylingDetected = repo
    ? repo.stylingApproach
    : cssVarCount > 0
      ? "CSS Custom Properties + Stylesheets"
      : "CSS Stylesheets";

  const isNextJs = Boolean(repo && /next/i.test(repo.framework));
  const isReactLike = Boolean(
    !repo || /next|react|remix|gatsby|astro/i.test(repo.framework)
  );
  const usesTailwindV4 = Boolean(
    repo && /tailwind\s*v?4/i.test(repo.stylingApproach)
  );

  const assumptions: string[] = [];
  if (!isRepositoryGrounded) {
    assumptions.push(
      `Analyzed external URL (${analysis.extraction.finalUrl}) directly; exact internal build files are external to browser access.`
    );
    assumptions.push(
      "Output includes standard framework-agnostic CSS/SCSS/W3C JSON plus TypeScript/React theme integration modules that you can drop into your frontend."
    );
  } else if (repo && repo.designSystemFiles.length > 0) {
    assumptions.push(
      `Tailored tokens to integrate with inspected repository styling (${repo.designSystemFiles.slice(0, 4).join(", ")}).`
    );
  }

  const baseCss = exportCssVariables(effectivePalette, false, "both", customTokens);
  const oklchCss = exportCssVariables(effectivePalette, true, "both", customTokens);
  const elementCss = buildElementOverrideCss(elementOverrides);

  const tailwindV4Block = usesTailwindV4
    ? `\n@theme {\n  --color-primary: var(--color-primary);\n  --color-secondary: var(--color-secondary);\n  --color-accent: var(--color-accent);\n  --color-background: var(--color-background);\n  --color-surface: var(--color-surface);\n  --color-text-heading: var(--color-text-heading);\n  --color-text-primary: var(--color-text-primary);\n  --color-border: var(--color-border);\n}\n`
    : "";

  const files: GeneratedCodeFile[] = [
    {
      path: isNextJs ? "src/app/chroma-tokens.css" : "styles/chroma-tokens.css",
      language: "css",
      title: "Global CSS Design Tokens (HEX + Component Overrides)",
      description:
        "Complete light and dark CSS custom properties, OKLCH tonal scales, custom studio tokens, and targeted element overrides.",
      content: `${baseCss}${tailwindV4Block}${elementCss}`,
    },
    {
      path: isNextJs ? "src/app/chroma-tokens.oklch.css" : "styles/chroma-tokens.oklch.css",
      language: "css",
      title: "Wide-Gamut OKLCH CSS Tokens",
      description: "Perceptual oklch() CSS variables for modern Chromium, Safari, and Firefox browsers.",
      content: `${oklchCss}${elementCss}`,
    },
    {
      path: "tailwind.config.ts",
      language: "typescript",
      title: "Tailwind CSS Configuration Extension",
      description: "Semantic colors, surface hierarchy, status roles, and full 50–950 scales wired to CSS tokens.",
      content: exportTailwindConfig(effectivePalette, customTokens),
    },
    {
      path: "tokens/design-tokens.json",
      language: "json",
      title: "W3C Design Tokens JSON",
      description: "Machine-readable design tokens with HEX, RGB, HSL, OKLCH, gamut flags, and element overrides.",
      content: exportDesignTokensJson(effectivePalette, customTokens, elementOverrides),
    },
    {
      path: "styles/_chroma-tokens.scss",
      language: "scss",
      title: "SCSS Design Token Variables & Maps",
      description: "Sass variables and maps matching the exact final edited design system.",
      content: exportScssVariables(effectivePalette, customTokens),
    },
  ];

  if (isReactLike) {
    files.push(
      {
        path: "src/theme/chromaTheme.ts",
        language: "typescript",
        title: "TypeScript Theme Tokens & DOM Applier",
        description: "Typed light/dark color system object and runtime applyChromaCssVariables helper.",
        content: buildReactThemeModule(effectivePalette, customTokens, elementOverrides),
      },
      {
        path: "src/components/ChromaThemeProvider.tsx",
        language: "typescript",
        title: isNextJs ? "Next.js Client ThemeProvider" : "React ThemeProvider Component",
        description: "Drop-in theme context provider supporting light/dark counterpart switching.",
        content: buildReactThemeProvider(isNextJs),
      }
    );
  }

  const targetFilesList =
    repo && repo.designSystemFiles.length > 0
      ? repo.designSystemFiles.map((f) => `- \`${f}\``).join("\n")
      : "- Import `chroma-tokens.css` at your application root entrypoint.";

  files.push({
    path: "INTEGRATION-STEPS.md",
    language: "markdown",
    title: "Integration Notes & Assumptions",
    description: "Safe drop-in checklist linking the generated tokens into your project without breaking existing features.",
    content: `# CHROMA Code Integration Guide
- **Version:** ${versionLabel ?? "Live Studio Snapshot"}
- **Direction:** ${effectivePalette.name} (${effectivePalette.harmony})
- **Detected Stack:** ${frameworkDetected} • ${stylingDetected}
- **Code Generation Basis:** ${isRepositoryGrounded ? "Repository-grounded AST/file inspection" : "URL/design inspection"}

## Explicit Scope Notice
Generated code artifacts have **not** modified the external website or repository directly. Copy or apply these files locally and run your test suite.

## Assumptions
${assumptions.length > 0 ? assumptions.map((a) => `- ${a}`).join("\n") : "- Grounded directly in uploaded/linked repository structure."}

## Existing Project Files to Wire Into
${targetFilesList}

## Final Active HEX Summary
- Background: \`${effectivePalette.tokens.background.hex}\`
- Surface: \`${effectivePalette.tokens.surface.hex}\`
- Elevated Surface: \`${effectivePalette.tokens.elevatedSurface.hex}\`
- Primary: \`${effectivePalette.tokens.primary.hex}\`
- Secondary: \`${effectivePalette.tokens.secondary.hex}\`
- Accent: \`${effectivePalette.tokens.accent.hex}\`
- Heading Text: \`${effectivePalette.tokens.headingText.hex}\`
- Body Text: \`${effectivePalette.tokens.bodyText.hex}\`
- Primary CTA: \`${effectivePalette.tokens.cta.hex}\` (hover \`${effectivePalette.tokens.ctaHover.hex}\`, text \`${effectivePalette.tokens.ctaText.hex}\`)
${
  Object.values(elementOverrides).some((e) => e.textContent || e.imageSrc || e.hidden)
    ? `\n## Content, Media & Visibility Overrides\n${Object.values(elementOverrides)
        .filter((e) => e.textContent || e.imageSrc || e.hidden)
        .map((e) =>
          [
            `- **${e.label}** (\`${e.selector}\`):`,
            e.textContent ? `textContent=${JSON.stringify(e.textContent)}` : "",
            e.imageSrc ? `imageSrc=${JSON.stringify(e.imageSrc)}` : "",
            e.hidden ? "hidden=true" : "",
          ]
            .filter(Boolean)
            .join(" ")
        )
        .join("\n")}\n`
    : ""
}
`,
  });

  return {
    frameworkDetected,
    stylingDetected,
    isRepositoryGrounded,
    assumptions,
    versionLabel: versionLabel ?? "Live Studio Draft",
    paletteName: effectivePalette.name,
    files,
  };
}
