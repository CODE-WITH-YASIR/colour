"use client";

import React, { useEffect, useState } from "react";
import { Check, Code2, Copy, Download, FileCode, RefreshCw, X } from "lucide-react";
import type { GeneratedCodePackage } from "@/lib/export/code-generator";

interface CodeGeneratorModalProps {
  open: boolean;
  pkg: GeneratedCodePackage | null;
  onClose: () => void;
  onRegenerate: () => void;
}

export function CodeGeneratorModal({
  open,
  pkg,
  onClose,
  onRegenerate,
}: CodeGeneratorModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIndex(0);
    }
  }, [open, pkg?.files.length]);

  if (!open || !pkg) return null;

  const activeFile = pkg.files[selectedIndex] ?? pkg.files[0];

  const copyCurrentFile = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 1600);
  };

  const copyAllBundle = async () => {
    const bundle = pkg.files
      .map((f) => `// ===== FILE: ${f.path} =====\n${f.content}`)
      .join("\n\n");
    await navigator.clipboard.writeText(bundle);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1600);
  };

  const downloadSingleFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFile.path.split("/").pop() ?? "chroma-code.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAllJsonBundle = () => {
    const blob = new Blob([JSON.stringify(pkg, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chroma-implementation-package.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6">
      <div
        className="chroma-card flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: "var(--chroma-surface)" }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{
            borderColor: "var(--chroma-border)",
            backgroundColor: "var(--chroma-surface-subtle)",
          }}
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Code2 className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
              <h2 className="text-sm font-semibold">Generate Code — Framework Implementation Package</h2>
              <span
                className="rounded px-2 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--chroma-surface)",
                  border: "1px solid var(--chroma-border)",
                }}
              >
                {pkg.versionLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
              Stack: {pkg.frameworkDetected} • Styling: {pkg.stylingDetected} • Built directly from your live edited colors.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Code Generator"
            className="rounded-lg border p-1.5"
            style={{ borderColor: "var(--chroma-border)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs"
          style={{ borderColor: "var(--chroma-border)" }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyCurrentFile}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold text-white"
              style={{ backgroundColor: "var(--chroma-accent)" }}
            >
              {copiedFile ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedFile ? "Copied File" : "Copy Active File"}</span>
            </button>
            <button
              type="button"
              onClick={copyAllBundle}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              {copiedAll ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedAll ? "Copied All Files" : `Copy All (${pkg.files.length} files)`}</span>
            </button>
            <button
              type="button"
              onClick={downloadSingleFile}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download File</span>
            </button>
            <button
              type="button"
              onClick={downloadAllJsonBundle}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Package (.json)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium"
            style={{ borderColor: "var(--chroma-border)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync Latest Canvas Edits</span>
          </button>
        </div>

        {/* File Tree + Code Viewer */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_1fr]">
          {/* Left File Sidebar */}
          <aside
            className="overflow-y-auto border-b p-3 md:border-b-0 md:border-r"
            style={{
              borderColor: "var(--chroma-border)",
              backgroundColor: "var(--chroma-surface-subtle)",
            }}
          >
            <p
              className="mb-2 px-1 font-mono text-[10px] uppercase tracking-wider"
              style={{ color: "var(--chroma-ink-muted)" }}
            >
              Generated Files ({pkg.files.length})
            </p>
            <div className="space-y-1">
              {pkg.files.map((file, idx) => {
                const active = idx === selectedIndex;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: active ? "var(--chroma-surface)" : "transparent",
                      border: active
                        ? "1px solid var(--chroma-accent)"
                        : "1px solid transparent",
                    }}
                  >
                    <FileCode className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[11px] font-semibold">{file.path}</p>
                      <p className="truncate text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                        {file.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {pkg.assumptions.length > 0 && (
              <div
                className="mt-4 rounded-lg border p-2.5 text-[11px]"
                style={{
                  borderColor: "var(--chroma-border)",
                  backgroundColor: "var(--chroma-surface)",
                }}
              >
                <p className="font-semibold">Scope & Assumptions</p>
                <ul className="mt-1 space-y-1" style={{ color: "var(--chroma-ink-secondary)" }}>
                  {pkg.assumptions.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
            )}
          </aside>

          {/* Right Code Panel */}
          <div className="flex min-h-0 flex-col overflow-hidden">
            {activeFile && (
              <>
                <div
                  className="flex items-center justify-between border-b px-4 py-2 text-xs"
                  style={{ borderColor: "var(--chroma-border)" }}
                >
                  <div>
                    <span className="font-mono font-semibold">{activeFile.path}</span>
                    <span className="ml-2 text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      — {activeFile.description}
                    </span>
                  </div>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase"
                    style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
                  >
                    {activeFile.language}
                  </span>
                </div>
                <pre
                  className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed"
                  style={{
                    backgroundColor: "var(--chroma-bg)",
                    color: "var(--chroma-ink)",
                  }}
                >
                  <code>{activeFile.content}</code>
                </pre>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
