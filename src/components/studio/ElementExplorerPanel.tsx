"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff, Layers, Lock, Search, Unlock } from "lucide-react";
import type { DiscoveredElementNode, ElementOverride } from "@/types/chroma";

interface ElementExplorerPanelProps {
  nodes: DiscoveredElementNode[];
  selectedElementId: string;
  selectedElementIds?: string[];
  elementOverrides: Record<string, ElementOverride>;
  onSelectElement: (id: string, additive?: boolean) => void;
  onToggleLock?: (node: DiscoveredElementNode) => void;
  onToggleVisibility?: (node: DiscoveredElementNode) => void;
}

export function ElementExplorerPanel({
  nodes,
  selectedElementId,
  selectedElementIds = [selectedElementId],
  elementOverrides,
  onSelectElement,
  onToggleLock,
  onToggleVisibility,
}: ElementExplorerPanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "el-website": true,
    "el-header": true,
    "el-typography": true,
  });
  const [filterText, setFilterText] = useState("");

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const normalizedFilter = filterText.trim().toLowerCase();

  const matchesFilter = useMemo(() => {
    if (!normalizedFilter) return () => true;
    const check = (node: DiscoveredElementNode): boolean =>
      node.label.toLowerCase().includes(normalizedFilter) ||
      node.category.toLowerCase().includes(normalizedFilter) ||
      Boolean(node.children?.some(check));
    return check;
  }, [normalizedFilter]);

  const renderNode = (node: DiscoveredElementNode, depth = 0) => {
    if (!matchesFilter(node)) return null;
    const isSelected = node.id === selectedElementId || selectedElementIds.includes(node.id);
    const ov = elementOverrides[node.id];
    const hasOverride = Boolean(ov);
    const isLocked = Boolean(ov?.locked);
    const isHidden = Boolean(ov?.hidden);
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isOpen = normalizedFilter ? true : (expanded[node.id] ?? false);

    return (
      <div key={node.id}>
        <div
          className="group flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors"
          style={{
            paddingLeft: `${8 + depth * 12}px`,
            backgroundColor: isSelected ? "var(--chroma-surface-subtle)" : "transparent",
            color: isSelected ? "var(--chroma-ink)" : "var(--chroma-ink-secondary)",
            fontWeight: isSelected ? 600 : 500,
            opacity: isHidden ? 0.52 : 1,
          }}
        >
          <button
            type="button"
            onClick={(e) => onSelectElement(node.id, e.ctrlKey || e.metaKey || e.shiftKey)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {hasChildren ? (
              <span
                onClick={(e) => toggleExpand(node.id, e)}
                className="rounded p-0.5 hover:bg-black/5"
              >
                {isOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </span>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <span className="truncate">{node.label}</span>
          </button>

          <span className="flex shrink-0 items-center gap-1">
            {hasOverride && !isLocked && !isHidden && (
              <span
                className="h-1.5 w-1.5 rounded-full"
                title="Edited in studio"
                style={{ backgroundColor: "var(--chroma-accent)" }}
              />
            )}
            {onToggleVisibility && node.id !== "el-website" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(node);
                }}
                aria-label={isHidden ? `Show ${node.label}` : `Hide ${node.label}`}
                title={isHidden ? "Show element" : "Hide element"}
                className="rounded p-0.5 opacity-60 hover:bg-black/5 hover:opacity-100"
              >
                {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </button>
            )}
            {onToggleLock && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock(node);
                }}
                aria-label={isLocked ? `Unlock ${node.label}` : `Lock ${node.label}`}
                title={isLocked ? "Unlock element" : "Lock element"}
                className="rounded p-0.5 hover:bg-black/5"
                style={{
                  color: isLocked ? "var(--chroma-accent)" : undefined,
                  opacity: isLocked ? 1 : 0.55,
                }}
              >
                {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              </button>
            )}
          </span>
        </div>

        {hasChildren && isOpen && (
          <div className="mt-0.5 space-y-0.5">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="chroma-card flex h-full flex-col overflow-hidden">
      <div
        className="flex items-center justify-between border-b px-3 py-2.5"
        style={{ borderColor: "var(--chroma-border)" }}
      >
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
          <span className="text-xs font-semibold">Layers & Sections</span>
        </div>
        <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
          {nodes.length}
        </span>
      </div>

      <div className="border-b px-2.5 py-2" style={{ borderColor: "var(--chroma-border)" }}>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2"
            style={{ color: "var(--chroma-ink-muted)" }}
          />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter layers..."
            aria-label="Filter layers"
            className="h-7 w-full rounded-md border pl-7 pr-2 text-[11px] outline-none"
            style={{
              borderColor: "var(--chroma-border)",
              backgroundColor: "var(--chroma-surface-subtle)",
            }}
          />
        </div>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {nodes.length === 0 ? (
          <p className="p-3 text-center text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
            No extractable DOM layers available for this capture.
          </p>
        ) : (
          nodes.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  );
}
