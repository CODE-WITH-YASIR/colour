"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  FileCode2,
  FolderGit2,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { AnalysisProgressCard } from "@/components/AnalysisProgressCard";
import { AnalysisWorkspace } from "@/components/AnalysisWorkspace";
import { Navbar } from "@/components/Navbar";
import type { AnalysisProgressEvent, WebsiteAnalysisResult, WorkspaceProject } from "@/types/chroma";

const REFERENCE_SPECIMENS = [
  {
    id: "saas-telemetry",
    label: "Kestrel Cloud",
    category: "B2B SaaS / Observability",
    url: "https://demo-kestrel.chroma.internal",
  },
  {
    id: "luxury-atelier",
    label: "Maison Solenne",
    category: "Luxury Watchmaking",
    url: "https://demo-solenne.chroma.internal",
  },
  {
    id: "healthcare-portal",
    label: "Verdant Care",
    category: "Clinical Telehealth",
    url: "https://demo-verdantcare.chroma.internal",
  },
];

function HomeContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("analysisId");
  const requestedProjectId = searchParams.get("projectId");

  const [urlInput, setUrlInput] = useState("");
  const [githubInput, setGithubInput] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressEvents, setProgressEvents] = useState<AnalysisProgressEvent[]>([]);
  const [analysis, setAnalysis] = useState<WebsiteAnalysisResult | null>(null);
  const [loadedProject, setLoadedProject] = useState<WorkspaceProject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reasoningStatus, setReasoningStatus] = useState<string>("Deterministic Engine");

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.reasoningMode) {
          setReasoningStatus(
            h.reasoningMode === "multimodal-llm-ready"
              ? "AI-Enhanced + Deterministic Fallback"
              : "Deterministic Engine (No AI Key Needed)"
          );
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!requestedId && !requestedProjectId) return;
    let active = true;
    (async () => {
      try {
        if (requestedProjectId) {
          const pRes = await fetch(`/api/projects?id=${encodeURIComponent(requestedProjectId)}`);
          if (pRes.ok) {
            const pData = (await pRes.json()) as { project?: WorkspaceProject };
            if (pData.project && active) {
              setLoadedProject(pData.project);
              setAnalysis(pData.project.analysis);
              setUrlInput(pData.project.url);
              return;
            }
          }
        }
        const res = await fetch("/api/store");
        if (!res.ok) return;
        const data = (await res.json()) as { analyses?: WebsiteAnalysisResult[] };
        const found = data.analyses?.find((a) => a.id === requestedId);
        if (found && active) {
          setLoadedProject(null);
          setAnalysis(found);
          setUrlInput(found.url);
        }
      } catch {
        // Ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [requestedId, requestedProjectId]);

  const startUniversalAnalysis = async (opts?: {
    overrideWebsiteUrl?: string;
    overrideGithubUrl?: string;
    overrideFiles?: File[];
  }) => {
    const websiteUrl = (opts?.overrideWebsiteUrl ?? urlInput).trim();
    const githubUrl = (opts?.overrideGithubUrl ?? githubInput).trim();
    const files = opts?.overrideFiles ?? uploadedFiles;

    if (!websiteUrl && !githubUrl && files.length === 0) {
      setErrorMsg(
        "Provide a Website URL, a public GitHub repository URL, or upload images, PDFs, ZIP repos, or code files."
      );
      return;
    }

    setErrorMsg(null);
    setAnalysis(null);
    setLoadedProject(null);
    setProgressEvents([]);
    setIsAnalyzing(true);
    if (opts?.overrideWebsiteUrl !== undefined) setUrlInput(opts.overrideWebsiteUrl);

    try {
      let response: Response;
      if (files.length > 0) {
        const fd = new FormData();
        if (websiteUrl) fd.append("websiteUrl", websiteUrl);
        if (githubUrl) fd.append("githubUrl", githubUrl);
        fd.append("stream", "true");
        for (const f of files) {
          fd.append("files", f);
        }
        response = await fetch("/api/analyze", {
          method: "POST",
          headers: { Accept: "text/event-stream" },
          body: fd,
        });
      } else {
        response = await fetch("/api/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            url: websiteUrl || undefined,
            githubUrl: githubUrl || undefined,
            stream: true,
          }),
        });
      }

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({ error: "Analysis request failed" }));
        throw new Error(errData.error || "Analysis request failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const lines = chunk.split("\n");
          let eventName = "message";
          let dataLine = "";
          for (const line of lines) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            if (line.startsWith("data:")) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine);
          if (eventName === "progress") {
            setProgressEvents((prev) => [...prev, parsed as AnalysisProgressEvent]);
          } else if (eventName === "result") {
            const resObj = parsed as WebsiteAnalysisResult;
            setAnalysis(resObj);
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `/?projectId=${encodeURIComponent(resObj.id)}`);
            }
          } else if (eventName === "error") {
            throw new Error(parsed.error || "Analysis failed");
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to analyze inputs");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    setUploadedFiles((prev) => [...prev, ...incoming].slice(0, 12));
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 sm:py-10">
        {!analysis && !isAnalyzing ? (
          <div className="space-y-10">
            <section className="chroma-card chroma-grid-bg relative overflow-hidden p-6 sm:p-12">
              <div className="mx-auto max-w-4xl">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--chroma-surface)",
                      borderColor: "var(--chroma-border-strong)",
                      color: "var(--chroma-ink-secondary)",
                    }}
                  >
                    Universal Design Intelligence & Live Redesign Studio
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-1 font-mono text-[10px]"
                    style={{
                      backgroundColor: "var(--chroma-surface)",
                      borderColor: "var(--chroma-border)",
                      color: "var(--chroma-ink-muted)",
                    }}
                  >
                    Mode: {reasoningStatus}
                  </span>
                </div>

                <h1 className="mt-5 text-center text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.12]">
                  Every Product Has a Colour Identity. Engineer Its True Potential.
                </h1>

                <p
                  className="mx-auto mt-3.5 max-w-2xl text-center text-sm leading-relaxed"
                  style={{ color: "var(--chroma-ink-secondary)" }}
                >
                  Combine any website URL, public GitHub repository, ZIP codebase, images, SVGs,
                  PDFs, or design files. CHROMA extracts context, dynamically engineers five
                  distinct OKLCH systems, lets you edit live, and exports an implementation-ready AI Master Prompt.
                </p>

                {/* Unified Multi-Input Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void startUniversalAnalysis();
                  }}
                  className="chroma-card mt-8 space-y-4 p-5"
                  style={{ backgroundColor: "var(--chroma-surface)" }}
                >
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="relative">
                      <Globe
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                        style={{ color: "var(--chroma-ink-muted)" }}
                      />
                      <input
                        type="text"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="Website URL (e.g. https://stripe.com)"
                        aria-label="Website URL to analyze"
                        className="h-11 w-full rounded-xl border pl-10 pr-3 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--chroma-surface-subtle)",
                          borderColor: "var(--chroma-border-strong)",
                        }}
                      />
                    </div>

                    <div className="relative">
                      <FolderGit2
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                        style={{ color: "var(--chroma-ink-muted)" }}
                      />
                      <input
                        type="text"
                        value={githubInput}
                        onChange={(e) => setGithubInput(e.target.value)}
                        placeholder="Public GitHub Repo (https://github.com/owner/repo)"
                        aria-label="Public GitHub repository URL"
                        className="h-11 w-full rounded-xl border pl-10 pr-3 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--chroma-surface-subtle)",
                          borderColor: "var(--chroma-border-strong)",
                        }}
                      />
                    </div>
                  </div>

                  {/* Universal Dropzone */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileChange(e.dataTransfer.files);
                    }}
                    className="flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row"
                    style={{
                      borderColor: "var(--chroma-border-strong)",
                      backgroundColor: "var(--chroma-surface-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-3 text-xs">
                      <Upload className="h-4 w-4 shrink-0" style={{ color: "var(--chroma-accent)" }} />
                      <div>
                        <p className="font-medium">
                          Drop files or ZIP repository to analyze (or combine with URL above)
                        </p>
                        <p className="text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                          Supports PNG, JPG, JPEG, WEBP, SVG, PDF, ZIP, HTML, CSS, SCSS, JSON, TS, TSX, JS, JSX, MD, TXT
                        </p>
                      </div>
                    </div>

                    <label
                      className="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium"
                      style={{
                        backgroundColor: "var(--chroma-surface)",
                        borderColor: "var(--chroma-border-strong)",
                      }}
                    >
                      Browse Files
                      <input
                        type="file"
                        multiple
                        accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.txt,.md,.html,.htm,.css,.scss,.json,.ts,.tsx,.js,.jsx,.zip"
                        onChange={(e) => handleFileChange(e.target.files)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploadedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {uploadedFiles.map((f, idx) => (
                        <span
                          key={`${f.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                          style={{ borderColor: "var(--chroma-border-strong)" }}
                        >
                          <FileCode2 className="h-3.5 w-3.5" style={{ color: "var(--chroma-accent)" }} />
                          <span>{f.name}</span>
                          <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                            {Math.round(f.size / 1024)}KB
                          </span>
                          <button type="button" onClick={() => removeFile(idx)} aria-label={`Remove ${f.name}`}>
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span style={{ color: "var(--chroma-ink-muted)" }}>Quick specimen:</span>
                      {REFERENCE_SPECIMENS.map((spec) => (
                        <button
                          key={spec.id}
                          type="button"
                          onClick={() => void startUniversalAnalysis({ overrideWebsiteUrl: spec.url, overrideGithubUrl: "", overrideFiles: [] })}
                          className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors hover:opacity-80"
                          style={{ borderColor: "var(--chroma-border)" }}
                        >
                          {spec.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                      style={{ backgroundColor: "var(--chroma-accent)" }}
                    >
                      <span>Analyze & Engineer 5 Systems</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>

                {errorMsg && (
                  <p className="mt-3 text-center text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
                    {errorMsg}
                  </p>
                )}
              </div>
            </section>

            {/* Engineering Pillars */}
            <section className="grid gap-5 md:grid-cols-3">
              <div className="chroma-card p-6">
                <Layers className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">Universal Context Extraction</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Inspects live websites, public GitHub repos, ZIP codebases, PDFs, SVGs, and raster images
                  with explicit source manifests and zero untrusted code execution.
                </p>
              </div>
              <div className="chroma-card p-6">
                <Sparkles className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">Dynamic Non-Fixed Top-5 Engine</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Searches a broad OKLCH candidate space ranked by 15 project-adaptive criteria and
                  ΔE diversity filtering—generating fresh project-specific directions every run.
                </p>
              </div>
              <div className="chroma-card p-6">
                <ShieldCheck className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">Live Studio → Master AI Prompt</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Edit individual elements on the canvas with full Undo/Redo, then click Import Design
                  to generate a 22-section implementation prompt for your coding agent.
                </p>
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void startUniversalAnalysis();
              }}
              className="no-print chroma-card flex flex-wrap items-center gap-2.5 p-3"
            >
              <div className="relative min-w-[240px] flex-1">
                <Globe
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: "var(--chroma-ink-muted)" }}
                />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Enter another public URL..."
                  className="h-9 w-full rounded-lg border pl-9 pr-3 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--chroma-surface-subtle)",
                    borderColor: "var(--chroma-border)",
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={isAnalyzing}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: "var(--chroma-accent)" }}
              >
                <span>{isAnalyzing ? "Analyzing..." : "Re-Analyze"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {analysis && (
                <button
                  type="button"
                  onClick={() => {
                    setAnalysis(null);
                    setLoadedProject(null);
                    setErrorMsg(null);
                    if (typeof window !== "undefined") {
                      window.history.replaceState(null, "", "/");
                    }
                  }}
                  className="h-9 rounded-lg border px-3 text-xs font-medium"
                  style={{ borderColor: "var(--chroma-border)" }}
                >
                  New Session
                </button>
              )}
            </form>

            {errorMsg && (
              <div className="chroma-card p-4 text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
                {errorMsg}
              </div>
            )}

            {isAnalyzing && (
              <AnalysisProgressCard
                events={progressEvents}
                targetUrl={urlInput || githubInput || uploadedFiles.map((f) => f.name).join(", ")}
              />
            )}

            {analysis && !isAnalyzing && (
              <AnalysisWorkspace
                key={loadedProject?.id ?? analysis.id}
                initialAnalysis={analysis}
                initialProject={loadedProject}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs">Loading CHROMA Studio...</div>}>
      <HomeContent />
    </Suspense>
  );
}
