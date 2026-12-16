"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FileText } from "lucide-react";
import {
  downloadPalettePdfReport,
  exportCssVariables,
  exportDesignTokensJson,
  exportScssVariables,
  exportTailwindConfig,
} from "@/lib/export/exporters";
import type { RecommendedPalette, WebsiteAnalysisResult } from "@/types/chroma";

interface Props {
  analysis: WebsiteAnalysisResult;
  palette: RecommendedPalette;
}

type ExportFormat = "css" | "tailwind" | "json" | "scss";

export function ExportStudioView({ analysis, palette }: Props) {
  const [format, setFormat] = useState<ExportFormat>("css");
  const [useOklchCss, setUseOklchCss] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const code = useMemo(() => {
    switch (format) {
      case "css":
        return exportCssVariables(palette, useOklchCss);
      case "tailwind":
        return exportTailwindConfig(palette);
      case "json":
        return exportDesignTokensJson(palette);
      case "scss":
        return exportScssVariables(palette);
    }
  }, [format, palette, useOklchCss]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const handleDownloadFile = () => {
    const extMap: Record<ExportFormat, string> = {
      css: "tokens.css",
      tailwind: "tailwind.config.ts",
      json: "design-tokens.json",
      scss: "tokens.scss",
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

  return (
    <div className="space-y-6">
      <div className="chroma-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Design System Export • {palette.name}
          </span>
          <h2 className="mt-0.5 text-lg font-semibold">
            Production Tokens & Design Intelligence Report
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <div className="flex gap-1.5">
            {(
              [
                { id: "css", label: "CSS Variables" },
                { id: "tailwind", label: "Tailwind Config" },
                { id: "json", label: "JSON Design Tokens" },
                { id: "scss", label: "SCSS Variables" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormat(tab.id)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: format === tab.id ? "var(--chroma-surface)" : "transparent",
                  color: format === tab.id ? "var(--chroma-ink)" : "var(--chroma-ink-secondary)",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {format === "css" && (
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
