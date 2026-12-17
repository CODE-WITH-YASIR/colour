"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Eye, Layers, Sparkles, ShieldAlert } from "lucide-react";
import type { WebsiteAnalysisResult } from "@/types/chroma";

export function IntelligenceReportView({ analysis }: { analysis: WebsiteAnalysisResult }) {
  const { extraction, audit, brand } = analysis;

  return (
    <div className="space-y-6">
      {/* Universal Analysis Manifest & Repository Architecture */}
      {(analysis.manifest || analysis.repositoryContext) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {analysis.manifest && (
            <div className="chroma-card p-5 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Analysis Manifest • {analysis.inputKind ?? "website"}
              </span>
              <h3 className="mt-1 text-sm font-semibold">
                Inspected Sources ({analysis.manifest.sourcesAnalyzed.length}) • {analysis.manifest.totalFilesInspected} files
              </h3>
              <ul className="mt-2.5 space-y-1.5">
                {analysis.manifest.sourcesAnalyzed.map((s, idx) => (
                  <li key={idx} className="chroma-card-subtle flex justify-between gap-2 px-3 py-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>{s.details}</span>
                  </li>
                ))}
              </ul>
              {analysis.manifest.unsupportedFormats.length > 0 && (
                <p className="mt-2 text-[11px]" style={{ color: "var(--chroma-warning)" }}>
                  Unsupported: {analysis.manifest.unsupportedFormats.map((u) => u.name).join(", ")}
                </p>
              )}
              {analysis.manifest.limitations.length > 0 && (
                <p className="mt-2 text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  {analysis.manifest.limitations[0]}
                </p>
              )}
            </div>
          )}

          {analysis.repositoryContext && (
            <div className="chroma-card p-5 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Repository Architecture
              </span>
              <h3 className="mt-1 text-sm font-semibold">
                {analysis.repositoryContext.framework} ({analysis.repositoryContext.language}) • {analysis.repositoryContext.stylingApproach}
              </h3>
              <dl className="mt-3 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt style={{ color: "var(--chroma-ink-muted)" }}>Routes/Pages</dt>
                  <dd className="font-mono text-[11px]">{analysis.repositoryContext.pagesAndRoutes.length} discovered</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt style={{ color: "var(--chroma-ink-muted)" }}>Components</dt>
                  <dd className="font-mono text-[11px] truncate max-w-[260px]">
                    {analysis.repositoryContext.componentNames.slice(0, 6).join(", ") || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt style={{ color: "var(--chroma-ink-muted)" }}>Design Files</dt>
                  <dd className="font-mono text-[11px] truncate max-w-[260px]">
                    {analysis.repositoryContext.designSystemFiles.slice(0, 4).join(", ") || "—"}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}

      {/* Status & Quality Dimensions Banner */}
      {(extraction.status !== "success" || analysis.capture) && (
        <div
          className="chroma-card space-y-2 p-4"
          style={{ borderColor: extraction.status !== "success" ? "var(--chroma-warning)" : "var(--chroma-border)" }}
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0"
              style={{ color: extraction.status !== "success" ? "var(--chroma-warning)" : "var(--chroma-accent)" }}
            />
            <div className="flex-1">
              <p className="text-sm font-semibold">
                Capture Status: {extraction.status.toUpperCase()} ({extraction.captureMethod})
                {analysis.capture ? ` • ${analysis.capture.lifecycleState}` : ""}
              </p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
                {extraction.statusMessage}
              </p>
              {analysis.capture?.quality && (
                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[10px]">
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    Browser: {analysis.capture.quality.browserRenderingCompleted ? "YES" : "NO"}
                  </span>
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    DOM: {analysis.capture.quality.domExtractionCompleted ? "YES" : "NO"}
                  </span>
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    CSS: {analysis.capture.quality.cssExtractionCompleted ? "YES" : "NO"}
                  </span>
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    Screenshot: {analysis.capture.quality.screenshotCaptured ? "YES" : "NO"}
                  </span>
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    Elements Mapped: {analysis.capture.quality.elementMappingCoverage}%
                  </span>
                  <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                    Responsive: {analysis.capture.quality.responsiveCaptureCoverage ? "YES" : "NO"}
                  </span>
                  {extraction.technical?.animations && extraction.technical.animations.libraries.length > 0 && (
                    <span className="rounded border px-2 py-0.5" style={{ borderColor: "var(--chroma-border)" }}>
                      Motion: {extraction.technical.animations.libraries.join(", ")}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Brand & Context Summary */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="chroma-card p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="font-mono text-[11px] uppercase tracking-wider"
              style={{ color: "var(--chroma-ink-muted)" }}
            >
              Brand & Semantic Intelligence
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums"
              style={{
                backgroundColor: "var(--chroma-surface-subtle)",
                color: "var(--chroma-ink)",
              }}
            >
              Confidence {Math.round(brand.overallConfidence * 100)}%
            </span>
          </div>

          <h2 className="mt-2 text-xl font-semibold tracking-tight">
            {extraction.content.title || extraction.hostname}
          </h2>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
            {brand.summaryNarrative}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="chroma-card-subtle p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Primary Industry
              </p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-sm font-semibold">{brand.primaryIndustry.label}</span>
                <span className="font-mono text-xs tabular-nums">
                  {Math.round(brand.primaryIndustry.confidence * 100)}%
                </span>
              </div>
              {brand.isMixedCategory && brand.secondaryIndustries.length > 0 && (
                <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Mixed overlap: {brand.secondaryIndustries.map((s) => `${s.label} (${Math.round(s.confidence * 100)}%)`).join(", ")}
                </p>
              )}
            </div>

            <div className="chroma-card-subtle p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Business Model & Tone
              </p>
              <p className="mt-1 text-sm font-semibold">{brand.businessModel}</p>
              <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
                {brand.emotionalTone}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Target Audience Hypothesis (Inferred)
              </p>
              <p className="mt-1 text-sm" style={{ color: "var(--chroma-ink-secondary)" }}>
                {brand.targetAudience}
              </p>
            </div>
            {brand.conversionGoals && brand.conversionGoals.length > 0 && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                  Conversion & UX Goals
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
                  {brand.conversionGoals.join(" • ")}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {brand.personalities.map((p) => (
              <span
                key={p.trait}
                title={p.reason}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <span>{p.trait}</span>
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  {Math.round(p.confidence * 100)}%
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Structural & Technical Telemetry */}
        <div className="chroma-card p-6">
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Observed Architecture
          </span>
          <h3 className="mt-1 text-base font-semibold">DOM & Typography Telemetry</h3>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="chroma-card-subtle p-2.5">
              <dt style={{ color: "var(--chroma-ink-muted)" }}>DOM Nodes</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {extraction.structure.domNodes}
              </dd>
            </div>
            <div className="chroma-card-subtle p-2.5">
              <dt style={{ color: "var(--chroma-ink-muted)" }}>CSS Variables</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {Object.keys(extraction.visual.cssVariables).length}
              </dd>
            </div>
            <div className="chroma-card-subtle p-2.5">
              <dt style={{ color: "var(--chroma-ink-muted)" }}>Buttons / CTAs</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {extraction.structure.buttonCount}
              </dd>
            </div>
            <div className="chroma-card-subtle p-2.5">
              <dt style={{ color: "var(--chroma-ink-muted)" }}>Consistency</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {audit.consistencyScore}/100
              </dd>
            </div>
          </dl>

          <div className="mt-4 space-y-2 text-xs">
            <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
              Detected Fonts
            </p>
            {extraction.visual.fonts.length > 0 ? (
              extraction.visual.fonts.map((f, idx) => (
                <div
                  key={`${f.family}-${idx}`}
                  className="flex items-center justify-between border-b pb-1.5"
                  style={{ borderColor: "var(--chroma-border)" }}
                >
                  <span className="font-medium truncate">{f.family}</span>
                  <span className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {f.usage} • {f.sampleSizePx}px
                  </span>
                </div>
              ))
            ) : (
              <p style={{ color: "var(--chroma-ink-muted)" }}>No font metadata extracted.</p>
            )}
          </div>

          <div className="mt-4 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            <span className="font-medium">Capture Method:</span>{" "}
            <span className="font-mono">{extraction.captureMethod}</span>
            {extraction.structure.responsiveViewportChecked && (
              <p className="mt-1">
                Mobile overflow:{" "}
                <span className="font-mono">
                  {extraction.structure.mobileOverflowDetected ? "Detected" : "Clean"}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Observed Facts vs AI Inferences */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="chroma-card p-6">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
            <h3 className="text-sm font-semibold">Observed Website Facts</h3>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            Directly extracted from HTML DOM, computed styles, and rendered viewport pixels.
          </p>
          <ul className="mt-4 space-y-2.5">
            {brand.observedFacts.map((item, idx) => (
              <li key={idx} className="chroma-card-subtle p-3 text-xs">
                <p className="font-medium">{item.claim}</p>
                <p className="mt-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  Source: {item.source}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="chroma-card p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
            <h3 className="text-sm font-semibold">Inferred Hypotheses (AI & Heuristics)</h3>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            Probabilistic semantic conclusions; clearly separated from observed facts.
          </p>
          <ul className="mt-4 space-y-2.5">
            {brand.inferredHypotheses.map((item, idx) => (
              <li key={idx} className="chroma-card-subtle p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{item.claim}</p>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                    {Math.round(item.confidence * 100)}%
                  </span>
                </div>
                <p className="mt-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  Evidence: {item.source}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Existing Color Extraction & Visual Audit */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="chroma-card p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
              <h3 className="text-sm font-semibold">Existing Extracted Palette</h3>
            </div>
            <span className="font-mono text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              {audit.distinctHueCount} hues • {Math.round(audit.neutralProportion * 100)}% neutral
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {extraction.visual.extractedColors.slice(0, 9).map((c) => (
              <div key={c.hex} className="chroma-card-subtle flex items-center gap-2.5 p-2">
                <span
                  className="h-8 w-8 shrink-0 rounded-md border"
                  style={{ backgroundColor: c.hex, borderColor: "var(--chroma-border-strong)" }}
                />
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold">{c.hex}</p>
                  <p className="truncate text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {c.inferredRole} • {c.percentage}%
                  </p>
                </div>
              </div>
            ))}
          </div>

          {extraction.visual.imageDominantColors && extraction.visual.imageDominantColors.length > 0 && (
            <div className="mt-4">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Separated Image-Dominant Colors (Excluded from UI System)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {extraction.visual.imageDominantColors.map((sc) => (
                  <div
                    key={sc.hex}
                    className="flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px]"
                    style={{ borderColor: "var(--chroma-border)" }}
                  >
                    <span
                      className="h-3 w-3 rounded-full border"
                      style={{ backgroundColor: sc.hex, borderColor: "var(--chroma-border-strong)" }}
                    />
                    <span className="font-mono">{sc.hex}</span>
                    <span style={{ color: "var(--chroma-ink-muted)" }}>{sc.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {extraction.technical && (
            <div className="mt-4 space-y-2 border-t pt-3 text-xs" style={{ borderColor: "var(--chroma-border)" }}>
              {extraction.technical.repeatedPatterns.length > 0 && (
                <p style={{ color: "var(--chroma-ink-secondary)" }}>
                  <span className="font-semibold">Repeated Patterns:</span>{" "}
                  {extraction.technical.repeatedPatterns.join(" • ")}
                </p>
              )}
              {extraction.technical.svgColors.length > 0 && (
                <p style={{ color: "var(--chroma-ink-secondary)" }}>
                  <span className="font-semibold">SVG Fill/Stroke:</span>{" "}
                  <span className="font-mono text-[11px]">
                    {extraction.technical.svgColors.slice(0, 5).map((s) => `${s.hex} (${s.kind})`).join(", ")}
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Visual Strengths & Weaknesses */}
        <div className="chroma-card p-6">
          <h3 className="text-sm font-semibold">Current Color System Diagnosis</h3>
          <div className="mt-4 space-y-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-success)" }}>
                Observed Strengths
              </p>
              <ul className="mt-1.5 space-y-1.5 text-xs">
                {audit.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-success)" }} />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-warning)" }}>
                Diagnosed Weaknesses & Risks
              </p>
              <ul className="mt-1.5 space-y-1.5 text-xs">
                {audit.weaknesses.map((w, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-warning)" }} />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Captured Screenshots if present */}
      {extraction.visual.desktopScreenshotDataUrl && (
        <div className="chroma-card p-6">
          <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Isolated Browser Capture Evidence
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-4">
            <div className="overflow-hidden rounded-xl border md:col-span-3" style={{ borderColor: "var(--chroma-border)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={extraction.visual.desktopScreenshotDataUrl}
                alt={`Desktop capture of ${extraction.hostname}`}
                className="w-full object-cover"
              />
            </div>
            {extraction.visual.mobileScreenshotDataUrl && (
              <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--chroma-border)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={extraction.visual.mobileScreenshotDataUrl}
                  alt={`Mobile capture of ${extraction.hostname}`}
                  className="w-full object-cover"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
