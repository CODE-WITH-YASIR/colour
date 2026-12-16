"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { generateColourDna } from "@/lib/color/dna";
import { oklchToHex } from "@/lib/color/spaces";

interface ColourVariationPanelProps {
  seedHex: string;
  onSelectColor: (hex: string) => void;
}

export function ColourVariationPanel({
  seedHex,
  onSelectColor,
}: ColourVariationPanelProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"dna" | "harmonies" | "contrast">("dna");

  const dna = useMemo(() => generateColourDna(seedHex), [seedHex]);

  const copyHex = async (hex: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1000);
  };

  const variationGroups: Array<{ label: string; colors: typeof dna.variations.original }> = [
    { label: "Extremely Light", colors: dna.variations.extremelyLight },
    { label: "Soft Pastel", colors: dna.variations.softPastel },
    { label: "Neutral", colors: dna.variations.neutral },
    { label: "Original", colors: dna.variations.original },
    { label: "Rich", colors: dna.variations.rich },
    { label: "Deep", colors: dna.variations.deep },
    { label: "Extremely Dark", colors: dna.variations.extremelyDark },
    { label: "Muted", colors: dna.variations.muted },
    { label: "Vibrant", colors: dna.variations.vibrant },
    { label: "Warm Shifted", colors: dna.variations.warmShifted },
    { label: "Cool Shifted", colors: dna.variations.coolShifted },
  ];

  const harmonyGroups: Array<{ label: string; colors: typeof dna.harmonies.complementary }> = [
    { label: "Complementary", colors: dna.harmonies.complementary },
    { label: "Analogous", colors: dna.harmonies.analogous },
    { label: "Split Complementary", colors: dna.harmonies.splitComplementary },
    { label: "Triadic", colors: dna.harmonies.triadic },
    { label: "Tetradic", colors: dna.harmonies.tetradic },
    { label: "Monochromatic", colors: dna.harmonies.monochromatic },
  ];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
          <span className="font-semibold">Colour DNA & Variations</span>
        </div>
        <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
          {dna.seed.closestName}
        </span>
      </div>

      {/* Smooth OKLCH H / L / C Exploration Sliders */}
      <div className="chroma-card-subtle space-y-2 p-2.5">
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="w-6">L</span>
          <input
            type="range"
            aria-label="DNA Lightness explore"
            min={0.1}
            max={0.97}
            step={0.01}
            value={dna.seed.oklch.l}
            onChange={(e) =>
              onSelectColor(oklchToHex(Number(e.target.value), dna.seed.oklch.c, dna.seed.oklch.h))
            }
            className="h-1.5 flex-1 accent-blue-700"
          />
          <span className="w-9 text-right tabular-nums">{Math.round(dna.seed.oklch.l * 100)}%</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="w-6">C</span>
          <input
            type="range"
            aria-label="DNA Chroma explore"
            min={0}
            max={0.28}
            step={0.005}
            value={dna.seed.oklch.c}
            onChange={(e) =>
              onSelectColor(oklchToHex(dna.seed.oklch.l, Number(e.target.value), dna.seed.oklch.h))
            }
            className="h-1.5 flex-1 accent-blue-700"
          />
          <span className="w-9 text-right tabular-nums">{dna.seed.oklch.c.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="w-6">H</span>
          <input
            type="range"
            aria-label="DNA Hue explore"
            min={0}
            max={359}
            step={1}
            value={dna.seed.oklch.h}
            onChange={(e) =>
              onSelectColor(oklchToHex(dna.seed.oklch.l, dna.seed.oklch.c, Number(e.target.value)))
            }
            className="h-1.5 flex-1 accent-blue-700"
          />
          <span className="w-9 text-right tabular-nums">{Math.round(dna.seed.oklch.h)}°</span>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-lg border p-0.5 text-[11px]" style={{ borderColor: "var(--chroma-border)" }}>
        {(
          [
            { id: "dna", label: "11 DNA Scales" },
            { id: "harmonies", label: "Harmonies" },
            { id: "contrast", label: "Contrast-Safe" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className="rounded-md py-1 font-medium"
            style={{
              backgroundColor: activeTab === tab.id ? "var(--chroma-surface-subtle)" : "transparent",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "dna" && (
        <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
          {variationGroups.map((grp) => (
            <div key={grp.label}>
              <p className="mb-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                {grp.label}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {grp.colors.map((c, idx) => (
                  <button
                    key={`${grp.label}-${c.hex}-${idx}`}
                    type="button"
                    onClick={() => onSelectColor(c.hex)}
                    className="group flex items-center justify-between rounded border px-1.5 py-1 text-left transition-colors hover:border-blue-600"
                    style={{ borderColor: "var(--chroma-border)" }}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border"
                        style={{ backgroundColor: c.hex, borderColor: "var(--chroma-border-strong)" }}
                      />
                      <span className="truncate font-mono text-[10px]">{c.hex}</span>
                    </span>
                    <span
                      onClick={(e) => copyHex(c.hex, e)}
                      className="opacity-0 group-hover:opacity-80"
                      title="Copy HEX"
                    >
                      {copiedHex === c.hex ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === "harmonies" && (
        <div className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
          {harmonyGroups.map((grp) => (
            <div key={grp.label}>
              <p className="mb-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                {grp.label}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {grp.colors.map((c, idx) => (
                  <button
                    key={`${grp.label}-${c.hex}-${idx}`}
                    type="button"
                    onClick={() => onSelectColor(c.hex)}
                    className="flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px]"
                    style={{ borderColor: "var(--chroma-border)" }}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-sm border"
                      style={{ backgroundColor: c.hex, borderColor: "var(--chroma-border-strong)" }}
                    />
                    <span>{c.hex}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === "contrast" && (
        <div className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
          <div>
            <p className="mb-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
              Accessible Text on {dna.seed.hex}
            </p>
            <div className="space-y-1">
              {dna.accessibleTextPairings.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectColor(item.text.hex)}
                  className="flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left"
                  style={{ borderColor: "var(--chroma-border)" }}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-flex h-5 w-8 items-center justify-center rounded text-[10px] font-bold"
                      style={{ backgroundColor: dna.seed.hex, color: item.text.hex }}
                    >
                      Aa
                    </span>
                    <span className="font-mono text-[10px]">{item.text.hex}</span>
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: "var(--chroma-success)" }}>
                    {item.ratio.toFixed(1)}:1 ({item.level})
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
              Suitable Surface Pairings
            </p>
            <div className="space-y-1">
              {dna.suitableSurfaces.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectColor(item.surface.hex)}
                  className="flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left"
                  style={{ borderColor: "var(--chroma-border)" }}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded border"
                      style={{ backgroundColor: item.surface.hex, borderColor: "var(--chroma-border-strong)" }}
                    />
                    <span className="text-[11px]">{item.usage}</span>
                  </span>
                  <span className="font-mono text-[10px]">
                    {item.surface.hex} ({item.contrastWithSeed.toFixed(1)}:1)
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
