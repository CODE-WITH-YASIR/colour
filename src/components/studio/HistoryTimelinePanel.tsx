"use client";

import React, { useState } from "react";
import { BookmarkPlus, Copy, History, Redo2, RotateCcw, Undo2 } from "lucide-react";
import type { DesignSnapshot, EditHistoryEntry } from "@/types/chroma";

interface HistoryTimelinePanelProps {
  canUndo: boolean;
  canRedo: boolean;
  history: EditHistoryEntry[];
  snapshots: DesignSnapshot[];
  onUndo: () => void;
  onRedo: () => void;
  onResetTheme: () => void;
  onSaveSnapshot: (name: string) => void;
  onDuplicateSnapshot: (id: string) => void;
  onRestoreSnapshot: (id: string) => void;
}

export function HistoryTimelinePanel({
  canUndo,
  canRedo,
  history,
  snapshots,
  onUndo,
  onRedo,
  onResetTheme,
  onSaveSnapshot,
  onDuplicateSnapshot,
  onRestoreSnapshot,
}: HistoryTimelinePanelProps) {
  const [snapshotName, setSnapshotName] = useState("");
  const [activeSubTab, setActiveSubTab] = useState<"timeline" | "snapshots">("timeline");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSnapshot(snapshotName || `Version ${snapshots.length + 1}`);
    setSnapshotName("");
  };

  return (
    <div className="chroma-card overflow-hidden">
      {/* Top Timeline Controls */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 text-xs"
        style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <History className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
          <span className="font-semibold">Editing History & Versions</span>

          <div className="ml-2 flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium disabled:opacity-40"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface)" }}
              title="Undo last edit"
            >
              <Undo2 className="h-3 w-3" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium disabled:opacity-40"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface)" }}
              title="Redo edit"
            >
              <Redo2 className="h-3 w-3" />
              <span>Redo</span>
            </button>

            <button
              type="button"
              onClick={onResetTheme}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Theme</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSave} className="flex items-center gap-1.5">
            <input
              type="text"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder={`Snapshot v${snapshots.length + 1}...`}
              className="h-7 w-36 rounded-md border px-2 text-[11px]"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface)" }}
            />
            <button
              type="submit"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: "var(--chroma-accent)" }}
            >
              <BookmarkPlus className="h-3 w-3" />
              <span>Save Snapshot</span>
            </button>
          </form>

          <div className="flex rounded-md border p-0.5 text-[11px]" style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface)" }}>
            <button
              type="button"
              onClick={() => setActiveSubTab("timeline")}
              className="rounded px-2 py-0.5 font-medium"
              style={{
                backgroundColor: activeSubTab === "timeline" ? "var(--chroma-surface-subtle)" : "transparent",
              }}
            >
              Timeline ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab("snapshots")}
              className="rounded px-2 py-0.5 font-medium"
              style={{
                backgroundColor: activeSubTab === "snapshots" ? "var(--chroma-surface-subtle)" : "transparent",
              }}
            >
              Snapshots ({snapshots.length})
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Timeline Strip */}
      <div className="max-h-36 overflow-y-auto p-2.5 text-xs">
        {activeSubTab === "timeline" ? (
          history.length === 0 ? (
            <p className="py-2 text-center font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
              No edits recorded yet. Select any element or token to start a reversible timeline.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {history.slice(0, 24).map((entry) => (
                <div
                  key={entry.id}
                  className="chroma-card-subtle flex items-center gap-2 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                  <span className="font-semibold">{entry.targetLabel}</span>
                  <span style={{ color: "var(--chroma-ink-muted)" }}>{entry.property}:</span>
                  <span className="font-mono text-[10px] line-through opacity-60">{entry.previousValue}</span>
                  <span>→</span>
                  <span className="font-mono text-[10px] font-semibold">{entry.newValue}</span>
                </div>
              ))}
            </div>
          )
        ) : snapshots.length === 0 ? (
          <p className="py-2 text-center font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
            No saved version snapshots yet. Enter a name and click Save Snapshot above.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="chroma-card-subtle flex items-center justify-between gap-2 p-2.5 text-[11px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{snap.name}</p>
                  <p className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {snap.themePolarity} • {Object.keys(snap.elementOverrides).length} overrides •{" "}
                    {new Date(snap.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onDuplicateSnapshot(snap.id)}
                    title="Duplicate snapshot"
                    className="rounded border p-1"
                    style={{ borderColor: "var(--chroma-border)" }}
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(snap.id)}
                    className="rounded border px-2 py-1 font-medium"
                    style={{ borderColor: "var(--chroma-border-strong)" }}
                  >
                    Restore
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
