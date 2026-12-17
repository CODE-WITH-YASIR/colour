"use client";

import React, { useMemo, useState } from "react";
import { Check, Code2, Copy, Download, FileText, Image as ImageIcon, Sparkles } from "lucide-react";
import {
  downloadPalettePdfReport,
  downloadPngPaletteBoard,
  exportCompleteJsonPalette,
  exportCssVariables,
  exportDesignTokensJson,
  exportHexList,
  exportMarkdownSpecification,
  exportRgbList,
  exportScssVariables,
  exportTailwindConfig,
} from "@/lib/export/exporters";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import type {
  CustomTokenEntry,
  ElementOverride,
  RecommendedPalette,
  SemanticRoleKey,
  WebsiteAnalysisResult,
} from "@/types/chroma";

interface Props {
  analysis: WebsiteAnalysisResult;
  palette: RecommendedPalette;
  tokenOverrides?: Partial<Record<SemanticRoleKey, string>>;
  customTokens?: CustomTokenEntry[];
  elementOverrides?: Record<string, ElementOverride>;
  onOpenMasterPrompt?: () => void;
  onOpenCodeGenerator?: () => void;
}

type ExportFormat =
  | "css"
  | "css-light"
  | "css-dark"
  | "scss"
  | "tailwind"
  | "w3c-json"
  | "complete-json"
  | "hex-list"
  | "rgb-list"
  | "markdown"
  | "master-prompt";

export function ExportStudioView({
  analysis,
  palette,
  tokenOverrides = {},
  customTokens = [],
  elementOverrides = {},
  onOpenMasterPrompt,
  onOpenCodeGenerator,
}: Props) {
  const [format, setFormat] = useState<ExportFormat>("css");
  const [useOklchCss, setUseOklchCss] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const code = useMemo(() => {
    switch (format) {
      case "css":
        return exportCssVariables(palette, useOklchCss, "both", customTokens);
      case "css-light":
        return exportCssVariables(palette, useOklchCss, "light", customTokens);
      case "css-dark":
        return exportCssVariables(palette, useOklchCss, "dark", customTokens);
      case "scss":
        return exportScssVariables(palette, customTokens);
      case "tailwind":
        return exportTailwindConfig(palette, customTokens);
      case "w3c-json":
        return exportDesignTokensJson(palette, customTokens, elementOverrides);
      case "complete-json":
        return exportCompleteJsonPalette(palette, customTokens, elementOverrides);
      case "hex-list":
        return exportHexList(palette, customTokens);
      case "rgb-list":
        return exportRgbList(palette, customTokens);
      case "markdown":
        return exportMarkdownSpecification(analysis, palette, customTokens);
      case "master-prompt":
        return buildMasterImplementationPrompt({
          analysis,
          palette,
          tokenOverrides,
          customTokens,
          elementOverrides,
          versionLabel: "Export Snapshot",
        });
    }
  }, [format, palette, tokenOverrides, useOklchCss, customTokens, elementOverrides, analysis]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleDownloadFile = () => {
    const extMap: Record<ExportFormat, string> = {
      css: "tokens.css",
      "css-light": "tokens.light.css",
      "css-dark": "tokens.dark.css",
      scss: "tokens.scss",
      tailwind: "tailwind.config.ts",
      "w3c-json": "design-tokens.w3c.json",
      "complete-json": "palette-complete.json",
      "hex-list": "colors-hex.txt",
      "rgb-list": "colors-rgb.txt",
      markdown: "design-spec.md",
      "master-prompt": "master-ai-prompt.md",
    };
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chroma-${analysis.extraction.hostname}-${extMap[format]}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadPalettePdfReport(analysis, palette);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formatTabs: Array<{ id: ExportFormat; label: string }> = [
    { id: "css", label: "CSS (Both)" },
    { id: "css-light", label: "Light CSS" },
    { id: "css-dark", label: "Dark CSS" },
    { id: "scss", label: "SCSS" },
    { id: "tailwind", label: "Tailwind" },
    { id: "w3c-json", label: "W3C JSON" },
    { id: "complete-json", label: "Complete JSON" },
    { id: "hex-list", label: "HEX List" },
    { id: "rgb-list", label: "RGB List" },
    { id: "markdown", label: "Markdown Spec" },
    { id: "master-prompt", label: "AI Master Prompt" },
  ];

  return (
    <div className="space-y-6">
      <div className="chroma-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Professional Export Center • {palette.name}
          </span>
          <h2 className="mt-0.5 text-lg font-semibold">
            Exact Semantic Tokens, Element Overrides & PDF Report
          </h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Exports your exact edited values ({customTokens.length} custom tokens, {Object.keys(elementOverrides).length} element overrides) without silent mutation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenMasterPrompt && (
            <button
              type="button"
              onClick={onOpenMasterPrompt}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--chroma-accent)", color: "var(--chroma-accent)" }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generate Master Prompt</span>
            </button>
          )}

          {onOpenCodeGenerator && (
            <button
              type="button"
              onClick={onOpenCodeGenerator}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Generate Code</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            {copied ? <Check className="h-3.5 w-3.5" style={{ color: "var(--chroma-success)" }} /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy Code"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadFile}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download File</span>
          </button>

          <button
            type="button"
            onClick={() => downloadPngPaletteBoard(analysis, palette)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>PNG Board</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{downloadingPdf ? "Generating PDF..." : "Download PDF Report"}</span>
          </button>
        </div>
      </div>

      <div className="chroma-card overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
        >
          <div className="flex flex-wrap gap-1">
            {formatTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormat(tab.id)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: format === tab.id ? "var(--chroma-surface)" : "transparent",
                  color: format === tab.id ? "var(--chroma-ink)" : "var(--chroma-ink-secondary)",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(format === "css" || format === "css-light" || format === "css-dark") && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={useOklchCss}
                onChange={(e) => setUseOklchCss(e.target.checked)}
              />
              <span className="font-mono">Emit oklch() values</span>
            </label>
          )}
        </div>

        <pre className="max-h-[520px] overflow-auto p-5 font-mono text-xs leading-relaxed">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
