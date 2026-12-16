"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import type { DiscoveredElementNode, ElementOverride } from "@/types/chroma";

interface ElementExplorerPanelProps {
  nodes: DiscoveredElementNode[];
  selectedElementId: string;
  elementOverrides: Record<string, ElementOverride>;
  onSelectElement: (id: string) => void;
}

export function ElementExplorerPanel({
  nodes,
  selectedElementId,
  elementOverrides,
  onSelectElement,
}: ElementExplorerPanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "el-website": true,
    "el-header": true,
    "el-typography": true,
  });

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNode = (node: DiscoveredElementNode, depth = 0) => {
    const isSelected = node.id === selectedElementId;
    const hasOverride = Boolean(elementOverrides[node.id]);
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isOpen = expanded[node.id] ?? false;

    return (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => onSelectElement(node.id)}
          className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors"
          style={{
            paddingLeft: `${8 + depth * 14}px`,
            backgroundColor: isSelected ? "var(--chroma-surface-subtle)" : "transparent",
            color: isSelected ? "var(--chroma-ink)" : "var(--chroma-ink-secondary)",
            fontWeight: isSelected ? 600 : 500,
          }}
        >
          <span className="flex min-w-0 items-center gap-1.5">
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
          </span>

          <span className="flex items-center gap-1.5 shrink-0">
            {hasOverride && (
              <span
                className="h-2 w-2 rounded-full"
                title="Edited in studio"
                style={{ backgroundColor: "var(--chroma-accent)" }}
              />
            )}
            <span className="font-mono text-[9px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
              {node.category}
            </span>
          </span>
        </button>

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
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: "var(--chroma-border)" }}
      >
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
          <span className="text-xs font-semibold">Element Explorer</span>
        </div>
        <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
          {nodes.length} groups
        </span>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {nodes.map((node) => renderNode(node, 0))}
      </div>
    </div>
  );
}
