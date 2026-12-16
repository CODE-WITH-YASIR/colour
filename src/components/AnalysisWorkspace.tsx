"use client";

import React, { useState } from "react";
import {
  Code2,
  Eye,
  FileSearch,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { AccessibilityReportView } from "./AccessibilityReportView";
import { ColorEditorView } from "./ColorEditorView";
import { ExportStudioView } from "./ExportStudioView";
import { IntelligenceReportView } from "./IntelligenceReportView";
import { LiveWebsitePreview } from "./LiveWebsitePreview";
import { PaletteRecommendationsView } from "./PaletteRecommendationsView";
import type {
  RecommendedPalette,
  SemanticRoleKey,
  WebsiteAnalysisResult,
} from "@/types/chroma";

type WorkspaceTab =
  | "intelligence"
  | "palettes"
  | "preview"
  | "accessibility"
  | "editor"
  | "export";

export function AnalysisWorkspace({
  initialAnalysis,
}: {
  initialAnalysis: WebsiteAnalysisResult;
}) {
  const [analysis, setAnalysis] = useState<WebsiteAnalysisResult>(initialAnalysis);
  const [selectedId, setSelectedId] = useState<string>(
    initialAnalysis.selectedPaletteId || initialAnalysis.palettes[0]?.id || ""
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("intelligence");
  const [useCounterpartTheme, setUseCounterpartTheme] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const activePalette =
    analysis.palettes.find((p) => p.id === selectedId) ?? analysis.palettes[0];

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
      // Non-blocking telemetry
    }
  };

  const handleSelectPalette = (id: string) => {
    setSelectedId(id);
    const found = analysis.palettes.find((p) => p.id === id);
    if (found) void sendFeedback(found, "select");
  };

  const handleFeedback = (palette: RecommendedPalette, signal: "like" | "reject") => {
    setAnalysis((prev) => ({
      ...prev,
      palettes: prev.palettes.map((p) =>
        p.id === palette.id
          ? {
              ...p,
              liked: signal === "like" ? !p.liked : false,
              rejected: signal === "reject" ? !p.rejected : false,
            }
          : p
      ),
    }));
    void sendFeedback(palette, signal);
  };

  const handleSavePalette = async (palette: RecommendedPalette) => {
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

  const handleToggleLock = (role: SemanticRoleKey) => {
    if (!activePalette) return;
    setAnalysis((prev) => ({
      ...prev,
      palettes: prev.palettes.map((p) => {
        if (p.id !== activePalette.id) return p;
        const exists = p.lockedRoles.includes(role);
        return {
          ...p,
          lockedRoles: exists
            ? p.lockedRoles.filter((r) => r !== role)
            : [...p.lockedRoles, role],
        };
      }),
    }));
    void sendFeedback(activePalette, "lock");
  };

  const handleEditHex = async (role: SemanticRoleKey, hex: string) => {
    if (!activePalette) return;
    const res = await fetch("/api/palettes/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "edit-role",
        palette: activePalette,
        brand: analysis.brand,
        role,
        hex,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { palette: RecommendedPalette };
    setAnalysis((prev) => ({
      ...prev,
      palettes: prev.palettes.map((p) => (p.id === data.palette.id ? data.palette : p)),
    }));
    void sendFeedback(activePalette, "edit");
  };

  const handleRegenerateUnlocked = async () => {
    if (!activePalette) return;
    setIsRegenerating(true);
    try {
      const res = await fetch("/api/palettes/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "regenerate",
          palette: activePalette,
          brand: analysis.brand,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { palette: RecommendedPalette };
      setAnalysis((prev) => ({
        ...prev,
        palettes: prev.palettes.map((p) => (p.id === data.palette.id ? data.palette : p)),
      }));
    } finally {
      setIsRegenerating(false);
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "intelligence", label: "Intelligence Report", icon: FileSearch },
    { id: "palettes", label: "Color Directions", icon: Palette },
    { id: "preview", label: "Live Site Preview", icon: Eye },
    { id: "accessibility", label: "WCAG 2.2 AA", icon: ShieldCheck },
    { id: "editor", label: "Color Editor", icon: SlidersHorizontal },
    { id: "export", label: "Export System", icon: Code2 },
  ];

  return (
    <div className="space-y-6">
      {/* Sticky Workspace Tab Bar */}
      <div
        className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border p-2"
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
                className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors"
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

        {activePalette && (
          <div className="flex items-center gap-2 px-2 text-xs">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: activePalette.tokens.primary.hex }} />
            <span className="font-medium">{activePalette.name}</span>
            <span className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
              ({activePalette.scores.overallScore}/100)
            </span>
          </div>
        )}
      </div>

      {/* Active Workspace View */}
      {activeTab === "intelligence" && <IntelligenceReportView analysis={analysis} />}

      {activeTab === "palettes" && (
        <PaletteRecommendationsView
          palettes={analysis.palettes}
          selectedId={selectedId}
          useCounterpartTheme={useCounterpartTheme}
          onToggleCounterpartTheme={() => setUseCounterpartTheme((v) => !v)}
          onSelect={handleSelectPalette}
          onFeedback={handleFeedback}
          onSavePalette={handleSavePalette}
        />
      )}

      {activeTab === "preview" && (
        <LiveWebsitePreview
          analysis={analysis}
          selectedPaletteId={selectedId}
          useCounterpartTheme={useCounterpartTheme}
          onSelectPalette={handleSelectPalette}
        />
      )}

      {activeTab === "accessibility" && activePalette && (
        <AccessibilityReportView
          palette={activePalette}
          useCounterpartTheme={useCounterpartTheme}
          onApplyRoleFix={handleEditHex}
        />
      )}

      {activeTab === "editor" && activePalette && (
        <ColorEditorView
          palette={activePalette}
          isRegenerating={isRegenerating}
          onToggleLock={handleToggleLock}
          onEditHex={handleEditHex}
          onRegenerateUnlocked={handleRegenerateUnlocked}
        />
      )}

      {activeTab === "export" && activePalette && (
        <ExportStudioView analysis={analysis} palette={activePalette} />
      )}
    </div>
  );
}
