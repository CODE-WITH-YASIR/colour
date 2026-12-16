"use client";

import React, { useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  Moon,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Sun,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { RecommendedPalette, SemanticRoleKey } from "@/types/chroma";

interface Props {
  palettes: RecommendedPalette[];
  alternativePalettes?: RecommendedPalette[];
  selectedId: string;
  useCounterpartTheme: boolean;
  isRegeneratingAll?: boolean;
  onToggleCounterpartTheme: () => void;
  onSelect: (id: string) => void;
  onFeedback: (palette: RecommendedPalette, signal: "like" | "reject") => void;
  onSavePalette: (palette: RecommendedPalette) => void;
  onRegenerateAll?: () => void;
}

const PREVIEW_ROLES: Array<{ key: SemanticRoleKey; label: string }> = [
  { key: "background", label: "Background" },
  { key: "surface", label: "Surface" },
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "accent", label: "Accent" },
  { key: "cta", label: "CTA" },
  { key: "headingText", label: "Heading" },
  { key: "bodyText", label: "Body" },
];

export function PaletteRecommendationsView({
  palettes,
  alternativePalettes = [],
  selectedId,
  useCounterpartTheme,
  isRegeneratingAll = false,
  onToggleCounterpartTheme,
  onSelect,
  onFeedback,
  onSavePalette,
  onRegenerateAll,
}: Props) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [savedToastId, setSavedToastId] = useState<string | null>(null);
  const [showAlternatives, setShowAlternatives] = useState(false);

  const activePalette = palettes.find((p) => p.id === selectedId) ?? palettes[0];
  if (!activePalette) return null;

  const activeTokens = useCounterpartTheme
    ? activePalette.counterpartTokens
    : activePalette.tokens;

  const copyHex = async (hex: string) => {
    await navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1200);
  };

  const handleSave = (p: RecommendedPalette) => {
    onSavePalette(p);
    setSavedToastId(p.id);
    setTimeout(() => setSavedToastId(null), 1800);
  };

  const scoreMetrics = [
    { label: "Brand Relevance", value: activePalette.scores.brandRelevance },
    { label: "Industry Fit", value: activePalette.scores.industrySuitability },
    { label: "Audience Alignment", value: activePalette.scores.audienceAlignment },
    { label: "Color Harmony", value: activePalette.scores.colorHarmony },
    { label: "Perceptual Balance", value: activePalette.scores.perceptualBalance },
    { label: "Visual Hierarchy", value: activePalette.scores.visualHierarchy },
    { label: "Text Readability", value: activePalette.scores.textReadability },
    { label: "Accessibility (WCAG)", value: activePalette.scores.accessibility },
  ];

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Engineered Color Directions ({palettes.length})
          </h2>
          <p className="text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            Ranked by deterministic WCAG 2.2 AA compliance, OKLCH balance, and domain suitability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRegenerateAll && (
            <button
              type="button"
              disabled={isRegeneratingAll}
              onClick={onRegenerateAll}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
              style={{
                borderColor: "var(--chroma-border-strong)",
                backgroundColor: "var(--chroma-surface)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRegeneratingAll ? "animate-spin" : ""}`} />
              <span>{isRegeneratingAll ? "Exploring Space..." : "Regenerate 5 Directions"}</span>
            </button>
          )}

          {alternativePalettes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAlternatives((v) => !v)}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium"
              style={{
                borderColor: "var(--chroma-border-strong)",
                backgroundColor: "var(--chroma-surface)",
              }}
            >
              {showAlternatives ? "Hide Alternatives" : `Explore More (${alternativePalettes.length})`}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCounterpartTheme}
            className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
            style={{
              borderColor: "var(--chroma-border-strong)",
              backgroundColor: "var(--chroma-surface)",
            }}
          >
            {useCounterpartTheme ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>
              Viewing{" "}
              {useCounterpartTheme
                ? activePalette.themePolarity === "light"
                  ? "Dark Counterpart"
                  : "Light Counterpart"
                : `${activePalette.themePolarity === "light" ? "Light" : "Dark"} Primary`}
            </span>
          </button>
        </div>
      </div>

      {/* 5 Palette Direction Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {palettes.map((p) => {
          const isSelected = p.id === activePalette.id;
          const t = useCounterpartTheme ? p.counterpartTokens : p.tokens;
          const a11y = useCounterpartTheme ? p.counterpartAccessibility : p.accessibility;
          return (
            <div
              key={p.id}
              onClick={() => onSelect(p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(p.id);
              }}
              className="chroma-card cursor-pointer p-4 transition-all"
              style={{
                borderColor: isSelected ? "var(--chroma-accent)" : "var(--chroma-border)",
                boxShadow: isSelected ? "0 0 0 1px var(--chroma-accent)" : "none",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className="font-mono text-[10px] uppercase tracking-wider"
                    style={{ color: "var(--chroma-ink-muted)" }}
                  >
                    Rank #{p.rank} • {p.harmony}
                  </span>
                  <h3 className="mt-0.5 text-sm font-semibold">{p.name}</h3>
                </div>
                <span
                  className="rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: "var(--chroma-surface-subtle)",
                    color: "var(--chroma-ink)",
                  }}
                >
                  {p.scores.overallScore}
                </span>
              </div>

              {/* Mini Swatch Strip */}
              <div className="mt-3 flex h-10 overflow-hidden rounded-lg border" style={{ borderColor: "var(--chroma-border)" }}>
                {[t.background.hex, t.surface.hex, t.primary.hex, t.secondary.hex, t.accent.hex, t.headingText.hex].map(
                  (hex, idx) => (
                    <div key={idx} className="flex-1" style={{ backgroundColor: hex }} title={hex} />
                  )
                )}
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 font-medium">
                  {a11y.overallPass ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--chroma-success)" }} />
                      <span style={{ color: "var(--chroma-success)" }}>
                        WCAG AA {a11y.aaPassCount}/{a11y.totalChecks}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" style={{ color: "var(--chroma-danger)" }} />
                      <span style={{ color: "var(--chroma-danger)" }}>
                        {a11y.criticalFailures} AA Failures
                      </span>
                    </>
                  )}
                </span>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onFeedback(p, "like")}
                    aria-label="Like palette"
                    className="rounded p-1 hover:bg-black/5"
                    style={{ color: p.liked ? "var(--chroma-success)" : "var(--chroma-ink-muted)" }}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedback(p, "reject")}
                    aria-label="Reject palette"
                    className="rounded p-1 hover:bg-black/5"
                    style={{ color: p.rejected ? "var(--chroma-danger)" : "var(--chroma-ink-muted)" }}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(p)}
                    aria-label="Save palette"
                    className="rounded p-1 hover:bg-black/5"
                    style={{ color: savedToastId === p.id ? "var(--chroma-accent)" : "var(--chroma-ink-muted)" }}
                  >
                    {savedToastId === p.id ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Runner-up Alternatives (#6+) */}
      {showAlternatives && alternativePalettes.length > 0 && (
        <div className="chroma-card space-y-3 p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Additional Candidates from Search Space
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {alternativePalettes.slice(0, 5).map((alt) => {
              const t = alt.tokens;
              return (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => onSelect(alt.id)}
                  className="chroma-card-subtle p-3 text-left transition-colors hover:border-blue-600"
                >
                  <p className="truncate text-xs font-semibold">{alt.name}</p>
                  <p className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    Score {alt.scores.overallScore} • {alt.harmony}
                  </p>
                  <div className="mt-2 flex h-5 overflow-hidden rounded border" style={{ borderColor: "var(--chroma-border)" }}>
                    {[t.background.hex, t.surface.hex, t.primary.hex, t.accent.hex, t.bodyText.hex].map((hex, i) => (
                      <div key={i} className="flex-1" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Direction Deep Dive */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="chroma-card p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span
                className="font-mono text-[11px] uppercase tracking-wider"
                style={{ color: "var(--chroma-ink-muted)" }}
              >
                Selected Direction • {activePalette.direction}
              </span>
              <h3 className="mt-0.5 text-lg font-semibold">{activePalette.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => handleSave(activePalette)}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            >
              {savedToastId === activePalette.id ? (
                <>
                  <Check className="h-3.5 w-3.5" style={{ color: "var(--chroma-success)" }} />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>Save to Library</span>
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-sm leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
            {activePalette.rationale}
          </p>
          <p className="mt-2 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            {activePalette.suitabilityExplanation}
          </p>

          {/* Swatches Grid with 1-Click HEX Copy */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PREVIEW_ROLES.map(({ key, label }) => {
              const token = activeTokens[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => copyHex(token.hex)}
                  className="chroma-card-subtle group flex flex-col overflow-hidden text-left transition-transform hover:-translate-y-0.5"
                >
                  <div
                    className="h-14 w-full border-b"
                    style={{ backgroundColor: token.hex, borderColor: "var(--chroma-border)" }}
                  />
                  <div className="p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium">{label}</span>
                      {copiedHex === token.hex ? (
                        <Check className="h-3 w-3" style={{ color: "var(--chroma-success)" }} />
                      ) : (
                        <Copy className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-70" />
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs font-semibold">{token.hex}</p>
                    <p className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      L{Math.round(token.oklch.l * 100)} C{token.oklch.c.toFixed(2)} H{Math.round(token.oklch.h)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Design Reasoning & Extended Tokens */}
          {activePalette.designReasoning && (
            <div className="mt-5 chroma-card-subtle space-y-2 p-4 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                AI Design Reasoning ({activePalette.extendedTokens?.complexityTier ?? "standard"} token architecture)
              </p>
              <p><strong>Why it suits this site:</strong> {activePalette.designReasoning.whySuitsWebsite}</p>
              <p><strong>Accent rationale:</strong> {activePalette.designReasoning.accentSelectionReason}</p>
              <p><strong>Surface harmony:</strong> {activePalette.designReasoning.backgroundSurfaceHarmony}</p>
              {activePalette.extendedTokens && activePalette.extendedTokens.charts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>Chart Palette:</span>
                  {activePalette.extendedTokens.charts.map((ch, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px]" style={{ borderColor: "var(--chroma-border)" }}>
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: ch }} />
                      {ch}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Usage, Advantages, Drawbacks */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="chroma-card-subtle p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Recommended Token Usage
              </p>
              <dl className="mt-2.5 space-y-2 text-xs">
                {Object.entries(activePalette.recommendedUsage).map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-semibold">{k}</dt>
                    <dd style={{ color: "var(--chroma-ink-secondary)" }}>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="chroma-card-subtle p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                Tradeoffs & Evaluation
              </p>
              <ul className="mt-2.5 space-y-1.5 text-xs">
                {activePalette.advantages.map((adv, idx) => (
                  <li key={idx} style={{ color: "var(--chroma-ink-secondary)" }}>
                    + {adv}
                  </li>
                ))}
                {activePalette.drawbacks.map((drw, idx) => (
                  <li key={idx} style={{ color: "var(--chroma-warning)" }}>
                    − {drw}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Scoring Breakdown */}
        <div className="chroma-card p-6">
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Explainable Scoring Engine
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-base font-semibold">Composite Score</h3>
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {activePalette.scores.overallScore}
              <span className="text-xs font-normal" style={{ color: "var(--chroma-ink-muted)" }}>
                /100
              </span>
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
            {activePalette.scores.rankingExplanation}
          </p>

          <div className="mt-4 space-y-2.5">
            {scoreMetrics.map((m) => (
              <div key={m.label}>
                <div className="flex justify-between text-xs">
                  <span>{m.label}</span>
                  <span className="font-mono tabular-nums font-medium">{m.value}</span>
                </div>
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${m.value}%`,
                      backgroundColor: "var(--chroma-accent)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p
            className="mt-4 rounded-lg border p-2.5 text-[11px] leading-relaxed"
            style={{
              borderColor: "var(--chroma-border)",
              color: "var(--chroma-ink-muted)",
            }}
          >
            {activePalette.scores.heuristicDisclaimer}
          </p>
        </div>
      </div>
    </div>
  );
}
