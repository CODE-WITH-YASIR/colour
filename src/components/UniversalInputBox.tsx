"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileArchive,
  FileCode2,
  FileText,
  FolderGit2,
  Globe,
  Image as ImageIcon,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import {
  detectFileInputKind,
  detectUrlInputKind,
  type FileDetectionResult,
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

function FileKindIcon({ kind }: { kind: FileDetectionResult["kind"] }) {
  if (kind === "zip") return <FileArchive className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />;
  if (kind === "image" || kind === "svg") return <ImageIcon className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />;
  if (kind === "pdf" || kind === "document") return <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />;
  if (kind === "unsupported") return <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-danger)" }} />;
  return <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--chroma-accent)" }} />;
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
      className="chroma-card mt-8 overflow-hidden transition-colors"
      style={{
        backgroundColor: "var(--chroma-surface)",
        borderColor: isDragging ? "var(--chroma-accent)" : "var(--chroma-border-strong)",
      }}
    >
      {/* Unified URL + Dropzone Container */}
      <div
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
        className="space-y-4 p-4 sm:p-5"
        style={{
          backgroundColor: isDragging
            ? "color-mix(in srgb, var(--chroma-accent-soft) 45%, var(--chroma-surface))"
            : "var(--chroma-surface)",
        }}
      >
        {/* Unified Resource URL Input */}
        <div className="space-y-2">
          <div className="relative flex items-center">
            {urlDetection.kind === "github" ? (
              <FolderGit2
                className="pointer-events-none absolute left-3.5 h-4 w-4"
                style={{ color: "var(--chroma-accent)" }}
              />
            ) : (
              <Globe
                className="pointer-events-none absolute left-3.5 h-4 w-4"
                style={{ color: hasInvalidUrl ? "var(--chroma-danger)" : "var(--chroma-ink-muted)" }}
              />
            )}

            <input
              type="text"
              value={urlValue}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder="Paste any website URL or public GitHub repository URL..."
              aria-label="Universal website or GitHub repository URL"
              className="h-12 w-full rounded-xl border pl-10 pr-24 text-sm outline-none transition-colors"
              style={{
                backgroundColor: "var(--chroma-surface-subtle)",
                borderColor: hasInvalidUrl ? "var(--chroma-danger)" : "var(--chroma-border-strong)",
              }}
            />

            {urlDetection.kind !== "empty" && (
              <span
                className="pointer-events-none absolute right-3 inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--chroma-surface)",
                  border: "1px solid var(--chroma-border)",
                  color: urlDetection.valid ? "var(--chroma-success)" : "var(--chroma-danger)",
                }}
              >
                {urlDetection.valid ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertCircle className="h-3 w-3" />
                )}
                <span>{urlDetection.kind === "github" ? "GitHub" : urlDetection.kind === "website" ? "Website" : "Invalid"}</span>
              </span>
            )}
          </div>

          {hasInvalidUrl && urlDetection.reason && (
            <p className="text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
              {urlDetection.reason}
            </p>
          )}
        </div>

        {/* Integrated Drop Area inside the same unified input box */}
        <div
          className="flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3.5 sm:flex-row"
          style={{
            borderColor: isDragging ? "var(--chroma-accent)" : "var(--chroma-border-strong)",
            backgroundColor: "var(--chroma-surface-subtle)",
          }}
        >
          <div className="flex items-center gap-3 text-xs">
            <Upload className="h-4 w-4 shrink-0" style={{ color: "var(--chroma-accent)" }} />
            <div>
              <p className="font-medium">
                Drag & drop files or ZIP archives here, or combine with the URL above
              </p>
              <p className="text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                PNG, JPG, JPEG, WEBP, SVG, PDF, ZIP repository, HTML, CSS, SCSS, JSON, TS, TSX, JS, JSX, MD, TXT
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-85"
            style={{
              backgroundColor: "var(--chroma-surface)",
              borderColor: "var(--chroma-border-strong)",
            }}
          >
            Browse Files
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            aria-label="Browse files or ZIP archives"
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

        {/* Selected Files & Automatic Detection List */}
        {files.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {fileDetections.map((det, idx) => (
                <div
                  key={`${det.fileName}-${idx}`}
                  className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: det.supported ? "var(--chroma-border-strong)" : "var(--chroma-danger)",
                    backgroundColor: "var(--chroma-surface-subtle)",
                  }}
                >
                  <FileKindIcon kind={det.kind} />
                  <span className="max-w-[180px] truncate font-medium">{det.fileName}</span>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                    style={{
                      backgroundColor: "var(--chroma-surface)",
                      color: det.supported ? "var(--chroma-ink-muted)" : "var(--chroma-danger)",
                    }}
                  >
                    {det.label}
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {Math.max(1, Math.round(files[idx].size / 1024))}KB
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveFile(idx)}
                    aria-label={`Remove ${det.fileName}`}
                    className="rounded p-0.5 hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {unsupportedFiles.length > 0 && (
              <div className="space-y-1 text-xs" style={{ color: "var(--chroma-danger)" }}>
                {unsupportedFiles.map((u, idx) => (
                  <p key={idx}>{u.reason}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Action Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5"
          style={{ borderColor: "var(--chroma-border)" }}
        >
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            {hasAnyInput ? (
              <>
                <span className="font-mono text-[11px]">
                  Detected:{" "}
                  {[
                    hasValidUrl ? urlDetection.label : null,
                    supportedFilesCount > 0
                      ? `${supportedFilesCount} supported file${supportedFilesCount === 1 ? "" : "s"}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" + ") || "Waiting for valid input"}
                </span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: "var(--chroma-border)",
                    color: "var(--chroma-ink-secondary)",
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </>
            ) : (
              <span>Automatic input detection enabled — paste a URL, drop files, or combine both.</span>
            )}
          </div>

          <button
            type="submit"
            disabled={!canAnalyze}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            <span>{isAnalyzing ? "Analyzing..." : "Analyze"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <p className="text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
            {errorMsg}
          </p>
        )}
      </div>
    </form>
  );
}
