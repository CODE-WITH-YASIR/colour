"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Search, Sparkles, Star } from "lucide-react";
import { queryInfiniteColors } from "@/lib/color/explorer";
import { formatHslCss, formatHsvCss, formatLchCss, formatOklchCss, formatRgbCss, toColorCoordinates } from "@/lib/color/spaces";
import { ColourVariationPanel } from "./ColourVariationPanel";
import type { ColorCoordinates, ColorFamily } from "@/types/chroma";

interface InfiniteColourExplorerProps {
  recentColors?: string[];
  favoriteColors?: string[];
  onApplyColor?: (hex: string) => void;
  onToggleFavorite?: (hex: string) => void;
}

const FAMILIES: Array<ColorFamily | "All"> = [
  "All", "Blue", "Indigo", "Violet", "Teal", "Cyan", "Green", "Amber", "Orange", "Coral", "Red", "Pink", "Neutral",
];

export function InfiniteColourExplorer({
  recentColors = [],
  favoriteColors = [],
  onApplyColor,
  onToggleFavorite,
}: InfiniteColourExplorerProps) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<ColorFamily | "All">("All");
  const [brightness, setBrightness] = useState<"All" | "Light" | "Medium" | "Dark">("All");
  const [saturation, setSaturation] = useState<"All" | "Neutral" | "Muted" | "Balanced" | "Vibrant">("All");
  const [temperature, setTemperature] = useState<"All" | "warm" | "cool" | "neutral">("All");
  const [similarToHex, setSimilarToHex] = useState<string | undefined>(undefined);
  const [collectionTab, setCollectionTab] = useState<"generated" | "saved" | "recent">("generated");
  const [page, setPage] = useState(1);
  const [selectedHex, setSelectedHex] = useState("#1E3A8A");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const explorerPage = useMemo(
    () =>
      queryInfiniteColors({
        query,
        family,
        brightness,
        saturation,
        temperature,
        similarToHex,
        page,
        pageSize: 48,
      }),
    [query, family, brightness, saturation, temperature, similarToHex, page]
  );

  const displayedItems: ColorCoordinates[] = useMemo(() => {
    if (collectionTab === "saved") {
      return favoriteColors.map((hex) => toColorCoordinates(hex));
    }
    if (collectionTab === "recent") {
      return recentColors.map((hex) => toColorCoordinates(hex));
    }
    return explorerPage.items;
  }, [collectionTab, explorerPage.items, favoriteColors, recentColors]);

  const selectedCoords = useMemo(() => {
    try {
      return toColorCoordinates(selectedHex);
    } catch {
      return toColorCoordinates("#1E3A8A");
    }
  }, [selectedHex]);

  const copyHex = async (hex: string) => {
    await navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1000);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left 8 Columns: Search, Filters & Paginated Continuous Grid */}
      <div className="space-y-4 lg:col-span-8">
        <div className="chroma-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-lg border p-0.5 text-xs" style={{ borderColor: "var(--chroma-border)" }}>
              {(
                [
                  { id: "generated", label: `All Generated (${explorerPage.totalVirtualColors})` },
                  { id: "saved", label: `Saved (${favoriteColors.length})` },
                  { id: "recent", label: `Recent (${recentColors.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCollectionTab(tab.id)}
                  className="rounded-md px-2.5 py-1 font-medium"
                  style={{
                    backgroundColor: collectionTab === tab.id ? "var(--chroma-surface-subtle)" : "transparent",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {similarToHex && (
              <button
                type="button"
                onClick={() => {
                  setSimilarToHex(undefined);
                  setPage(1);
                }}
                className="rounded-lg border px-2.5 py-1 font-mono text-[11px]"
                style={{ borderColor: "var(--chroma-accent)", color: "var(--chroma-accent)" }}
              >
                Similar to {similarToHex} ×
              </button>
            )}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--chroma-ink-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSimilarToHex(undefined);
                setPage(1);
              }}
              placeholder="Search HEX (#1E3A8A), RGB (30, 58, 138), Hue (240deg), or name (Cobalt, Sage, Terracotta)..."
              className="h-10 w-full rounded-lg border pl-9 pr-3 text-xs outline-none"
              style={{
                borderColor: "var(--chroma-border-strong)",
                backgroundColor: "var(--chroma-surface-subtle)",
              }}
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-4 text-xs">
            <select
              aria-label="Filter by color family"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value as ColorFamily | "All");
                setPage(1);
              }}
              className="rounded-lg border px-2.5 py-1.5"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            >
              {FAMILIES.map((f) => (
                <option key={f} value={f}>
                  Family: {f}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by brightness"
              value={brightness}
              onChange={(e) => {
                setBrightness(e.target.value as typeof brightness);
                setPage(1);
              }}
              className="rounded-lg border px-2.5 py-1.5"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            >
              <option value="All">Brightness: All</option>
              <option value="Light">Light (L ≥ 72%)</option>
              <option value="Medium">Medium</option>
              <option value="Dark">Dark (L &lt; 36%)</option>
            </select>

            <select
              aria-label="Filter by saturation"
              value={saturation}
              onChange={(e) => {
                setSaturation(e.target.value as typeof saturation);
                setPage(1);
              }}
              className="rounded-lg border px-2.5 py-1.5"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            >
              <option value="All">Saturation: All</option>
              <option value="Neutral">Neutral</option>
              <option value="Muted">Muted</option>
              <option value="Balanced">Balanced</option>
              <option value="Vibrant">Vibrant</option>
            </select>

            <select
              aria-label="Filter by temperature"
              value={temperature}
              onChange={(e) => {
                setTemperature(e.target.value as typeof temperature);
                setPage(1);
              }}
              className="rounded-lg border px-2.5 py-1.5"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            >
              <option value="All">Temp: All</option>
              <option value="warm">Warm</option>
              <option value="cool">Cool</option>
              <option value="neutral">Neutral</option>
            </select>
          </div>
        </div>

        {/* Paginated Color Grid */}
        {displayedItems.length === 0 ? (
          <div className="chroma-card p-8 text-center text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            No matching colors in this view. Try clearing filters or entering any valid HEX/RGB/Hue query.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
            {displayedItems.map((c) => {
              const isSelected = c.hex === selectedCoords.hex;
              return (
                <div
                  key={c.hex}
                  onClick={() => setSelectedHex(c.hex)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setSelectedHex(c.hex);
                  }}
                  className="chroma-card cursor-pointer overflow-hidden transition-transform hover:-translate-y-0.5"
                  style={{
                    borderColor: isSelected ? "var(--chroma-accent)" : "var(--chroma-border)",
                    boxShadow: isSelected ? "0 0 0 1px var(--chroma-accent)" : "none",
                  }}
                >
                  <div className="h-14 w-full" style={{ backgroundColor: c.hex }} />
                  <div className="p-2">
                    <p className="font-mono text-[11px] font-semibold">{c.hex}</p>
                    <p className="truncate text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      {c.closestName}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {collectionTab === "generated" && explorerPage.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono" style={{ color: "var(--chroma-ink-muted)" }}>
              Page {explorerPage.page} of {explorerPage.totalPages} ({explorerPage.totalVirtualColors} OKLCH coordinates)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={explorerPage.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 disabled:opacity-40"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={explorerPage.page >= explorerPage.totalPages}
                onClick={() => setPage((p) => Math.min(explorerPage.totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 disabled:opacity-40"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right 4 Columns: Selected Color Multi-Space Readout + Colour DNA */}
      <div className="space-y-4 lg:col-span-4">
        <div className="chroma-card space-y-3 p-4 text-xs">
          <div
            className="flex h-20 items-end justify-between rounded-xl border p-3"
            style={{ backgroundColor: selectedCoords.hex, borderColor: "var(--chroma-border-strong)" }}
          >
            <span
              className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
              style={{ backgroundColor: "rgba(255,255,255,0.88)", color: "#0B0D12" }}
            >
              {selectedCoords.hex}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => copyHex(selectedCoords.hex)}
                className="rounded bg-white/90 p-1.5 text-slate-900"
                title="Copy HEX"
              >
                {copiedHex === selectedCoords.hex ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(selectedCoords.hex)}
                  className="rounded bg-white/90 p-1.5 text-slate-900"
                  title="Save color"
                >
                  <Star
                    className="h-3.5 w-3.5"
                    fill={favoriteColors.includes(selectedCoords.hex) ? "#eab308" : "none"}
                  />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">{selectedCoords.closestName}</p>
              <p className="text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                {selectedCoords.family} • {selectedCoords.temperature}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSimilarToHex(selectedCoords.hex);
                setCollectionTab("generated");
                setPage(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            >
              <Sparkles className="h-3 w-3" />
              Similar Colors
            </button>
          </div>

          {onApplyColor && (
            <button
              type="button"
              onClick={() => onApplyColor(selectedCoords.hex)}
              className="w-full rounded-lg py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--chroma-accent)" }}
            >
              Apply {selectedCoords.hex} to Active Inspector Property
            </button>
          )}

          <dl className="space-y-1 rounded-lg border p-2.5 font-mono text-[10px]" style={{ borderColor: "var(--chroma-border)" }}>
            <div className="flex justify-between"><dt>HEX</dt><dd>{selectedCoords.hex}</dd></div>
            <div className="flex justify-between"><dt>RGB</dt><dd>{formatRgbCss(selectedCoords.rgb)}</dd></div>
            <div className="flex justify-between"><dt>HSL</dt><dd>{formatHslCss(selectedCoords.hsl)}</dd></div>
            {selectedCoords.hsv && <div className="flex justify-between"><dt>HSV</dt><dd>{formatHsvCss(selectedCoords.hsv)}</dd></div>}
            {selectedCoords.lch && <div className="flex justify-between"><dt>LCH</dt><dd>{formatLchCss(selectedCoords.lch)}</dd></div>}
            <div className="flex justify-between"><dt>OKLCH</dt><dd>{formatOklchCss(selectedCoords.oklch)}</dd></div>
            <div className="flex justify-between">
              <dt>CIELAB</dt>
              <dd>lab({selectedCoords.lab.l} {selectedCoords.lab.a} {selectedCoords.lab.b})</dd>
            </div>
          </dl>
        </div>

        <div className="chroma-card p-4">
          <ColourVariationPanel
            seedHex={selectedCoords.hex}
            onSelectColor={(hex) => setSelectedHex(hex)}
          />
        </div>
      </div>
    </div>
  );
}
