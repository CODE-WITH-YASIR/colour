"use client";

import React, { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  FileSearch,
  History,
  KeyRound,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Redo2,
  Save,
  ShieldCheck,
  Sparkles,
  Undo2,
} from "lucide-react";
import { findAccessibleLightnessFix, validateTokensAccessibility } from "@/lib/color/accessibility";
import { buildPaletteScales } from "@/lib/color/harmony";
import { getContrastRatio } from "@/lib/color/metrics";
import { clamp, normalizeHue, oklchToHex, toColorCoordinates } from "@/lib/color/spaces";
import {
  createInitialStudioState,
  studioReducer,
} from "@/lib/editor/studio-reducer";
import { buildGeneratedCodePackage } from "@/lib/export/code-generator";
import { buildMasterImplementationPrompt } from "@/lib/export/master-prompt";
import { scorePalette } from "@/lib/recommendation/palette-ranker";
import { AccessibilityReportView } from "./AccessibilityReportView";
import { ExportStudioView } from "./ExportStudioView";
import { IntelligenceReportView } from "./IntelligenceReportView";
import { PaletteRecommendationsView } from "./PaletteRecommendationsView";
import { CodeGeneratorModal } from "./studio/CodeGeneratorModal";
import { DesignInspectorPanel } from "./studio/DesignInspectorPanel";
import { ElementExplorerPanel } from "./studio/ElementExplorerPanel";
import { HistoryTimelinePanel } from "./studio/HistoryTimelinePanel";
import { InfiniteColourExplorer } from "./studio/InfiniteColourExplorer";
import { LiveStudioCanvas } from "./studio/LiveStudioCanvas";
import { MasterPromptModal } from "./studio/MasterPromptModal";
import { TokenManagerView } from "./studio/TokenManagerView";
import type {
  DiscoveredElementNode,
  RecommendedPalette,
  SemanticRoleKey,
  SemanticTokenSet,
  WebsiteAnalysisResult,
  WorkspaceProject,
} from "@/types/chroma";

type WorkspaceTab =
  | "studio"
  | "intelligence"
  | "palettes"
  | "explorer"
  | "tokens"
  | "accessibility"
  | "export";

function flattenElementNodes(nodes: DiscoveredElementNode[]): DiscoveredElementNode[] {
  const flat: DiscoveredElementNode[] = [];
  for (const n of nodes) {
    flat.push(n);
    if (n.children) flat.push(...flattenElementNodes(n.children));
  }
  return flat;
}

