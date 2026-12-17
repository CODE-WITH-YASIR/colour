"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Columns2,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointerClick,
  Moon,
  Smartphone,
  SplitSquareHorizontal,
  Sun,
  Tablet,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { buildRecolorOverrideCss } from "@/lib/recolor/recolor-engine";
import type {
  CustomTokenEntry,
  DesignSnapshot,
  ElementOverride,
  RecommendedPalette,
  SemanticTokenSet,
  WebsiteAnalysisResult,
} from "@/types/chroma";

interface LiveStudioCanvasProps {
  analysis: WebsiteAnalysisResult;
  activeTokens: SemanticTokenSet;
  activePalette: RecommendedPalette;
  themePolarity: "light" | "dark";
  elementOverrides: Record<string, ElementOverride>;
  customTokens: CustomTokenEntry[];
  snapshots: DesignSnapshot[];
  selectedElementId: string;
  onSelectElement: (elementId: string) => void;
  onSelectDirection: (directionId: string, polarity: "light" | "dark") => void;
  onTogglePolarity: () => void;
}

type CompareViewMode = "active" | "split" | "side-by-side" | "original";
type ViewportSize = "desktop" | "tablet" | "mobile";

function injectCssIntoDoc(doc: Document | null, styleId: string, css: string) {
  if (!doc || !doc.head) return;
  let el = doc.getElementById(styleId) as HTMLStyleElement | null;
  if (!el) {
    el = doc.createElement("style");
    el.id = styleId;
    doc.head.appendChild(el);
  }
  el.textContent = css;
}

function mapDomNodeToElementId(target: HTMLElement): string {
  const direct = target.closest("[data-chroma-el]")?.getAttribute("data-chroma-el");
  if (direct) return direct;
  const tag = target.tagName.toLowerCase();
  if (tag === "header") return "el-header";
  if (tag === "footer") return "el-footer";
  if (tag === "button" || tag === "input") return "el-buttons";
  if (tag === "a") return "el-links";
  if (/^h[1-6]$/.test(tag)) return "el-headings";
  if (tag === "p" || tag === "li") return "el-body-copy";
  if (tag === "svg" || tag === "path") return "el-charts";
  return "el-website";
}

