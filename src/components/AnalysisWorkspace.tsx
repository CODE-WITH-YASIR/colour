"use client";

import React, { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Compass,
  FileSearch,
  KeyRound,
  Palette,
  PenTool,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { validateTokensAccessibility } from "@/lib/color/accessibility";
import { buildPaletteScales } from "@/lib/color/harmony";
import { toColorCoordinates } from "@/lib/color/spaces";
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
    updated.scores = scorePalette(updated, analysis.brand);
    return updated;
  }, [basePalette, studio.present.themePolarity, studio.present.tokenOverrides, analysis.brand]);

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

      {/* TAB 1: 4-Pane Professional Live Website Studio Editor */}
      {activeTab === "studio" && (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-12" style={{ minHeight: "650px" }}>
            <div className="lg:col-span-3 xl:col-span-2">
              <ElementExplorerPanel
                nodes={elementNodes}
                selectedElementId={selectedElement.id}
                elementOverrides={studio.present.elementOverrides}
                onSelectElement={(id) => dispatch({ type: "SELECT_ELEMENT", elementId: id })}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-7">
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
              />
            </div>

            <div className="lg:col-span-4 xl:col-span-3">
              <DesignInspectorPanel
                element={selectedElement}
                override={studio.present.elementOverrides[selectedElement.id]}
                activeTokens={effectivePalette.tokens}
                recentColors={studio.recentColors}
                favoriteColors={studio.favoriteColors}
                onSetProperty={(property, value) =>
                  dispatch({
                    type: "SET_ELEMENT_PROPERTY",
                    elementId: selectedElement.id,
                    selector: selectedElement.selector,
                    label: selectedElement.label,
                    property,
                    value,
                  })
                }
                onResetProperty={(property) =>
                  dispatch({
                    type: "RESET_ELEMENT_PROPERTY",
                    elementId: selectedElement.id,
                    label: selectedElement.label,
                    property,
                  })
                }
                onResetElement={() =>
                  dispatch({
                    type: "RESET_ELEMENT",
                    elementId: selectedElement.id,
                    label: selectedElement.label,
                  })
                }
                onToggleFavorite={(hex) => dispatch({ type: "TOGGLE_FAVORITE_COLOR", hex })}
              />
            </div>
          </div>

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
        </div>
      )}

      {activeTab === "intelligence" && <IntelligenceReportView analysis={analysis} />}

      {activeTab === "palettes" && (
        <PaletteRecommendationsView
          palettes={analysis.palettes}
          alternativePalettes={analysis.alternativePalettes}
          effectivePaletteOverride={effectivePalette}
          selectedId={studio.present.selectedDirectionId}
          useCounterpartTheme={studio.present.themePolarity !== basePalette.themePolarity}
          isRegeneratingAll={isRegeneratingAll}
          tokenOverrides={studio.present.tokenOverrides}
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
          onEditToken={(role, hex, previousHex) =>
            dispatch({ type: "SET_TOKEN_VALUE", role, hex, previousHex })
          }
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
          onEditSemanticToken={(role, hex, previousHex) =>
            dispatch({ type: "SET_TOKEN_VALUE", role, hex, previousHex })
          }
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