export function AnalysisWorkspace({
  initialAnalysis,
  initialProject,
}: {
  initialAnalysis: WebsiteAnalysisResult;
  initialProject?: WorkspaceProject | null;
}) {
  const [analysis, setAnalysis] = useState<WebsiteAnalysisResult>(initialAnalysis);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("studio");
  const [savingState, setSavingState] = useState<"saved" | "saving" | "unsaved">("saved");
  const [projectId] = useState<string>(initialProject?.id ?? initialAnalysis.id);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [codeRegenNonce, setCodeRegenNonce] = useState(0);
  const [regenSeed, setRegenSeed] = useState(1);
  const [isRegeneratingAll, setIsRegeneratingAll] = useState(false);
  const [isRetryingCapture, setIsRetryingCapture] = useState(false);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showTimeline, setShowTimeline] = useState(true);
  const [showTop5Drawer, setShowTop5Drawer] = useState(true);

  const initialDirection =
    initialAnalysis.palettes.find(
      (p) => p.id === (initialProject?.selectedDirectionId ?? initialAnalysis.selectedPaletteId)
    ) ?? initialAnalysis.palettes[0];

  const [studio, dispatch] = useReducer(
    studioReducer,
    createInitialStudioState(
      initialDirection?.id ?? "",
      initialProject?.themePolarity ?? initialDirection?.themePolarity ?? "light",
      initialAnalysis.extraction.elementTree?.[0]?.id ?? "el-header"
    )
  );

  // Hydrate persisted project edits/history/snapshots on mount
  useEffect(() => {
    if (initialProject) {
      dispatch({ type: "HYDRATE_PROJECT", project: initialProject });
    }
  }, [initialProject]);

  // Keyboard shortcuts for Undo (Ctrl+Z) and Redo (Ctrl+Y / Ctrl+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        if (e.shiftKey) dispatch({ type: "REDO" });
        else dispatch({ type: "UNDO" });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ type: "REDO" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const basePalette = useMemo(
    () =>
      analysis.palettes.find((p) => p.id === studio.present.selectedDirectionId) ??
      analysis.alternativePalettes?.find((p) => p.id === studio.present.selectedDirectionId) ??
      analysis.palettes[0],
    [analysis.palettes, analysis.alternativePalettes, studio.present.selectedDirectionId]
  );

  // Merge selected direction + polarity + user tokenOverrides into live effective RecommendedPalette
  const effectivePalette = useMemo((): RecommendedPalette => {
    const useCounterpart = studio.present.themePolarity !== basePalette.themePolarity;
    const rawBaseTokens = useCounterpart
      ? basePalette.counterpartTokens
      : basePalette.tokens;

    const mergedTokens: SemanticTokenSet = { ...rawBaseTokens };
    for (const [role, hex] of Object.entries(studio.present.tokenOverrides)) {
      if (hex) {
        try {
          mergedTokens[role as SemanticRoleKey] = toColorCoordinates(hex);
        } catch {
          // ignore invalid override
        }
      }
    }

    const scales = buildPaletteScales(
      mergedTokens.primary.hex,
      mergedTokens.secondary.hex,
      mergedTokens.accent.hex,
      mergedTokens.background.oklch.h,
      mergedTokens.surface.oklch.c
    );
    const accessibility = validateTokensAccessibility(mergedTokens);

    const updated: RecommendedPalette = {
      ...basePalette,
      themePolarity: studio.present.themePolarity,
      tokens: mergedTokens,
      counterpartTokens: useCounterpart ? basePalette.tokens : basePalette.counterpartTokens,
      scales,
      accessibility,
    };
    updated.scores = scorePalette(updated, analysis.brand, undefined, undefined, analysis.extraction);
    return updated;
  }, [basePalette, studio.present.themePolarity, studio.present.tokenOverrides, analysis.brand, analysis.extraction]);

  const elementNodes = useMemo(
    () => analysis.extraction.elementTree ?? [],
    [analysis.extraction.elementTree]
  );
  const flatElements = useMemo(() => flattenElementNodes(elementNodes), [elementNodes]);
  const selectedElement = useMemo(
    () =>
      flatElements.find((n) => n.id === studio.selectedElementId) ??
      flatElements[0] ?? {
        id: "el-website",
        category: "Website" as const,
        label: "Website Root Canvas",
        selector: "body",
        tagName: "body",
        properties: { background: effectivePalette.tokens.background.hex },
      },
    [flatElements, studio.selectedElementId, effectivePalette.tokens.background.hex]
  );

  // Persist project cleanly (debounced autosave + manual Save button)
  const persistProject = useCallback(async () => {
    setSavingState("saving");
    const projectPayload: WorkspaceProject = {
      id: projectId,
      url: analysis.url,
      hostname: analysis.extraction.hostname,
      createdAt: initialProject?.createdAt ?? analysis.createdAt,
      updatedAt: new Date().toISOString(),
      analysis,
      selectedDirectionId: studio.present.selectedDirectionId,
      themePolarity: studio.present.themePolarity,
      tokenOverrides: studio.present.tokenOverrides,
      customTokens: studio.present.customTokens,
      elementOverrides: studio.present.elementOverrides,
      history: studio.history,
      snapshots: studio.snapshots,
      recentColors: studio.recentColors,
      favoriteColors: studio.favoriteColors,
    };

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: projectPayload }),
      });
      if (res.ok) {
        dispatch({ type: "MARK_SAVED" });
        setSavingState("saved");
      } else {
        setSavingState("unsaved");
      }
    } catch {
      setSavingState("unsaved");
    }
  }, [projectId, analysis, initialProject?.createdAt, studio]);

  useEffect(() => {
    if (!studio.dirty) return;
    setSavingState("unsaved");
    const timer = setTimeout(() => {
      void persistProject();
    }, 1200);
    return () => clearTimeout(timer);
  }, [studio.dirty, persistProject]);

  // Initial save so page reload with ?projectId=... works immediately
  useEffect(() => {
    if (!initialProject) {
      void persistProject();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendFeedback = async (
    palette: RecommendedPalette,
    signal: "like" | "reject" | "select" | "save" | "lock" | "edit"
  ) => {
    try {
      await fetch("/api/store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "feedback",
          analysisId: analysis.id,
          paletteId: palette.id,
          signal,
          harmony: palette.harmony,
          primaryHue: palette.tokens.primary.oklch.h,
        }),
      });
    } catch {
      // non-blocking
    }
  };

  const handleToggleLock = (role: SemanticRoleKey) => {
    setAnalysis((prev) => ({
      ...prev,
      palettes: prev.palettes.map((p) => {
        if (p.id !== basePalette.id) return p;
        const exists = p.lockedRoles.includes(role);
        return {
          ...p,
          lockedRoles: exists
            ? p.lockedRoles.filter((r) => r !== role)
            : [...p.lockedRoles, role],
        };
      }),
    }));
    void sendFeedback(effectivePalette, "lock");
  };

  const handleSavePaletteLibrary = async (palette: RecommendedPalette) => {
    await fetch("/api/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save-palette",
        sourceUrl: analysis.url,
        hostname: analysis.extraction.hostname,
        industryLabel: analysis.brand.primaryIndustry.label,
        palette,
      }),
    });
    void sendFeedback(palette, "save");
  };

  const handleRegenerateAllDirections = async () => {
    setIsRegeneratingAll(true);
    try {
      const lockedMap: Partial<Record<SemanticRoleKey, string>> = {};
      for (const role of basePalette.lockedRoles) {
        lockedMap[role] = effectivePalette.tokens[role].hex;
      }
      const nextSeed = regenSeed + 1;
      setRegenSeed(nextSeed);

      const res = await fetch("/api/palettes/regenerate-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysis,
          regenerationSeed: nextSeed,
          lockedRoles: lockedMap,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        palettes: RecommendedPalette[];
        alternativePalettes: RecommendedPalette[];
      };
      setAnalysis((prev) => ({
        ...prev,
        palettes: data.palettes,
        alternativePalettes: data.alternativePalettes,
      }));
      if (data.palettes[0]) {
        dispatch({
          type: "SELECT_DIRECTION",
          directionId: data.palettes[0].id,
          polarity: data.palettes[0].themePolarity,
        });
      }
    } finally {
      setIsRegeneratingAll(false);
    }
  };

  const handleSmartEditToken = useCallback(
    (role: SemanticRoleKey, hex: string, previousHex: string) => {
      const upper = hex.toUpperCase();
      const locked = new Set(basePalette.lockedRoles);
      const overrides = studio.present.tokenOverrides;
      const updates: Partial<Record<SemanticRoleKey, string>> = { [role]: upper };
      const isDark = studio.present.themePolarity === "dark";

      try {
        const coords = toColorCoordinates(upper);
        const computeHover = (c: typeof coords) =>
          oklchToHex(
            isDark ? clamp(c.oklch.l + 0.06, 0.28, 0.92) : clamp(c.oklch.l - 0.07, 0.18, 0.85),
            c.oklch.c,
            c.oklch.h
          );
        const bestTextFor = (bgHex: string) => {
          const wRatio = getContrastRatio("#FFFFFF", bgHex);
          const dRatio = getContrastRatio("#0B0D12", bgHex);
          return wRatio >= 4.5 || wRatio >= dRatio ? "#FFFFFF" : "#0B0D12";
        };

        if (role === "primary") {
          if (!locked.has("cta") && !overrides.cta) {
            updates.cta = upper;
            if (!locked.has("ctaHover") && !overrides.ctaHover) {
              updates.ctaHover = computeHover(coords);
            }
            if (!locked.has("ctaText") && !overrides.ctaText) {
              updates.ctaText = bestTextFor(upper);
            }
          }
          if (!locked.has("focusRing") && !overrides.focusRing) {
            const focusRaw = oklchToHex(isDark ? 0.74 : 0.48, Math.max(0.14, coords.oklch.c), coords.oklch.h);
            const fixed = findAccessibleLightnessFix(focusRaw, effectivePalette.tokens.surface.hex, 3.3);
            updates.focusRing = fixed?.hex ?? focusRaw;
          }
        } else if (role === "cta") {
          if (!locked.has("ctaHover") && !overrides.ctaHover) {
            updates.ctaHover = computeHover(coords);
          }
          if (!locked.has("ctaText") && !overrides.ctaText) {
            updates.ctaText = bestTextFor(upper);
          }
        }
      } catch {
        // Apply single token update if color parsing fails
      }

      dispatch({
        type: "SET_TOKEN_VALUES",
        primaryRole: role,
        updates,
        previousHex,
      });
    },
    [basePalette.lockedRoles, studio.present.tokenOverrides, studio.present.themePolarity, effectivePalette.tokens.surface.hex]
  );

  const handleRegenerateSingleRole = useCallback(
    (role: SemanticRoleKey) => {
      if (basePalette.lockedRoles.includes(role)) return;
      const current = effectivePalette.tokens[role];
      const nextHue = normalizeHue(current.oklch.h + 38);
      const nextChroma =
        role === "background" || role === "surface" || role === "elevatedSurface" || role === "border"
          ? clamp(current.oklch.c, 0.004, 0.016)
          : clamp(current.oklch.c || 0.14, 0.08, 0.21);
      const rawCandidate = oklchToHex(current.oklch.l, nextChroma, nextHue);

      let finalHex = rawCandidate;
      if (role === "headingText" || role === "bodyText" || role === "mutedText") {
        const minR = role === "headingText" ? 6.0 : role === "bodyText" ? 5.5 : 4.6;
        finalHex =
          findAccessibleLightnessFix(rawCandidate, effectivePalette.tokens.surface.hex, minR)?.hex ??
          rawCandidate;
      } else if (role === "focusRing" || role === "primary" || role === "cta") {
        finalHex =
          findAccessibleLightnessFix(rawCandidate, effectivePalette.tokens.background.hex, 3.2)?.hex ??
          rawCandidate;
      }

      handleSmartEditToken(role, finalHex, current.hex);
    },
    [basePalette.lockedRoles, effectivePalette.tokens, handleSmartEditToken]
  );

  const handleRetryCapture = useCallback(async () => {
    if (!analysis.url || analysis.url.startsWith("upload://")) return;
    setIsRetryingCapture(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: analysis.url,
          bypassCache: true,
        }),
      });
      if (!res.ok) return;
      const fresh = (await res.json()) as WebsiteAnalysisResult;
      // Preserve user's active edited direction, overrides, history, and snapshots cleanly
      setAnalysis((prev) => ({
        ...prev,
        extraction: fresh.extraction,
        recolorPreview: fresh.recolorPreview,
        capture: fresh.capture,
        manifest: fresh.manifest,
      }));
    } catch {
      // Preserve existing state untouched if retry network request fails
    } finally {
      setIsRetryingCapture(false);
    }
  }, [analysis.url]);

  const generateMasterPromptText = useCallback(() => {
    const versionLabel =
      studio.snapshots[0]?.name ??
      `Live Draft (${studio.history.length} edit${studio.history.length === 1 ? "" : "s"})`;
    return buildMasterImplementationPrompt({
      analysis,
      palette: effectivePalette,
      tokenOverrides: studio.present.tokenOverrides,
      customTokens: studio.present.customTokens,
      elementOverrides: studio.present.elementOverrides,
      versionLabel,
      baselineTokens: basePalette.tokens,
      lockedRoles: basePalette.lockedRoles,
    });
  }, [analysis, effectivePalette, basePalette, studio]);

  const generateCodePackage = useCallback(() => {
    void codeRegenNonce;
    const versionLabel =
      studio.snapshots[0]?.name ??
      `Live Draft (${studio.history.length} edit${studio.history.length === 1 ? "" : "s"})`;
    return buildGeneratedCodePackage({
      analysis,
      palette: effectivePalette,
      tokenOverrides: studio.present.tokenOverrides,
      customTokens: studio.present.customTokens,
      elementOverrides: studio.present.elementOverrides,
      versionLabel,
    });
  }, [analysis, effectivePalette, studio, codeRegenNonce]);

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "studio", label: "Live Studio Editor", icon: PenTool },
    { id: "intelligence", label: "Website Intelligence", icon: FileSearch },
    { id: "palettes", label: "Design Directions", icon: Palette },
    { id: "explorer", label: "Colour Explorer", icon: Compass },
    { id: "tokens", label: "Token Manager", icon: KeyRound },
    { id: "accessibility", label: "WCAG 2.2 AA", icon: ShieldCheck },
    { id: "export", label: "Export Center", icon: Code2 },
  ];

  return (
    <div className="space-y-4">
      {/* Studio Navigation & Autosave Bar */}
      <div
        className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2"
        style={{
          backgroundColor: "var(--chroma-surface)",
          borderColor: "var(--chroma-border)",
        }}
      >
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: active ? "var(--chroma-ink)" : "transparent",
                  color: active ? "var(--chroma-bg)" : "var(--chroma-ink-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 px-1.5 text-xs">
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--chroma-surface-subtle)",
              color:
                savingState === "saved"
                  ? "var(--chroma-success)"
                  : savingState === "saving"
                    ? "var(--chroma-accent)"
                    : "var(--chroma-warning)",
            }}
          >
            <CheckCircle2 className="h-3 w-3" />
            {savingState === "saved"
              ? "Autosaved"
              : savingState === "saving"
                ? "Saving..."
                : "Unsaved changes"}
          </span>

          <button
            type="button"
            onClick={() => void persistProject()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            <Save className="h-3 w-3" />
            Save Project
          </button>

          <button
            type="button"
            onClick={() => setPromptModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-95"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            <Sparkles className="h-3 w-3" />
            <span>Generate Master Prompt</span>
          </button>

          <button
            type="button"
            onClick={() => setCodeModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-semibold transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--chroma-border-strong)",
              backgroundColor: "var(--chroma-surface)",
              color: "var(--chroma-ink)",
            }}
          >
            <Code2 className="h-3 w-3" />
            <span>Generate Code</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Full-Screen Professional Live Website Studio Editor */}
      {activeTab === "studio" && (
        <div className="space-y-3">
          {/* Compact Studio Utility & Panel Controls */}
          <div
            className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
            style={{
              backgroundColor: "var(--chroma-surface)",
              borderColor: "var(--chroma-border)",
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => dispatch({ type: "UNDO" })}
                disabled={studio.past.length === 0}
                title="Undo"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "REDO" })}
                disabled={studio.future.length === 0}
                title="Redo"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span>Redo</span>
              </button>
              <span className="h-4 w-px" style={{ backgroundColor: "var(--chroma-border)" }} />
              <button
                type="button"
                onClick={() => setShowTop5Drawer((v) => !v)}
                aria-expanded={showTop5Drawer}
                data-testid="toggle-top5-drawer"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Top 5 Directions</span>
                {showTop5Drawer ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
              {studio.selectedElementIds.length > 1 && (
                <span
                  className="rounded px-2 py-0.5 font-mono text-[10px]"
                  style={{
                    backgroundColor: "var(--chroma-surface-subtle)",
                    color: "var(--chroma-accent)",
                  }}
                >
                  {studio.selectedElementIds.length} layers selected
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLeftPanel((v) => !v)}
                aria-pressed={showLeftPanel}
                data-testid="toggle-left-panel"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                {showLeftPanel ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
                <span>Layers</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRightPanel((v) => !v)}
                aria-pressed={showRightPanel}
                data-testid="toggle-right-panel"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                {showRightPanel ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
                <span>Inspector</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTimeline((v) => !v)}
                aria-pressed={showTimeline}
                data-testid="toggle-timeline-panel"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium"
                style={{ borderColor: "var(--chroma-border)" }}
              >
                <History className="h-3.5 w-3.5" />
                <span>History ({studio.history.length})</span>
              </button>
            </div>
          </div>

          {/* Interactive Top 5 Direction Selector Bar — immediate live recoloring on every click */}
          {showTop5Drawer && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" data-testid="studio-top5-bar">
              {analysis.palettes.map((p) => {
                const active = p.id === studio.present.selectedDirectionId;
                const t = active ? effectivePalette.tokens : p.tokens;
                const a11y = active ? effectivePalette.accessibility : p.accessibility;
                const score = active ? effectivePalette.scores.overallScore : p.scores.overallScore;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: "SELECT_DIRECTION",
                        directionId: p.id,
                        polarity: p.themePolarity,
                      });
                      void sendFeedback(p, "select");
                    }}
                    aria-pressed={active}
                    className="chroma-card flex flex-col gap-1.5 p-2 text-left transition-all hover:-translate-y-0.5"
                    style={{
                      borderColor: active ? "var(--chroma-accent)" : "var(--chroma-border)",
                      boxShadow: active ? "0 0 0 1px var(--chroma-accent)" : "none",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[11px] font-semibold">
                        #{p.rank} {p.name}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                        style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
                      >
                        {score}
                      </span>
                    </div>
                    <div className="flex h-3.5 w-full overflow-hidden rounded border" style={{ borderColor: "var(--chroma-border)" }}>
                      {[t.background.hex, t.surface.hex, t.primary.hex, t.secondary.hex, t.accent.hex, t.cta.hex].map(
                        (hex, i) => (
                          <div key={i} className="flex-1" style={{ backgroundColor: hex }} title={hex} />
                        )
                      )}
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      <span>{p.harmony}</span>
                      <span>
                        {a11y.aaPassCount}/{a11y.totalChecks} AA
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-12" style={{ minHeight: "700px" }}>
            {showLeftPanel && (
              <div className="lg:col-span-3 xl:col-span-2">
                <ElementExplorerPanel
                  nodes={elementNodes}
                  selectedElementId={selectedElement.id}
                  selectedElementIds={studio.selectedElementIds}
                  elementOverrides={studio.present.elementOverrides}
                  onSelectElement={(id, additive) =>
                    dispatch({ type: "SELECT_ELEMENT", elementId: id, additive })
                  }
                  onToggleLock={(node) =>
                    dispatch({
                      type: "TOGGLE_ELEMENT_LOCK",
                      elementId: node.id,
                      selector: node.selector,
                      label: node.label,
                    })
                  }
                  onToggleVisibility={(node) =>
                    dispatch({
                      type: "TOGGLE_ELEMENT_VISIBILITY",
                      elementId: node.id,
                      selector: node.selector,
                      label: node.label,
                    })
                  }
                />
              </div>
            )}

            <div
              className={
                showLeftPanel && showRightPanel
                  ? "lg:col-span-5 xl:col-span-7"
                  : showLeftPanel
                    ? "lg:col-span-9 xl:col-span-10"
                    : showRightPanel
                      ? "lg:col-span-8 xl:col-span-9"
                      : "lg:col-span-12"
              }
            >
              <LiveStudioCanvas
                analysis={analysis}
                activeTokens={effectivePalette.tokens}
                activePalette={effectivePalette}
                themePolarity={studio.present.themePolarity}
                elementOverrides={studio.present.elementOverrides}
                customTokens={studio.present.customTokens}
                snapshots={studio.snapshots}
                selectedElementId={selectedElement.id}
                onSelectElement={(id) => dispatch({ type: "SELECT_ELEMENT", elementId: id })}
                onSelectDirection={(dirId, pol) =>
                  dispatch({ type: "SELECT_DIRECTION", directionId: dirId, polarity: pol })
                }
                onTogglePolarity={() =>
                  dispatch({
                    type: "SET_THEME_POLARITY",
                    polarity: studio.present.themePolarity === "light" ? "dark" : "light",
                  })
                }
                onRetryCapture={() => void handleRetryCapture()}
                isRetryingCapture={isRetryingCapture}
              />
            </div>

            {showRightPanel && (
              <div className="lg:col-span-4 xl:col-span-3">
                <DesignInspectorPanel
                  element={selectedElement}
                  override={studio.present.elementOverrides[selectedElement.id]}
                  activeTokens={effectivePalette.tokens}
                  recentColors={studio.recentColors}
                  favoriteColors={studio.favoriteColors}
                  isVisualOnly={Boolean(
                    analysis.recolorPreview.sanitizedHtml?.includes('data-chroma-reconstructed="visual-screenshot"')
                  )}
                  onSetProperty={(property, value, viewport) => {
                    const targets =
                      studio.selectedElementIds.length > 1
                        ? studio.selectedElementIds
                            .map((id) => flatElements.find((n) => n.id === id))
                            .filter((n): n is DiscoveredElementNode => Boolean(n))
                        : [selectedElement];
                    for (const target of targets) {
                      dispatch({
                        type: "SET_ELEMENT_PROPERTY",
                        elementId: target.id,
                        selector: target.selector,
                        label: target.label,
                        property,
                        value,
                        viewport,
                      });
                    }
                  }}
                  onResetProperty={(property, viewport) =>
                    dispatch({
                      type: "RESET_ELEMENT_PROPERTY",
                      elementId: selectedElement.id,
                      label: selectedElement.label,
                      property,
                      viewport,
                    })
                  }
                  onResetElement={() =>
                    dispatch({
                      type: "RESET_ELEMENT",
                      elementId: selectedElement.id,
                      label: selectedElement.label,
                    })
                  }
                  onToggleLock={() =>
                    dispatch({
                      type: "TOGGLE_ELEMENT_LOCK",
                      elementId: selectedElement.id,
                      selector: selectedElement.selector,
                      label: selectedElement.label,
                    })
                  }
                  onToggleVisibility={() =>
                    dispatch({
                      type: "TOGGLE_ELEMENT_VISIBILITY",
                      elementId: selectedElement.id,
                      selector: selectedElement.selector,
                      label: selectedElement.label,
                    })
                  }
                  onToggleFavorite={(hex) => dispatch({ type: "TOGGLE_FAVORITE_COLOR", hex })}
                />
              </div>
            )}
          </div>

          {showTimeline && (
            <HistoryTimelinePanel
              canUndo={studio.past.length > 0}
              canRedo={studio.future.length > 0}
              history={studio.history}
              snapshots={studio.snapshots}
              onUndo={() => dispatch({ type: "UNDO" })}
              onRedo={() => dispatch({ type: "REDO" })}
              onResetTheme={() => dispatch({ type: "RESET_THEME" })}
              onSaveSnapshot={(name) => dispatch({ type: "SAVE_SNAPSHOT", name })}
              onDuplicateSnapshot={(id) => dispatch({ type: "DUPLICATE_SNAPSHOT", snapshotId: id })}
              onRestoreSnapshot={(id) => dispatch({ type: "RESTORE_SNAPSHOT", snapshotId: id })}
            />
          )}
        </div>
      )}

      {activeTab === "intelligence" && <IntelligenceReportView analysis={analysis} />}

      {activeTab === "palettes" && (
        <PaletteRecommendationsView
          analysis={analysis}
          palettes={analysis.palettes}
          alternativePalettes={analysis.alternativePalettes}
          effectivePaletteOverride={effectivePalette}
          selectedId={studio.present.selectedDirectionId}
          useCounterpartTheme={studio.present.themePolarity !== basePalette.themePolarity}
          isRegeneratingAll={isRegeneratingAll}
          tokenOverrides={studio.present.tokenOverrides}
          elementOverrides={studio.present.elementOverrides}
          customTokens={studio.present.customTokens}
          snapshots={studio.snapshots}
          selectedElementId={selectedElement.id}
          recentColors={studio.recentColors}
          favoriteColors={studio.favoriteColors}
          onToggleCounterpartTheme={() =>
            dispatch({
              type: "SET_THEME_POLARITY",
              polarity: studio.present.themePolarity === "light" ? "dark" : "light",
            })
          }
          onSelect={(id) => {
            const target =
              analysis.palettes.find((p) => p.id === id) ??
              analysis.alternativePalettes?.find((p) => p.id === id);
            if (target) {
              dispatch({
                type: "SELECT_DIRECTION",
                directionId: target.id,
                polarity: target.themePolarity,
              });
              void sendFeedback(target, "select");
            }
          }}
          onSelectElement={(id) => dispatch({ type: "SELECT_ELEMENT", elementId: id })}
          onFeedback={(p, signal) => {
            setAnalysis((prev) => ({
              ...prev,
              palettes: prev.palettes.map((item) =>
                item.id === p.id
                  ? {
                      ...item,
                      liked: signal === "like" ? !item.liked : false,
                      rejected: signal === "reject" ? !item.rejected : false,
                    }
                  : item
              ),
            }));
            void sendFeedback(p, signal);
          }}
          onSavePalette={(p) => void handleSavePaletteLibrary(p)}
          onRegenerateAll={() => void handleRegenerateAllDirections()}
          onEditToken={handleSmartEditToken}
          onRegenerateRole={handleRegenerateSingleRole}
          onResetToken={(role, previousHex) =>
            dispatch({ type: "RESET_TOKEN_VALUE", role, previousHex })
          }
          onToggleLock={handleToggleLock}
          onToggleFavorite={(hex) => dispatch({ type: "TOGGLE_FAVORITE_COLOR", hex })}
        />
      )}

      {activeTab === "explorer" && (
        <InfiniteColourExplorer
          recentColors={studio.recentColors}
          favoriteColors={studio.favoriteColors}
          onToggleFavorite={(hex) => dispatch({ type: "TOGGLE_FAVORITE_COLOR", hex })}
          onApplyColor={(hex) => {
            dispatch({
              type: "SET_ELEMENT_PROPERTY",
              elementId: selectedElement.id,
              selector: selectedElement.selector,
              label: selectedElement.label,
              property: "background",
              value: hex,
            });
            setActiveTab("studio");
          }}
        />
      )}

      {activeTab === "tokens" && (
        <TokenManagerView
          palette={effectivePalette}
          tokenOverrides={studio.present.tokenOverrides}
          customTokens={studio.present.customTokens}
          onEditSemanticToken={handleSmartEditToken}
          onResetSemanticToken={(role, previousHex) =>
            dispatch({ type: "RESET_TOKEN_VALUE", role, previousHex })
          }
          onToggleLock={handleToggleLock}
          onAddCustomToken={(token) => dispatch({ type: "ADD_CUSTOM_TOKEN", token })}
          onUpdateCustomToken={(id, patch) =>
            dispatch({ type: "UPDATE_CUSTOM_TOKEN", id, patch })
          }
          onDeleteCustomToken={(id) => dispatch({ type: "DELETE_CUSTOM_TOKEN", id })}
          onExportRedirect={() => setActiveTab("export")}
        />
      )}

      {activeTab === "accessibility" && (
        <AccessibilityReportView
          palette={effectivePalette}
          useCounterpartTheme={false}
          onApplyRoleFix={(role, fixedHex) =>
            dispatch({
              type: "SET_TOKEN_VALUE",
              role,
              hex: fixedHex,
              previousHex: effectivePalette.tokens[role].hex,
            })
          }
        />
      )}

      {activeTab === "export" && (
        <ExportStudioView
          analysis={analysis}
          palette={effectivePalette}
          tokenOverrides={studio.present.tokenOverrides}
          customTokens={studio.present.customTokens}
          elementOverrides={studio.present.elementOverrides}
          onOpenMasterPrompt={() => setPromptModalOpen(true)}
          onOpenCodeGenerator={() => setCodeModalOpen(true)}
        />
      )}

      <MasterPromptModal
        open={promptModalOpen}
        initialPrompt={promptModalOpen ? generateMasterPromptText() : ""}
        versionLabel={studio.snapshots[0]?.name ?? `Live Studio (${studio.history.length} edits)`}
        onClose={() => setPromptModalOpen(false)}
        onRegenerate={generateMasterPromptText}
      />

      <CodeGeneratorModal
        open={codeModalOpen}
        pkg={codeModalOpen ? generateCodePackage() : null}
        onClose={() => setCodeModalOpen(false)}
        onRegenerate={() => setCodeRegenNonce((n) => n + 1)}
      />
    </div>
  );
}