export function LiveStudioCanvas({
  analysis,
  activeTokens,
  activePalette,
  themePolarity,
  elementOverrides,
  customTokens,
  snapshots,
  selectedElementId,
  onSelectElement,
  onSelectDirection,
  onTogglePolarity,
}: LiveStudioCanvasProps) {
  const [inspectMode, setInspectMode] = useState(true);
  const [viewMode, setViewMode] = useState<CompareViewMode>("active");
  const [viewport, setViewport] = useState<ViewportSize>("desktop");
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [compareTarget, setCompareTarget] = useState<string>("original");
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  const activeIframeRef = useRef<HTMLIFrameElement | null>(null);
  const compareIframeRef = useRef<HTMLIFrameElement | null>(null);

  const activeOverrideCss = useMemo(
    () =>
      buildRecolorOverrideCss(
        activeTokens,
        analysis.extraction.visual.cssVariables,
        elementOverrides,
        customTokens
      ),
    [activeTokens, analysis.extraction.visual.cssVariables, elementOverrides, customTokens]
  );

  // Build comparison target CSS (either Original, another AI direction, or a saved Snapshot)
  const compareTargetCss = useMemo(() => {
    if (compareTarget === "original") return "";
    const dirMatch = analysis.palettes.find((p) => p.id === compareTarget);
    if (dirMatch) {
      return buildRecolorOverrideCss(dirMatch.tokens, analysis.extraction.visual.cssVariables);
    }
    const snapMatch = snapshots.find((s) => s.id === compareTarget);
    if (snapMatch) {
      const snapDir =
        analysis.palettes.find((p) => p.id === snapMatch.selectedDirectionId) ?? activePalette;
      const baseTokens =
        snapMatch.themePolarity === snapDir.themePolarity
          ? snapDir.tokens
          : snapDir.counterpartTokens;
      return buildRecolorOverrideCss(
        baseTokens,
        analysis.extraction.visual.cssVariables,
        snapMatch.elementOverrides,
        snapMatch.customTokens
      );
    }
    return "";
  }, [compareTarget, analysis, snapshots, activePalette]);

  // Synchronize live CSS changes into iframe without full reload (zero-flicker 60fps updates)
  const syncActiveIframeStyles = useCallback(() => {
    const doc = activeIframeRef.current?.contentDocument ?? null;
    if (!doc) return;
    injectCssIntoDoc(doc, "chroma-recolor-layer", activeOverrideCss);
    const highlightCss = inspectMode
      ? `
        [data-chroma-hover="true"] {
          outline: 2px dashed #2563EB !important;
          outline-offset: 2px !important;
          cursor: crosshair !important;
        }
        [data-chroma-el="${selectedElementId}"] {
          outline: 2px solid #1D4ED8 !important;
          outline-offset: 2px !important;
        }
      `
      : "";
    injectCssIntoDoc(doc, "chroma-inspector-highlight", highlightCss);
  }, [activeOverrideCss, inspectMode, selectedElementId]);

  const [iframeLoadTick, setIframeLoadTick] = useState(0);

  const handleActiveIframeLoad = useCallback(() => {
    syncActiveIframeStyles();
    setIframeLoadTick((t) => t + 1);
  }, [syncActiveIframeStyles]);

  useEffect(() => {
    syncActiveIframeStyles();
  }, [syncActiveIframeStyles]);

  useEffect(() => {
    const doc = compareIframeRef.current?.contentDocument ?? null;
    if (!doc) return;
    injectCssIntoDoc(doc, "chroma-recolor-layer", compareTargetCss);
  }, [compareTargetCss, viewMode, iframeLoadTick]);

  // Bind Smart Element Selection events safely from the parent app into same-origin sandboxed iframe
  useEffect(() => {
    const iframe = activeIframeRef.current;
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return;

    const handleMouseOver = (e: MouseEvent) => {
      if (!inspectMode) return;
      const target = e.target as HTMLElement | null;
      if (!target || target === doc.documentElement) return;
      doc.querySelectorAll("[data-chroma-hover]").forEach((el) => el.removeAttribute("data-chroma-hover"));
      target.setAttribute("data-chroma-hover", "true");
      const mappedId = mapDomNodeToElementId(target);
      setHoveredLabel(`${target.tagName.toLowerCase()} → ${mappedId.replace("el-", "")}`);
    };

    const handleMouseOut = () => {
      doc.querySelectorAll("[data-chroma-hover]").forEach((el) => el.removeAttribute("data-chroma-hover"));
      setHoveredLabel(null);
    };

    const handleClick = (e: MouseEvent) => {
      if (!inspectMode) return;
      e.preventDefault();
      e.stopPropagation();
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const mappedId = mapDomNodeToElementId(target);
      onSelectElement(mappedId);
    };

    doc.addEventListener("mouseover", handleMouseOver, true);
    doc.addEventListener("mouseout", handleMouseOut, true);
    doc.addEventListener("click", handleClick, true);

    return () => {
      doc.removeEventListener("mouseover", handleMouseOver, true);
      doc.removeEventListener("mouseout", handleMouseOut, true);
      doc.removeEventListener("click", handleClick, true);
    };
  }, [inspectMode, onSelectElement, viewMode, analysis.recolorPreview.sanitizedHtml, iframeLoadTick]);

  const viewportWidth =
    viewport === "mobile" ? 390 : viewport === "tablet" ? 768 : "100%";

  const previewHtmlAvailable = analysis.recolorPreview.available;

  return (
    <div
      className={`chroma-card flex flex-col overflow-hidden ${
        isFullscreen ? "fixed inset-3 z-50 shadow-2xl" : "h-full"
      }`}
    >
      {/* Top Canvas Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
        style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Smart Element Selection Mode Toggle */}
          <button
            type="button"
            onClick={() => setInspectMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-colors"
            style={{
              borderColor: inspectMode ? "var(--chroma-accent)" : "var(--chroma-border-strong)",
              backgroundColor: inspectMode ? "var(--chroma-accent)" : "var(--chroma-surface)",
              color: inspectMode ? "#FFFFFF" : "var(--chroma-ink)",
            }}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span>{inspectMode ? "Select Element Mode" : "Interact Mode"}</span>
          </button>

          {/* Direction Quick Switcher */}
          <select
            aria-label="Design Direction"
            value={activePalette.id}
            onChange={(e) => {
              const found = analysis.palettes.find((p) => p.id === e.target.value);
              if (found) onSelectDirection(found.id, found.themePolarity);
            }}
            className="rounded-lg border px-2 py-1 font-medium"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
          >
            {analysis.palettes.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.rank} {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onTogglePolarity}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
            title="Toggle Light / Dark Theme"
          >
            {themePolarity === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span className="capitalize">{themePolarity}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* View Comparison Mode */}
          <div className="flex rounded-lg border p-0.5" style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}>
            {(
              [
                { id: "active", label: "Canvas", icon: null },
                { id: "split", label: "Split", icon: SplitSquareHorizontal },
                { id: "side-by-side", label: "Compare", icon: Columns2 },
                { id: "original", label: "Original", icon: null },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: viewMode === m.id ? "var(--chroma-surface-subtle)" : "transparent",
                }}
              >
                {m.icon && <m.icon className="h-3 w-3" />}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {(viewMode === "split" || viewMode === "side-by-side") && (
            <select
              aria-label="Compare against version"
              value={compareTarget}
              onChange={(e) => setCompareTarget(e.target.value)}
              className="rounded-lg border px-2 py-1 text-[11px]"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
            >
              <option value="original">vs Original Site</option>
              {analysis.palettes.map((p) => (
                <option key={p.id} value={p.id}>
                  vs {p.name}
                </option>
              ))}
              {snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  vs Snapshot: {s.name}
                </option>
              ))}
            </select>
          )}

          {/* Responsive Viewport */}
          <div className="flex rounded-lg border p-0.5" style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}>
            {(
              [
                { id: "desktop", icon: Monitor, label: "Desktop" },
                { id: "tablet", icon: Tablet, label: "Tablet" },
                { id: "mobile", icon: Smartphone, label: "Mobile" },
              ] as const
            ).map((vp) => (
              <button
                key={vp.id}
                type="button"
                aria-label={vp.label}
                onClick={() => setViewport(vp.id)}
                className="rounded-md p-1"
                style={{
                  backgroundColor: viewport === vp.id ? "var(--chroma-surface-subtle)" : "transparent",
                }}
              >
                <vp.icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          {/* Zoom Controls */}
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(60, z - 10))}
              className="rounded border p-1"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              className="w-10 text-center font-mono text-[10px]"
              title="Fit to screen (100%)"
            >
              {zoom}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(125, z + 10))}
              className="rounded border p-1"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
            >
              <ZoomIn className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen canvas"}
            onClick={() => setIsFullscreen((f) => !f)}
            className="rounded border p-1"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Hover Status & Fidelity Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 font-mono text-[10px]"
        style={{ borderColor: "var(--chroma-border)", color: "var(--chroma-ink-muted)" }}
      >
        <span>
          {hoveredLabel
            ? `Inspecting: ${hoveredLabel}`
            : inspectMode
              ? "Click any element inside the website canvas to inspect & recolor it"
              : "Interaction mode active — inspect mode paused"}
        </span>
        <span>
          Fidelity: {analysis.recolorPreview.fidelity.toUpperCase()} • {Object.keys(elementOverrides).length} element override(s)
        </span>
      </div>

      {/* Canvas Viewport */}
      <div className="relative flex-1 overflow-auto p-3" style={{ backgroundColor: "var(--chroma-surface-subtle)" }}>
        {!previewHtmlAvailable ? (
          <div
            data-testid="live-fallback-preview"
            className="mx-auto overflow-hidden rounded-xl border transition-colors"
            style={{
              width: viewportWidth,
              maxWidth: "100%",
              backgroundColor: elementOverrides["el-website"]?.background ?? activeTokens.background.hex,
              color: elementOverrides["el-body-copy"]?.text ?? activeTokens.bodyText.hex,
              borderColor: activeTokens.border.hex,
            }}
          >
            {/* Simulated Header & Navigation */}
            <header
              onClick={() => onSelectElement("el-header")}
              className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5 transition-colors"
              style={{
                backgroundColor: elementOverrides["el-header"]?.background ?? activeTokens.surface.hex,
                borderColor: elementOverrides["el-header"]?.border ?? activeTokens.border.hex,
              }}
            >
              <strong style={{ color: elementOverrides["el-header"]?.text ?? activeTokens.headingText.hex }}>
                {analysis.extraction.content.ogSiteName || analysis.extraction.hostname}
              </strong>
              <nav className="flex items-center gap-4 text-xs" onClick={(e) => { e.stopPropagation(); onSelectElement("el-navigation"); }}>
                {["Overview", "Solutions", "Resources"].map((item) => (
                  <span key={item} style={{ color: elementOverrides["el-navigation"]?.text ?? activeTokens.headingText.hex }}>
                    {item}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSelectElement("el-buttons"); }}
                  className="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: elementOverrides["el-buttons"]?.background ?? activeTokens.cta.hex,
                    color: elementOverrides["el-buttons"]?.text ?? activeTokens.ctaText.hex,
                  }}
                >
                  {analysis.extraction.content.ctaLabels[0] ?? "Get Started"}
                </button>
              </nav>
            </header>

            {/* Simulated Hero */}
            <section
              onClick={() => onSelectElement("el-hero")}
              className="cursor-pointer space-y-3 px-6 py-7 transition-colors"
              style={{
                background: elementOverrides["el-hero"]?.gradient,
                backgroundColor: elementOverrides["el-hero"]?.background ?? activeTokens.background.hex,
              }}
            >
              <span
                className="inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: activeTokens.elevatedSurface.hex,
                  color: activeTokens.accent.hex,
                  borderColor: activeTokens.border.hex,
                }}
              >
                {analysis.brand.primaryIndustry.label}
              </span>
              <h2
                onClick={(e) => { e.stopPropagation(); onSelectElement("el-headings"); }}
                className="text-2xl font-semibold tracking-tight"
                style={{ color: elementOverrides["el-headings"]?.text ?? activeTokens.headingText.hex }}
              >
                {analysis.extraction.content.headings[0] ?? analysis.extraction.content.title ?? analysis.extraction.hostname}
              </h2>
              <p className="max-w-xl text-xs leading-relaxed" style={{ color: activeTokens.bodyText.hex }}>
                {analysis.extraction.content.metaDescription || analysis.recolorPreview.fidelityReason}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSelectElement("el-buttons"); }}
                  className="rounded-lg px-4 py-2 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: elementOverrides["el-buttons"]?.background ?? activeTokens.cta.hex,
                    color: elementOverrides["el-buttons"]?.text ?? activeTokens.ctaText.hex,
                  }}
                >
                  {analysis.extraction.content.ctaLabels[0] ?? "Primary Action"}
                </button>
                <span
                  onClick={(e) => { e.stopPropagation(); onSelectElement("el-links"); }}
                  className="rounded-lg border px-3.5 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: activeTokens.surface.hex,
                    color: elementOverrides["el-links"]?.text ?? activeTokens.primary.hex,
                    borderColor: activeTokens.border.hex,
                  }}
                >
                  Learn More
                </span>
              </div>
            </section>

            {/* Simulated Cards & Form */}
            <div className="grid gap-4 px-6 pb-6 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  onClick={() => onSelectElement("el-cards")}
                  className="cursor-pointer rounded-xl border p-4 transition-colors"
                  style={{
                    backgroundColor: elementOverrides["el-cards"]?.background ?? activeTokens.surface.hex,
                    borderColor: elementOverrides["el-cards"]?.border ?? activeTokens.border.hex,
                  }}
                >
                  <h3 className="text-xs font-semibold" style={{ color: activeTokens.headingText.hex }}>
                    {analysis.extraction.content.headings[idx + 1] ?? `Structured Section ${idx + 1}`}
                  </h3>
                  <p className="mt-1 text-[11px]" style={{ color: activeTokens.mutedText.hex }}>
                    Live token surface, heading, body, and border hierarchy preview.
                  </p>
                </div>
              ))}
            </div>

            <footer
              onClick={() => onSelectElement("el-footer")}
              className="flex cursor-pointer items-center justify-between border-t px-6 py-3 text-[11px] transition-colors"
              style={{
                backgroundColor: elementOverrides["el-footer"]?.background ?? activeTokens.surface.hex,
                color: elementOverrides["el-footer"]?.text ?? activeTokens.mutedText.hex,
                borderColor: activeTokens.border.hex,
              }}
            >
              <span>{analysis.extraction.hostname} — Isolated Reconstructed Preview</span>
              <span style={{ color: activeTokens.primary.hex }}>Accessibility {activePalette.accessibility.aaPassCount}/{activePalette.accessibility.totalChecks} AA</span>
            </footer>
          </div>
        ) : viewMode === "side-by-side" ? (
          <div className="grid h-[560px] gap-3 lg:grid-cols-2">
            <div className="flex flex-col overflow-hidden rounded-xl border bg-white" style={{ borderColor: "var(--chroma-border-strong)" }}>
              <div className="border-b px-3 py-1 font-mono text-[10px] text-slate-600">
                Comparison: {compareTarget === "original" ? "Original Site" : compareTarget}
              </div>
              <iframe
                ref={compareIframeRef}
                onLoad={() => injectCssIntoDoc(compareIframeRef.current?.contentDocument ?? null, "chroma-recolor-layer", compareTargetCss)}
                title="Comparison Preview"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="h-full w-full border-0"
              />
            </div>

            <div className="flex flex-col overflow-hidden rounded-xl border bg-white" style={{ borderColor: "var(--chroma-accent)" }}>
              <div className="border-b px-3 py-1 font-mono text-[10px] text-blue-700">
                Active Studio Design: {activePalette.name} ({themePolarity})
              </div>
              <iframe
                ref={activeIframeRef}
                onLoad={handleActiveIframeLoad}
                title="Active Studio Preview"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="h-full w-full border-0"
              />
            </div>
          </div>
        ) : viewMode === "split" ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span>← {compareTarget === "original" ? "Original" : compareTarget}</span>
              <input
                type="range"
                aria-label="Before after split slider"
                min={5}
                max={95}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="w-40 accent-blue-700"
              />
              <span>Active Design →</span>
            </div>
            <div
              className="relative mx-auto h-[540px] overflow-hidden rounded-xl border bg-white"
              style={{
                width: viewportWidth,
                maxWidth: "100%",
                borderColor: "var(--chroma-border-strong)",
              }}
            >
              <iframe
                ref={activeIframeRef}
                onLoad={handleActiveIframeLoad}
                title="Active Studio Preview Split"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="absolute inset-0 h-full w-full border-0"
              />
              <div
                className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-blue-600"
                style={{ width: `${splitPercent}%` }}
              >
                <iframe
                  ref={compareIframeRef}
                  onLoad={() => injectCssIntoDoc(compareIframeRef.current?.contentDocument ?? null, "chroma-recolor-layer", compareTargetCss)}
                  title="Comparison Split Layer"
                  sandbox="allow-same-origin"
                  srcDoc={analysis.recolorPreview.sanitizedHtml}
                  className="h-full border-0"
                  style={{ width: `${(100 / splitPercent) * 100}%`, maxWidth: "none" }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            className="mx-auto h-[560px] overflow-hidden rounded-xl border bg-white transition-all"
            style={{
              width: viewportWidth,
              maxWidth: "100%",
              transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
              transformOrigin: "top center",
              borderColor: "var(--chroma-border-strong)",
            }}
          >
            {viewMode === "original" ? (
              <iframe
                title="Original Website Canvas"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="h-full w-full border-0"
              />
            ) : (
              <iframe
                ref={activeIframeRef}
                onLoad={handleActiveIframeLoad}
                title="Live Studio Website Canvas"
                sandbox="allow-same-origin"
                srcDoc={analysis.recolorPreview.sanitizedHtml}
                className="h-full w-full border-0"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
