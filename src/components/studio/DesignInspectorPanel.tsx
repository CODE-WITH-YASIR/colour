"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, ShieldAlert, ShieldCheck, Sliders } from "lucide-react";
import { getContrastRatio } from "@/lib/color/metrics";
import { AdvancedColorPicker } from "./AdvancedColorPicker";
import { ColourVariationPanel } from "./ColourVariationPanel";
import type {
  DiscoveredElementNode,
  ElementOverride,
  SemanticTokenSet,
} from "@/types/chroma";

interface DesignInspectorPanelProps {
  element: DiscoveredElementNode;
  override?: ElementOverride;
  activeTokens: SemanticTokenSet;
  recentColors: string[];
  favoriteColors: string[];
  onSetProperty: (
    property: keyof Omit<ElementOverride, "elementId" | "selector" | "label">,
    value: string | number
  ) => void;
  onResetProperty: (
    property: keyof Omit<ElementOverride, "elementId" | "selector" | "label">
  ) => void;
  onResetElement: () => void;
  onToggleFavorite: (hex: string) => void;
}

type ColorPropKey = "background" | "text" | "border" | "hover" | "active" | "focus" | "disabled" | "svgFill" | "svgStroke";

const COLOR_PROPERTY_DEFS: Array<{ key: ColorPropKey; label: string }> = [
  { key: "background", label: "Background" },
  { key: "text", label: "Text Color" },
  { key: "border", label: "Border Color" },
  { key: "hover", label: "Hover State" },
  { key: "active", label: "Active State" },
  { key: "focus", label: "Focus Ring" },
  { key: "disabled", label: "Disabled State" },
  { key: "svgFill", label: "SVG Fill" },
  { key: "svgStroke", label: "SVG Stroke" },
];

