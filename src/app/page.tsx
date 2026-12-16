"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Globe, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { AnalysisProgressCard } from "@/components/AnalysisProgressCard";
import { AnalysisWorkspace } from "@/components/AnalysisWorkspace";
import { Navbar } from "@/components/Navbar";
import { UniversalInputBox } from "@/components/UniversalInputBox";
import { detectFileInputKind, detectUrlInputKind } from "@/lib/universal/input-detector";
import type { AnalysisProgressEvent, WebsiteAnalysisResult, WorkspaceProject } from "@/types/chroma";

function HomeContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("analysisId");
  const requestedProjectId = searchParams.get("projectId");

  const [urlInput, setUrlInput] = useState("");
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
              setUrlInput(pData.project.url.startsWith("upload://") ? "" : pData.project.url);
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
          setUrlInput(found.url.startsWith("upload://") ? "" : found.url);
        }
      } catch {
        // Ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [requestedId, requestedProjectId]);

  const startUniversalAnalysis = async () => {
    const trimmedUrl = urlInput.trim();
    const urlDet = detectUrlInputKind(trimmedUrl);
    const supportedFiles = uploadedFiles.filter(
      (f) => detectFileInputKind(f.name, f.size).supported
    );

    if (trimmedUrl && !urlDet.valid) {
      setErrorMsg(urlDet.reason ?? "Enter a valid website or GitHub repository URL.");
      return;
    }

    if (!trimmedUrl && supportedFiles.length === 0) {
      setErrorMsg(
        "Provide a valid website URL, public GitHub repository URL, or at least one supported file."
      );
      return;
    }

    setErrorMsg(null);
    setAnalysis(null);
    setLoadedProject(null);
    setProgressEvents([]);
    setIsAnalyzing(true);

    try {
      let response: Response;
      if (uploadedFiles.length > 0) {
        const fd = new FormData();
        if (urlDet.valid && urlDet.normalizedUrl) {
          fd.append("url", urlDet.normalizedUrl);
        }
        fd.append("stream", "true");
        for (const f of uploadedFiles) {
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
            url: urlDet.normalizedUrl,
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

  const handleAddFiles = (incoming: File[]) => {
    setUploadedFiles((prev) => [...prev, ...incoming].slice(0, 12));
    setErrorMsg(null);
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClearAll = () => {
    setUrlInput("");
    setUploadedFiles([]);
    setErrorMsg(null);
  };

  const progressTargetLabel =
    urlInput.trim() || uploadedFiles.map((f) => f.name).join(", ") || "project inputs";

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 sm:py-10">
        {!analysis && !isAnalyzing ? (
          <div className="space-y-10">
            <section className="chroma-card chroma-grid-bg relative overflow-hidden p-6 sm:p-12">
              <div className="mx-auto max-w-3xl">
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

                <UniversalInputBox
                  urlValue={urlInput}
                  files={uploadedFiles}
                  isAnalyzing={isAnalyzing}
                  errorMsg={errorMsg}
                  onUrlChange={(val) => {
                    setUrlInput(val);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onAddFiles={handleAddFiles}
                  onRemoveFile={handleRemoveFile}
                  onClearAll={handleClearAll}
                  onSubmit={() => void startUniversalAnalysis()}
                />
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
                  placeholder="Paste any website URL or public GitHub repository URL..."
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
                <span>{isAnalyzing ? "Analyzing..." : "Analyze"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {analysis && (
                <button
                  type="button"
                  onClick={() => {
                    setAnalysis(null);
                    setLoadedProject(null);
                    setUploadedFiles([]);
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
                targetUrl={progressTargetLabel}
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
