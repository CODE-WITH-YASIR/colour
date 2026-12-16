"use client";

import React, { useMemo, useState } from "react";
import { Columns2, Info, Monitor, Smartphone, SplitSquareHorizontal, Tablet } from "lucide-react";
import { buildRecolorOverrideCss } from "@/lib/recolor/recolor-engine";
import type { RecommendedPalette, WebsiteAnalysisResult } from "@/types/chroma";

interface Props {
  analysis: WebsiteAnalysisResult;
  selectedPaletteId: string;
  useCounterpartTheme: boolean;
  onSelectPalette: (id: string) => void;
}

type ViewMode = "split" | "side-by-side" | "transformed" | "original";
type ViewportSize = "desktop" | "tablet" | "mobile";

function injectOverrideIntoHtml(sanitizedHtml: string, overrideCss: string): string {
  const styleTag = `<style id="chroma-recolor-layer">${overrideCss}</style>`;
  if (sanitizedHtml.includes("</head>")) {
    return sanitizedHtml.replace("</head>", `${styleTag}</head>`);
  }
  return `${styleTag}${sanitizedHtml}`;
}

export function LiveWebsitePreview({
  analysis,
  selectedPaletteId,
  useCounterpartTheme,
  onSelectPalette,
}: Props) {
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [viewport, setViewport] = useState<ViewportSize>("desktop");
  const [splitPercent, setSplitPercent] = useState(50);

  const activePalette: RecommendedPalette =
    analysis.palettes.find((p) => p.id === selectedPaletteId) ?? analysis.palettes[0];

  const activeTokens = useCounterpartTheme
    ? activePalette.counterpartTokens
    : activePalette.tokens;

  const transformedHtml = useMemo(() => {
    if (!analysis.recolorPreview.available) return "";
    const css = buildRecolorOverrideCss(
      activeTokens,
      analysis.extraction.visual.cssVariables
    );
    return injectOverrideIntoHtml(analysis.recolorPreview.sanitizedHtml, css);
  }, [analysis, activeTokens]);

  const viewportWidthClass =
    viewport === "mobile"
      ? "max-w-[390px]"
      : viewport === "tablet"
        ? "max-w-[768px]"
        : "w-full";

  // Fallback structured preview only when target site blocked DOM snapshot
  if (!analysis.recolorPreview.available) {
    return (
      <div className="space-y-4">
        <div
          className="chroma-card flex items-start gap-3 p-4"
          style={{ borderColor: "var(--chroma-warning)" }}
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--chroma-warning)" }} />
          <div className="text-xs">
            <p className="font-semibold">
              Approximation Mode: Target Site Restricted Raw DOM Snapshot
            </p>
            <p className="mt-0.5" style={{ color: "var(--chroma-ink-secondary)" }}>
              {analysis.recolorPreview.fidelityReason} Rendering CHROMA structured synthesis using extracted headings and CTAs instead.
            </p>
          </div>
        </div>

        <div
          className="mx-auto overflow-hidden rounded-2xl border p-8 transition-all"
          style={{
            backgroundColor: activeTokens.background.hex,
            color: activeTokens.bodyText.hex,
            borderColor: activeTokens.border.hex,
          }}
        >
          <div
            className="flex items-center justify-between border-b pb-4"
            style={{ borderColor: activeTokens.border.hex }}
          >
            <strong style={{ color: activeTokens.headingText.hex }}>
              {analysis.extraction.content.ogSiteName || analysis.extraction.hostname}
            </strong>
            <span
              className="rounded-lg px-4 py-2 text-xs font-semibold"
              style={{
                backgroundColor: activeTokens.cta.hex,
                color: activeTokens.ctaText.hex,
              }}
            >
              {analysis.extraction.content.ctaLabels[0] ?? "Get Started"}
            </span>
          </div>
          <div className="py-10">
            <h2 className="text-3xl font-semibold" style={{ color: activeTokens.headingText.hex }}>
              {analysis.extraction.content.headings[0] ?? analysis.extraction.content.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm" style={{ color: activeTokens.mutedText.hex }}>
              {analysis.extraction.content.metaDescription || analysis.brand.summaryNarrative}
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-xl border p-5"
                style={{
                  backgroundColor: activeTokens.surface.hex,
                  borderColor: activeTokens.border.hex,
                }}
              >
                <h3 className="text-sm font-semibold" style={{ color: activeTokens.headingText.hex }}>
                  {analysis.extraction.content.headings[i + 1] ?? `Feature Module ${i + 1}`}
                </h3>
                <p className="mt-1.5 text-xs" style={{ color: activeTokens.mutedText.hex }}>
                  Tokenized surface preview using {activePalette.name}.
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Preview Controls */}
      <div className="chroma-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Palette
          </span>
          {analysis.palettes.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPalette(p.id)}
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
              style={{
                borderColor: p.id === activePalette.id ? "var(--chroma-accent)" : "var(--chroma-border)",
                backgroundColor: p.id === activePalette.id ? "var(--chroma-surface-subtle)" : "transparent",
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: p.tokens.primary.hex }}
              />
              <span>{p.name}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View mode */}
          <div className="flex rounded-lg border p-0.5 text-xs" style={{ borderColor: "var(--chroma-border)" }}>
            {(
              [
                { id: "split", label: "Split", icon: SplitSquareHorizontal },
                { id: "side-by-side", label: "Side-by-Side", icon: Columns2 },
                { id: "transformed", label: "Recolored", icon: null },
                { id: "original", label: "Original", icon: null },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className="flex items-center gap-1 rounded-md px-2.5 py-1 font-medium"
                style={{
                  backgroundColor: viewMode === mode.id ? "var(--chroma-surface-subtle)" : "transparent",
                }}
              >
                {mode.icon && <mode.icon className="h-3.5 w-3.5" />}
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          {/* Viewport toggle */}
          <div className="flex rounded-lg border p-0.5" style={{ borderColor: "var(--chroma-border)" }}>
            {(
              [
                { id: "desktop", icon: Monitor, label: "Desktop preview" },
                { id: "tablet", icon: Tablet, label: "Tablet preview" },
                { id: "mobile", icon: Smartphone, label: "Mobile preview" },
              ] as const
            ).map((vp) => (
              <button
                key={vp.id}
                type="button"
                aria-label={vp.label}
                onClick={() => setViewport(vp.id)}
                className="rounded-md p-1.5"
                style={{
                  backgroundColor: viewport === vp.id ? "var(--chroma-surface-subtle)" : "transparent",
                }}
              >
                <vp.icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Transformation Fidelity Disclosure */}
      <div className="chroma-card-subtle flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase" style={{ backgroundColor: "var(--chroma-surface)", border: "1px solid var(--chroma-border)" }}>
            Fidelity: {analysis.recolorPreview.fidelity}
          </span>
          <span style={{ color: "var(--chroma-ink-secondary)" }}>
            {analysis.recolorPreview.fidelityReason}
          </span>
        </div>
        <span className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
          Isolated sandbox (no live internet mutation)
        </span>
      </div>

      {/* Preview Canvas */}
      {viewMode === "split" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono">← Original ({analysis.extraction.hostname})</span>
            <div className="flex items-center gap-2">
              <label htmlFor="split-range" className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                Split {splitPercent}%
              </label>
              <input
                id="split-range"
                type="range"
                min={5}
                max={95}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="w-36 accent-blue-700"
              />
            </div>
            <span className="font-mono">Transformed ({activePalette.name}) →</span>
          </div>

          <div
            className={`relative mx-auto h-[620px] overflow-hidden rounded-2xl border bg-white ${viewportWidthClass}`}
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            {/* Transformed full layer underneath */}
            <iframe
              title="Transformed Website Preview"
              sandbox="allow-same-origin"
              srcDoc={transformedHtml}
              className="absolute inset-0 h-full w-full border-0"
            />
            {/* Original clipped layer on top */}
            <div
              className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-blue-600"
              style={{ width: `${splitPercent}%` }}
            >
              <iframe
                title="Original Website Preview"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="h-full border-0"
                style={{ width: `${(100 / splitPercent) * 100}%`, maxWidth: "none" }}
              />
            </div>
          </div>
        </div>
      )}

      {viewMode === "side-by-side" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-1.5 font-mono text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              Original Website
            </p>
            <iframe
              title="Original Side Preview"
              sandbox="allow-same-origin"
              srcDoc={analysis.recolorPreview.sanitizedHtml}
              className="h-[580px] w-full rounded-2xl border bg-white"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            />
          </div>
          <div>
            <p className="mb-1.5 font-mono text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              Transformed ({activePalette.name})
            </p>
            <iframe
              title="Transformed Side Preview"
              sandbox="allow-same-origin"
              srcDoc={transformedHtml}
              className="h-[580px] w-full rounded-2xl border bg-white"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            />
          </div>
        </div>
      )}

      {(viewMode === "transformed" || viewMode === "original") && (
        <div
          className={`mx-auto overflow-hidden rounded-2xl border bg-white ${viewportWidthClass}`}
          style={{ borderColor: "var(--chroma-border-strong)" }}
        >
          <iframe
            title={viewMode === "transformed" ? "Transformed Website" : "Original Website"}
            sandbox="allow-same-origin"
            srcDoc={viewMode === "transformed" ? transformedHtml : analysis.recolorPreview.sanitizedHtml}
            className="h-[620px] w-full border-0"
          />
        </div>
      )}
    </div>
  );
}
