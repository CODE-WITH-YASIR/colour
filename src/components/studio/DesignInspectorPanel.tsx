"use client";

import React, { useMemo, useState } from "react";
import {
  Eye,
  EyeOff,
  Layout,
  Lock,
  Move,
  Palette,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Type,
  Unlock,
} from "lucide-react";
import { getContrastRatio } from "@/lib/color/metrics";
import type { EditableElementProperty } from "@/lib/editor/studio-reducer";
import { AdvancedColorPicker } from "./AdvancedColorPicker";
import { ColourVariationPanel } from "./ColourVariationPanel";
import type {
  DiscoveredElementNode,
  ElementOverride,
  ElementStyleProps,
  SemanticTokenSet,
} from "@/types/chroma";

interface DesignInspectorPanelProps {
  element: DiscoveredElementNode;
  override?: ElementOverride;
  activeTokens: SemanticTokenSet;
  recentColors: string[];
  favoriteColors: string[];
  isVisualOnly?: boolean;
  onSetProperty: (
    property: EditableElementProperty,
    value: string | number | boolean,
    viewport?: "desktop" | "tablet" | "mobile"
  ) => void;
  onResetProperty: (
    property: EditableElementProperty,
    viewport?: "desktop" | "tablet" | "mobile"
  ) => void;
  onResetElement: () => void;
  onToggleLock?: () => void;
  onToggleVisibility?: () => void;
  onToggleFavorite: (hex: string) => void;
}

