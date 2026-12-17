"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, RefreshCw, Sparkles, X } from "lucide-react";

interface MasterPromptModalProps {
  open: boolean;
  initialPrompt: string;
  versionLabel: string;
  onClose: () => void;
  onRegenerate: () => string;
}

export function MasterPromptModal({
  open,
  initialPrompt,
  versionLabel,
  onClose,
  onRegenerate,
}: MasterPromptModalProps) {
  const [promptText, setPromptText] = useState(initialPrompt);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) setPromptText(initialPrompt);
  }, [open, initialPrompt]);

  if (!open) return null;

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const downloadFile = (ext: "md" | "txt") => {
    const blob = new Blob([promptText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chroma-master-redesign-prompt.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6">
      <div
        className="chroma-card flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: "var(--chroma-surface)" }}
      >
        {/* Modal Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
              <h2 className="text-sm font-semibold">
                Generate Master Prompt — AI Implementation Specification
              </h2>
              <span
                className="rounded px-2 py-0.5 font-mono text-[10px]"
                style={{ backgroundColor: "var(--chroma-surface)", border: "1px solid var(--chroma-border)" }}
              >
                {versionLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
              Reflects your exact edited tokens, locked colors, element overrides, and project architecture. Ready for Claude Code, Cursor, Windsurf, Gemini, or ChatGPT.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Master Prompt Workspace"
            className="rounded-lg border p-1.5"
            style={{ borderColor: "var(--chroma-border)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs"
          style={{ borderColor: "var(--chroma-border)" }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyPrompt}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-semibold text-white"
              style={{ backgroundColor: "var(--chroma-accent)" }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "COPIED MASTER PROMPT" : "COPY MASTER PROMPT"}</span>
            </button>

            <button
              type="button"
              onClick={() => setPromptText(onRegenerate())}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-medium"
              style={{ borderColor: "var(--chroma-border-strong)" }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Regenerate from Canvas</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFile("md")}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>.MD</span>
            </button>
            <button
              type="button"
              onClick={() => downloadFile("txt")}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>.TXT</span>
            </button>
          </div>
        </div>

        {/* Editable Prompt Workspace */}
        <div className="flex-1 overflow-hidden p-4">
          <textarea
            aria-label="Editable Master AI Implementation Prompt"
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            className="h-full w-full resize-none rounded-xl border p-4 font-mono text-xs leading-relaxed outline-none"
            style={{
              borderColor: "var(--chroma-border-strong)",
              backgroundColor: "var(--chroma-bg)",
              color: "var(--chroma-ink)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
