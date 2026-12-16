"use client";

import React, { useState } from "react";
import { Check, Lock, RefreshCw, Unlock } from "lucide-react";
import { formatHslCss, formatOklchCss, formatRgbCss } from "@/lib/color/spaces";
import type { RecommendedPalette, ScaleStep, SemanticRoleKey } from "@/types/chroma";

interface Props {
  palette: RecommendedPalette;
  isRegenerating: boolean;
  onToggleLock: (role: SemanticRoleKey) => void;
  onEditHex: (role: SemanticRoleKey, hex: string) => void;
  onRegenerateUnlocked: () => void;
}

const ROLE_LABELS: Array<{ key: SemanticRoleKey; label: string; group: string }> = [
  { key: "primary", label: "Primary Brand", group: "Brand" },
  { key: "secondary", label: "Secondary Brand", group: "Brand" },
  { key: "accent", label: "Accent Highlight", group: "Brand" },
  { key: "background", label: "Page Background", group: "Surfaces" },
  { key: "surface", label: "Card Surface", group: "Surfaces" },
  { key: "elevatedSurface", label: "Elevated Surface", group: "Surfaces" },
  { key: "border", label: "Hairline Border", group: "Surfaces" },
  { key: "headingText", label: "Heading Text", group: "Typography" },
  { key: "bodyText", label: "Body Text", group: "Typography" },
  { key: "mutedText", label: "Muted / Meta Text", group: "Typography" },
  { key: "cta", label: "CTA Background", group: "Interactive" },
  { key: "ctaHover", label: "CTA Hover", group: "Interactive" },
  { key: "ctaText", label: "CTA Label", group: "Interactive" },
  { key: "focusRing", label: "Focus Ring", group: "Interactive" },
  { key: "success", label: "Success State", group: "Semantics" },
  { key: "warning", label: "Warning State", group: "Semantics" },
  { key: "error", label: "Error State", group: "Semantics" },
  { key: "disabledBg", label: "Disabled Surface", group: "Semantics" },
  { key: "disabledText", label: "Disabled Text", group: "Semantics" },
];

const SCALE_STEPS: ScaleStep[] = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];

export function ColorEditorView({
  palette,
  isRegenerating,
  onToggleLock,
  onEditHex,
  onRegenerateUnlocked,
}: Props) {
  const [draftHexes, setDraftHexes] = useState<Record<string, string>>({});
  const [copiedScaleHex, setCopiedScaleHex] = useState<string | null>(null);

  const commitHex = (role: SemanticRoleKey, raw: string) => {
    const clean = raw.trim().startsWith("#") ? raw.trim() : `#${raw.trim()}`;
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      onEditHex(role, clean.toUpperCase());
      setDraftHexes((prev) => {
        const copy = { ...prev };
        delete copy[role];
        return copy;
      });
    }
  };

  const copyHex = async (hex: string) => {
    await navigator.clipboard.writeText(hex);
    setCopiedScaleHex(hex);
    setTimeout(() => setCopiedScaleHex(null), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="chroma-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Interactive Token Editor • {palette.name}
          </span>
          <h2 className="mt-0.5 text-lg font-semibold">
            Lock Anchors, Edit HEX & Regenerate Unlocked Roles
          </h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Locked roles ({palette.lockedRoles.length}/19) remain preserved while unlocked tokens re-harmonize in OKLCH space.
          </p>
        </div>

        <button
          type="button"
          onClick={onRegenerateUnlocked}
          disabled={isRegenerating}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-60"
          style={{ backgroundColor: "var(--chroma-accent)" }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRegenerating ? "animate-spin" : ""}`} />
          <span>{isRegenerating ? "Regenerating..." : "Regenerate Unlocked Colors"}</span>
        </button>
      </div>

      {/* Semantic Token Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ROLE_LABELS.map(({ key, label, group }) => {
          const token = palette.tokens[key];
          const isLocked = palette.lockedRoles.includes(key);
          const inputVal = draftHexes[key] ?? token.hex;

          return (
            <div key={key} className="chroma-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                    {group} • --color-{key}
                  </span>
                  <h3 className="text-sm font-semibold">{label}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleLock(key)}
                  aria-label={isLocked ? `Unlock ${label}` : `Lock ${label}`}
                  className="rounded-md border p-1.5 transition-colors"
                  style={{
                    borderColor: isLocked ? "var(--chroma-accent)" : "var(--chroma-border)",
                    color: isLocked ? "var(--chroma-accent)" : "var(--chroma-ink-muted)",
                  }}
                >
                  {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="mt-3 flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label={`Color picker for ${label}`}
                  value={token.hex}
                  onChange={(e) => onEditHex(key, e.target.value.toUpperCase())}
                  className="h-10 w-12 cursor-pointer rounded-md border bg-transparent p-0.5"
                  style={{ borderColor: "var(--chroma-border-strong)" }}
                />
                <input
                  type="text"
                  value={inputVal}
                  aria-label={`HEX value for ${label}`}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraftHexes((prev) => ({ ...prev, [key]: v }));
                    if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                      commitHex(key, v);
                    }
                  }}
                  onBlur={() => commitHex(key, inputVal)}
                  className="w-full rounded-lg border px-2.5 py-2 font-mono text-xs font-semibold uppercase"
                  style={{
                    borderColor: "var(--chroma-border-strong)",
                    backgroundColor: "var(--chroma-surface-subtle)",
                  }}
                />
              </div>

              <div className="mt-2.5 space-y-0.5 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                <p>{formatOklchCss(token.oklch)}</p>
                <p>{formatRgbCss(token.rgb)} • {formatHslCss(token.hsl)}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 50-950 OKLCH Tonal Scales */}
      <div className="chroma-card p-6">
        <h3 className="text-sm font-semibold">Perceptual OKLCH Tonal Scales (50–950)</h3>
        <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
          Generated with chroma tapering at extreme lightness stops to avoid clipped or muddy edges. Click any stop to copy HEX.
        </p>

        <div className="mt-4 space-y-4">
          {(["primary", "secondary", "accent", "neutral"] as const).map((group) => (
            <div key={group}>
              <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
                {group}
              </p>
              <div className="grid grid-cols-11 gap-1.5">
                {SCALE_STEPS.map((step) => {
                  const hex = palette.scales[group][step];
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => copyHex(hex)}
                      className="group flex flex-col items-center rounded-lg border p-1 text-center transition-transform hover:-translate-y-0.5"
                      style={{ borderColor: "var(--chroma-border)" }}
                      title={`${group}-${step}: ${hex}`}
                    >
                      <div className="h-8 w-full rounded" style={{ backgroundColor: hex }} />
                      <span className="mt-1 font-mono text-[10px] font-medium">{step}</span>
                      <span className="hidden font-mono text-[9px] sm:inline" style={{ color: "var(--chroma-ink-muted)" }}>
                        {copiedScaleHex === hex ? (
                          <span className="inline-flex items-center gap-0.5" style={{ color: "var(--chroma-success)" }}>
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        ) : (
                          hex
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