type InspectorTab = "colour" | "type" | "layout" | "motion";
type ColorPropKey = "background" | "text" | "border" | "hover" | "active" | "focus" | "disabled" | "svgFill" | "svgStroke";
type ViewportScope = "desktop" | "tablet" | "mobile";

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
  isVisualOnly = false,
  onSetProperty,
  onResetProperty,
  onResetElement,
  onToggleLock,
  onToggleVisibility,
  onToggleFavorite,
}: DesignInspectorPanelProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("colour");
  const [activeProp, setActiveProp] = useState<ColorPropKey>("background");
  const [viewportScope, setViewportScope] = useState<ViewportScope>("desktop");

  const isLocked = Boolean(override?.locked);
  const isHidden = Boolean(override?.hidden);

  const scopedProps: ElementStyleProps = useMemo(() => {
    if (viewportScope === "tablet") return { ...override, ...override?.tablet };
    if (viewportScope === "mobile") return { ...override, ...override?.mobile };
    return override ?? {};
  }, [override, viewportScope]);

  const resolveDefaultHex = (prop: ColorPropKey): string => {
    if (scopedProps?.[prop]) return scopedProps[prop]!;
    if (element.properties[prop]) return element.properties[prop]!;
    if (prop === "background") {
      if (element.category === "Buttons" || element.category === "Cart" || element.category === "Announcement") {
        return activeTokens.cta.hex;
      }
      if (
        element.category === "Cards" ||
        element.category === "Header" ||
        element.category === "Footer" ||
        element.category === "Products"
      ) {
        return activeTokens.surface.hex;
      }
      return activeTokens.background.hex;
    }
    if (prop === "text") {
      if (element.category === "Buttons" || element.category === "Cart" || element.category === "Announcement") {
        return activeTokens.ctaText.hex;
      }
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
  const effectiveBg = scopedProps?.background ?? resolveDefaultHex("background");
  const effectiveText = scopedProps?.text ?? resolveDefaultHex("text");
  const pairRatio = useMemo(
    () => getContrastRatio(effectiveText, effectiveBg),
    [effectiveText, effectiveBg]
  );

  const visibleColorProps = COLOR_PROPERTY_DEFS.filter(({ key }) => {
    if (element.category === "Charts") return key === "svgFill" || key === "svgStroke" || key === "background";
    if (element.category === "Buttons" || element.category === "States" || element.category === "Cart") {
      return key !== "svgFill" && key !== "svgStroke";
    }
    return ["background", "text", "border", "hover", "focus"].includes(key);
  });

  const currentAlpha = scopedProps?.opacity ?? element.properties.opacity ?? 1;
  const currentRadius = scopedProps?.borderRadius ?? element.properties.borderRadius ?? "8px";

  const presetGradients = [
    `linear-gradient(135deg, ${activeTokens.background.hex} 0%, ${activeTokens.surface.hex} 100%)`,
    `linear-gradient(120deg, ${activeTokens.primary.hex} 0%, ${activeTokens.accent.hex} 100%)`,
    `linear-gradient(135deg, ${activeTokens.surface.hex} 0%, ${activeTokens.elevatedSurface.hex} 100%)`,
  ];

  const isLeafEditableText =
    !isVisualOnly &&
    ["Typography", "Buttons", "Links", "Announcement", "Cart", "Pricing"].includes(element.category);

  const isMediaEditable =
    !isVisualOnly &&
    (element.category === "Images" || element.category === "Hero" || element.category === "Products");

  const setProp = (prop: EditableElementProperty, value: string | number | boolean) => {
    if (isLocked) return;
    onSetProperty(prop, value, viewportScope);
  };

  return (
    <div className="chroma-card flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: "var(--chroma-border)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />
            <span className="truncate text-xs font-semibold">{element.label}</span>
          </div>
          <p className="truncate font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
            {element.category} • {element.selector}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onToggleVisibility && element.id !== "el-website" && (
            <button
              type="button"
              disabled={isLocked}
              onClick={onToggleVisibility}
              className="rounded border p-1 disabled:opacity-40"
              style={{ borderColor: "var(--chroma-border)" }}
              title={isHidden ? "Show element" : "Hide element"}
              aria-label={isHidden ? "Show element" : "Hide element"}
            >
              {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              className="rounded border p-1"
              style={{
                borderColor: isLocked ? "var(--chroma-accent)" : "var(--chroma-border)",
                color: isLocked ? "var(--chroma-accent)" : undefined,
              }}
              title={isLocked ? "Unlock element" : "Lock element"}
              aria-label={isLocked ? "Unlock element" : "Lock element"}
            >
              {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            </button>
          )}
          {override && (
            <button
              type="button"
              disabled={isLocked}
              onClick={onResetElement}
              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium disabled:opacity-40"
              style={{ borderColor: "var(--chroma-border)" }}
              title="Reset all overrides on this element"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Lock Notice Banner */}
      {isLocked && (
        <div
          className="border-b px-3.5 py-1.5 text-[11px]"
          style={{
            borderColor: "var(--chroma-border)",
            backgroundColor: "color-mix(in srgb, var(--chroma-accent) 10%, var(--chroma-surface))",
            color: "var(--chroma-ink)",
          }}
        >
          This layer is <strong>locked</strong>. Click Unlock above to modify its properties.
        </div>
      )}

      {/* Inspector Tabs & Viewport Scope Bar */}
      <div
        className="space-y-1.5 border-b px-3 py-2 text-[11px]"
        style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
      >
        <div className="grid grid-cols-4 gap-1 rounded-lg border p-0.5" style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}>
          {(
            [
              { id: "colour", label: "Colour", icon: Palette },
              { id: "type", label: "Type", icon: Type },
              { id: "layout", label: "Layout", icon: Layout },
              { id: "motion", label: "Motion", icon: Sparkles },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = inspectorTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInspectorTab(t.id)}
                className="flex items-center justify-center gap-1 rounded-md py-1 font-medium transition-colors"
                style={{
                  backgroundColor: active ? "var(--chroma-accent)" : "transparent",
                  color: active ? "#FFFFFF" : "var(--chroma-ink-secondary)",
                }}
              >
                <Icon className="h-3 w-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Viewport Scope
          </span>
          <div className="flex gap-1">
            {(["desktop", "tablet", "mobile"] as const).map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => setViewportScope(vp)}
                className="rounded border px-2 py-0.5 font-mono text-[10px] capitalize"
                style={{
                  borderColor: viewportScope === vp ? "var(--chroma-accent)" : "var(--chroma-border)",
                  backgroundColor: viewportScope === vp ? "var(--chroma-surface)" : "transparent",
                  color: viewportScope === vp ? "var(--chroma-accent)" : "var(--chroma-ink-muted)",
                }}
              >
                {vp === "desktop" ? "All / Desktop" : vp}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`flex-1 space-y-4 overflow-y-auto p-3.5 text-xs ${isLocked ? "pointer-events-none opacity-60" : ""}`}>
        {inspectorTab === "colour" && (
          <>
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
                  const isEdited = Boolean(scopedProps?.[key]);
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
                              onResetProperty(key, viewportScope);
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

            {/* Hero Gradient Presets */}
            {(element.category === "Hero" || element.category === "Backgrounds") && (
              <div className="chroma-card-subtle space-y-1.5 p-2.5">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  GRADIENT PRESETS
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {presetGradients.map((g, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setProp("gradient", g)}
                      className="h-7 rounded border"
                      style={{ background: g, borderColor: "var(--chroma-border-strong)" }}
                      title={`Apply gradient ${i + 1}`}
                    />
                  ))}
                </div>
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
                  setProp(activeProp, hex);
                  if (typeof alpha === "number" && alpha !== currentAlpha) {
                    setProp("opacity", alpha);
                  }
                }}
                onToggleFavorite={onToggleFavorite}
              />
            </div>

            <div className="border-t pt-3" style={{ borderColor: "var(--chroma-border)" }}>
              <ColourVariationPanel
                seedHex={activeHex}
                onSelectColor={(hex) => setProp(activeProp, hex)}
              />
            </div>
          </>
        )}

        {inspectorTab === "type" && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="chroma-text-content" className="font-semibold">
                  Element Text Copy
                </label>
                {override?.textContent !== undefined && (
                  <button
                    type="button"
                    onClick={() => onResetProperty("textContent")}
                    className="text-[10px] underline"
                  >
                    Restore original
                  </button>
                )}
              </div>
              <input
                id="chroma-text-content"
                type="text"
                disabled={!isLeafEditableText}
                value={override?.textContent ?? ""}
                onChange={(e) => setProp("textContent", e.target.value)}
                placeholder={
                  isLeafEditableText
                    ? "Enter updated label or headline..."
                    : "Disabled on structural/screenshot layers"
                }
                className="h-8 w-full rounded-lg border px-2.5 text-xs disabled:opacity-50"
                style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
              />
              {!isLeafEditableText && (
                <p className="text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                  Select a Headings, Body, Button, Link, Pricing, or Announcement node to safely edit copy.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>FONT FAMILY</span>
                <select
                  aria-label="Font family"
                  value={scopedProps.fontFamily ?? ""}
                  onChange={(e) => setProp("fontFamily", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit site font</option>
                  <option value="Inter, system-ui, sans-serif">Inter / Geometric Sans</option>
                  <option value="Plus Jakarta Sans, sans-serif">Plus Jakarta Sans</option>
                  <option value="Georgia, 'Times New Roman', serif">Editorial Serif</option>
                  <option value="'Playfair Display', Georgia, serif">Playfair Display</option>
                  <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>FONT SIZE</span>
                <select
                  aria-label="Font size"
                  value={scopedProps.fontSize ?? ""}
                  onChange={(e) => setProp("fontSize", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs font-mono"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  {["12px", "14px", "16px", "18px", "22px", "28px", "36px", "48px"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>FONT WEIGHT</span>
                <select
                  aria-label="Font weight"
                  value={scopedProps.fontWeight ?? ""}
                  onChange={(e) => setProp("fontWeight", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs font-mono"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  {["400", "500", "600", "700", "800"].map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>LINE HEIGHT</span>
                <select
                  aria-label="Line height"
                  value={scopedProps.lineHeight ?? ""}
                  onChange={(e) => setProp("lineHeight", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs font-mono"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  {["1.1", "1.25", "1.4", "1.55", "1.7", "1.9"].map((lh) => (
                    <option key={lh} value={lh}>{lh}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>LETTER SPACING</span>
                <select
                  aria-label="Letter spacing"
                  value={scopedProps.letterSpacing ?? ""}
                  onChange={(e) => setProp("letterSpacing", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs font-mono"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Normal</option>
                  {["-0.03em", "-0.015em", "0em", "0.02em", "0.06em", "0.1em"].map((ls) => (
                    <option key={ls} value={ls}>{ls}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>ALIGNMENT</span>
                <select
                  aria-label="Text alignment"
                  value={scopedProps.textAlign ?? ""}
                  onChange={(e) => setProp("textAlign", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                  <option value="justify">Justify</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {inspectorTab === "layout" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>WIDTH</span>
                <input
                  type="text"
                  aria-label="Width"
                  value={scopedProps.width ?? ""}
                  onChange={(e) => setProp("width", e.target.value)}
                  placeholder="auto / 100%"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>HEIGHT</span>
                <input
                  type="text"
                  aria-label="Height"
                  value={scopedProps.height ?? ""}
                  onChange={(e) => setProp("height", e.target.value)}
                  placeholder="auto / 64px"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>PADDING</span>
                <input
                  type="text"
                  aria-label="Padding"
                  value={scopedProps.padding ?? ""}
                  onChange={(e) => setProp("padding", e.target.value)}
                  placeholder="12px 20px"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>MARGIN</span>
                <input
                  type="text"
                  aria-label="Margin"
                  value={scopedProps.margin ?? ""}
                  onChange={(e) => setProp("margin", e.target.value)}
                  placeholder="0px auto"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>DISPLAY</span>
                <select
                  aria-label="Display"
                  value={scopedProps.display ?? ""}
                  onChange={(e) => setProp("display", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs font-mono"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  {["block", "flex", "inline-flex", "grid", "inline-block"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>GAP</span>
                <input
                  type="text"
                  aria-label="Gap"
                  value={scopedProps.gap ?? ""}
                  onChange={(e) => setProp("gap", e.target.value)}
                  placeholder="16px"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>BORDER RADIUS</span>
                <select
                  aria-label="Border radius"
                  value={currentRadius}
                  onChange={(e) => setProp("borderRadius", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  {["0px", "4px", "8px", "12px", "16px", "24px", "9999px"].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>ELEVATION SHADOW</span>
                <select
                  aria-label="Box shadow"
                  value={scopedProps.boxShadow ?? ""}
                  onChange={(e) => setProp("boxShadow", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  <option value="none">None</option>
                  <option value="0 1px 3px rgba(0,0,0,0.08)">Subtle Hairline</option>
                  <option value="0 8px 24px rgba(15,23,42,0.10)">Elevated Card</option>
                  <option value="0 18px 42px rgba(15,23,42,0.18)">Floating Dialog</option>
                </select>
              </label>
            </div>

            <div className="chroma-card-subtle space-y-2 p-2.5">
              <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                IMAGE / MEDIA REPLACEMENT
              </span>
              <input
                type="url"
                aria-label="Image source replacement URL"
                disabled={!isMediaEditable}
                value={scopedProps.imageSrc ?? ""}
                onChange={(e) => setProp("imageSrc", e.target.value)}
                placeholder={isMediaEditable ? "https://... or data:image/..." : "Select Images / Hero / Product layer"}
                className="h-8 w-full rounded border px-2 font-mono text-[11px] disabled:opacity-50"
                style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
              />
              {isMediaEditable && (
                <select
                  aria-label="Object fit"
                  value={scopedProps.objectFit ?? "cover"}
                  onChange={(e) => setProp("objectFit", e.target.value)}
                  className="h-7 w-full rounded border px-2 font-mono text-[11px]"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
                >
                  <option value="cover">object-fit: cover</option>
                  <option value="contain">object-fit: contain</option>
                  <option value="fill">object-fit: fill</option>
                </select>
              )}
            </div>
          </div>
        )}

        {inspectorTab === "motion" && (
          <div className="space-y-3">
            <div className="chroma-card-subtle flex items-center gap-2 p-2.5 text-[11px]">
              <Move className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />
              <span>CSS transition &amp; keyframe timing overrides apply safely without running external scripts.</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>TRANSITION DURATION</span>
                <select
                  aria-label="Transition duration"
                  value={scopedProps.transitionDuration ?? ""}
                  onChange={(e) => setProp("transitionDuration", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  {["0ms", "120ms", "200ms", "320ms", "500ms"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>EASING CURVE</span>
                <select
                  aria-label="Transition easing"
                  value={scopedProps.transitionTiming ?? ""}
                  onChange={(e) => setProp("transitionTiming", e.target.value)}
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                >
                  <option value="">Inherit</option>
                  <option value="ease">ease</option>
                  <option value="ease-out">ease-out</option>
                  <option value="cubic-bezier(0.22, 1, 0.36, 1)">Smooth Quint</option>
                  <option value="linear">linear</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>ANIMATION DURATION</span>
                <input
                  type="text"
                  aria-label="Animation duration"
                  value={scopedProps.animationDuration ?? ""}
                  onChange={(e) => setProp("animationDuration", e.target.value)}
                  placeholder="600ms"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>ANIMATION DELAY</span>
                <input
                  type="text"
                  aria-label="Animation delay"
                  value={scopedProps.animationDelay ?? ""}
                  onChange={(e) => setProp("animationDelay", e.target.value)}
                  placeholder="0ms"
                  className="h-8 w-full rounded-lg border px-2 font-mono text-xs"
                  style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