export function DesignInspectorPanel({
  element,
  override,
  activeTokens,
  recentColors,
  favoriteColors,
  onSetProperty,
  onResetProperty,
  onResetElement,
  onToggleFavorite,
}: DesignInspectorPanelProps) {
  const [activeProp, setActiveProp] = useState<ColorPropKey>("background");

  const resolveDefaultHex = (prop: ColorPropKey): string => {
    if (override?.[prop]) return override[prop]!;
    if (element.properties[prop]) return element.properties[prop]!;
    if (prop === "background") {
      if (element.category === "Buttons") return activeTokens.cta.hex;
      if (element.category === "Cards" || element.category === "Header" || element.category === "Footer") {
        return activeTokens.surface.hex;
      }
      return activeTokens.background.hex;
    }
    if (prop === "text") {
      if (element.category === "Buttons") return activeTokens.ctaText.hex;
      if (element.category === "Links") return activeTokens.primary.hex;
      return activeTokens.bodyText.hex;
    }
    if (prop === "border") return activeTokens.border.hex;
    if (prop === "hover") return activeTokens.ctaHover.hex;
    if (prop === "focus") return activeTokens.focusRing.hex;
    if (prop === "disabled") return activeTokens.disabledBg.hex;
    return activeTokens.primary.hex;
  };

  const activeHex = resolveDefaultHex(activeProp);
  const effectiveBg = override?.background ?? resolveDefaultHex("background");
  const effectiveText = override?.text ?? resolveDefaultHex("text");
  const pairRatio = useMemo(
    () => getContrastRatio(effectiveText, effectiveBg),
    [effectiveText, effectiveBg]
  );

  const visibleColorProps = COLOR_PROPERTY_DEFS.filter(({ key }) => {
    if (element.category === "Charts") return key === "svgFill" || key === "svgStroke" || key === "background";
    if (element.category === "Buttons" || element.category === "States") return key !== "svgFill" && key !== "svgStroke";
    return ["background", "text", "border", "hover", "focus"].includes(key);
  });

  const currentAlpha = override?.opacity ?? element.properties.opacity ?? 1;
  const currentRadius = override?.borderRadius ?? element.properties.borderRadius ?? "8px";

  const presetGradients = [
    `linear-gradient(135deg, ${activeTokens.background.hex} 0%, ${activeTokens.surface.hex} 100%)`,
    `linear-gradient(120deg, ${activeTokens.primary.hex} 0%, ${activeTokens.accent.hex} 100%)`,
    `linear-gradient(135deg, ${activeTokens.surface.hex} 0%, ${activeTokens.elevatedSurface.hex} 100%)`,
  ];

  return (
    <div className="chroma-card flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: "var(--chroma-border)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
            <span className="truncate text-xs font-semibold">{element.label}</span>
          </div>
          <p className="truncate font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
            {element.selector}
          </p>
        </div>

        {override && (
          <button
            type="button"
            onClick={onResetElement}
            className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium"
            style={{ borderColor: "var(--chroma-border)" }}
            title="Reset all overrides on this element"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        {/* Element Accessibility Readout */}
        <div className="chroma-card-subtle flex items-center justify-between p-2.5">
          <span className="flex items-center gap-1.5 font-medium">
            {pairRatio >= 4.5 ? (
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--chroma-success)" }} />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" style={{ color: "var(--chroma-warning)" }} />
            )}
            <span>Text / Bg Contrast</span>
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {pairRatio.toFixed(2)}:1 {pairRatio >= 4.5 ? "(AA)" : "(Low)"}
          </span>
        </div>

        {/* Editable Property Selector Pills */}
        <div className="space-y-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Color Properties
          </span>
          <div className="space-y-1">
            {visibleColorProps.map(({ key, label }) => {
              const hex = resolveDefaultHex(key);
              const isEdited = Boolean(override?.[key]);
              const isSelected = activeProp === key;
              return (
                <div
                  key={key}
                  onClick={() => setActiveProp(key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setActiveProp(key);
                  }}
                  className="flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5"
                  style={{
                    borderColor: isSelected ? "var(--chroma-accent)" : "var(--chroma-border)",
                    backgroundColor: isSelected ? "var(--chroma-surface-subtle)" : "transparent",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded border"
                      style={{ backgroundColor: hex, borderColor: "var(--chroma-border-strong)" }}
                    />
                    <span className="font-medium">{label}</span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px]">{hex}</span>
                    {isEdited && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onResetProperty(key);
                        }}
                        title={`Reset ${label}`}
                        className="rounded p-0.5 hover:bg-black/5"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Radius, Opacity & Gradient Controls */}
        {(element.category === "Buttons" || element.category === "Cards" || element.category === "Hero" || element.category === "Forms") && (
          <div className="chroma-card-subtle space-y-2 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                RADIUS
              </span>
              <select
                aria-label="Border radius"
                value={currentRadius}
                onChange={(e) => onSetProperty("borderRadius", e.target.value)}
                className="rounded border px-2 py-0.5 font-mono text-[11px]"
                style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
              >
                {["0px", "4px", "8px", "12px", "16px", "9999px"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {element.category === "Hero" && (
              <div>
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  HERO GRADIENT PRESETS
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {presetGradients.map((g, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onSetProperty("gradient", g)}
                      className="h-7 rounded border"
                      style={{ background: g, borderColor: "var(--chroma-border-strong)" }}
                      title={`Apply gradient ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Synchronized Advanced Color Picker */}
        <div className="border-t pt-3" style={{ borderColor: "var(--chroma-border)" }}>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Editing: {COLOR_PROPERTY_DEFS.find((p) => p.key === activeProp)?.label}
          </p>
          <AdvancedColorPicker
            value={activeHex}
            alpha={currentAlpha}
            recentColors={recentColors}
            favoriteColors={favoriteColors}
            onChange={(hex, alpha) => {
              onSetProperty(activeProp, hex);
              if (typeof alpha === "number" && alpha !== currentAlpha) {
                onSetProperty("opacity", alpha);
              }
            }}
            onToggleFavorite={onToggleFavorite}
          />
        </div>

        {/* Live Colour Variation & DNA Workspace */}
        <div className="border-t pt-3" style={{ borderColor: "var(--chroma-border)" }}>
          <ColourVariationPanel
            seedHex={activeHex}
            onSelectColor={(hex) => onSetProperty(activeProp, hex)}
          />
        </div>
      </div>
    </div>
  );
}
