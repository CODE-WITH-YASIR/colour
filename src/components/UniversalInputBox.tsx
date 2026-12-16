"use client";

import React, { useMemo, useRef, useState } from "react";
import { ArrowRight, Globe, Upload, X } from "lucide-react";
import {
  detectFileInputKind,
  detectUrlInputKind,
} from "@/lib/universal/input-detector";

interface UniversalInputBoxProps {
  urlValue: string;
  files: File[];
  isAnalyzing: boolean;
  errorMsg: string | null;
  onUrlChange: (value: string) => void;
  onAddFiles: (incoming: File[]) => void;
  onRemoveFile: (index: number) => void;
  onClearAll: () => void;
  onSubmit: () => void;
}

export function UniversalInputBox({
  urlValue,
  files,
  isAnalyzing,
  errorMsg,
  onUrlChange,
  onAddFiles,
  onRemoveFile,
  onClearAll,
  onSubmit,
}: UniversalInputBoxProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const urlDetection = useMemo(() => detectUrlInputKind(urlValue), [urlValue]);
  const fileDetections = useMemo(
    () => files.map((f) => detectFileInputKind(f.name, f.size)),
    [files]
  );

  const supportedFilesCount = fileDetections.filter((d) => d.supported).length;
  const unsupportedFiles = fileDetections.filter((d) => !d.supported);

  const hasValidUrl = urlValue.trim().length > 0 && urlDetection.valid;
  const hasInvalidUrl = urlValue.trim().length > 0 && !urlDetection.valid;
  const canAnalyze =
    !isAnalyzing &&
    !hasInvalidUrl &&
    (hasValidUrl || supportedFilesCount > 0);

  const hasAnyInput = urlValue.trim().length > 0 || files.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canAnalyze) onSubmit();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          onAddFiles(Array.from(e.dataTransfer.files));
        }
      }}
      className="chroma-card mt-6 overflow-hidden transition-all"
      style={{
        backgroundColor: isDragging
          ? "color-mix(in srgb, var(--chroma-accent-soft) 40%, var(--chroma-surface))"
          : "var(--chroma-surface)",
        borderColor: isDragging ? "var(--chroma-accent)" : "var(--chroma-border-strong)",
      }}
    >
      <div className="space-y-3 p-3.5 sm:p-4">
        {/* Compact URL + Primary Action Row */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex flex-1 items-center">
            <Globe
              className="pointer-events-none absolute left-3.5 h-4 w-4"
              style={{ color: hasInvalidUrl ? "var(--chroma-danger)" : "var(--chroma-ink-muted)" }}
            />
            <input
              type="text"
              value={urlValue}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder="Paste any URL or drop your files..."
              aria-label="Paste any URL or drop your files"
              className="h-11 w-full rounded-xl border pl-10 pr-9 text-sm outline-none transition-colors focus:ring-2 focus:ring-blue-600/20"
              style={{
                backgroundColor: "var(--chroma-surface-subtle)",
                borderColor: hasInvalidUrl ? "var(--chroma-danger)" : "var(--chroma-border)",
              }}
            />
            {hasAnyInput && (
              <button
                type="button"
                onClick={onClearAll}
                aria-label="Clear input"
                className="absolute right-2.5 rounded-md p-1 transition-colors hover:bg-black/5"
                style={{ color: "var(--chroma-ink-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!canAnalyze}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            <span>{isAnalyzing ? "Analyzing..." : "Analyze"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Integrated Drop / Browse Bar */}
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-2.5 transition-colors"
          style={{
            borderColor: isDragging ? "var(--chroma-accent)" : "var(--chroma-border)",
            backgroundColor: "var(--chroma-surface-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 text-xs font-medium transition-opacity hover:opacity-80"
            style={{ color: "var(--chroma-ink-secondary)" }}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />
            <span>Drop files or Browse</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            aria-label="Drop files or Browse"
            accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.txt,.md,.html,.htm,.css,.scss,.json,.ts,.tsx,.js,.jsx,.zip"
            onChange={(e) => {
              if (e.target.files?.length) {
                onAddFiles(Array.from(e.target.files));
                e.target.value = "";
              }
            }}
            className="hidden"
          />
        </div>

        {/* Selected File Chips (only rendered when files exist) */}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {fileDetections.map((det, idx) => (
              <span
                key={`${det.fileName}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                style={{
                  borderColor: det.supported ? "var(--chroma-border)" : "var(--chroma-danger)",
                  backgroundColor: "var(--chroma-surface-subtle)",
                }}
              >
                <span className="max-w-[190px] truncate font-medium">{det.fileName}</span>
                <button
                  type="button"
                  onClick={() => onRemoveFile(idx)}
                  aria-label={`Remove ${det.fileName}`}
                  className="rounded p-0.5 hover:bg-black/5"
                  style={{ color: "var(--chroma-ink-muted)" }}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Validation / Error Feedback (only rendered when needed) */}
        {hasInvalidUrl && urlDetection.reason && (
          <p className="text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
            {urlDetection.reason}
          </p>
        )}

        {unsupportedFiles.length > 0 && (
          <div className="space-y-1 text-xs" style={{ color: "var(--chroma-danger)" }}>
            {unsupportedFiles.map((u, idx) => (
              <p key={idx}>{u.reason}</p>
            ))}
          </div>
        )}

        {errorMsg && (
          <p className="text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
            {errorMsg}
          </p>
        )}
      </div>
    </form>
  );
}
