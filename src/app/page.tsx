"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Globe, Layers, ShieldCheck, Sparkles } from "lucide-react";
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
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressEvents, setProgressEvents] = useState<AnalysisProgressEvent[]>([]);
  const [analysis, setAnalysis] = useState<WebsiteAnalysisResult | null>(null);
  const [loadedProject, setLoadedProject] = useState<WorkspaceProject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const startAnalysis = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setErrorMsg("Enter a public website URL (e.g., https://stripe.com) or select a specimen.");
      return;
    }

    setErrorMsg(null);
    setAnalysis(null);
    setLoadedProject(null);
    setProgressEvents([]);
    setIsAnalyzing(true);
    setUrlInput(trimmed);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ url: trimmed, stream: true }),
      });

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
      setErrorMsg(err instanceof Error ? err.message : "Failed to analyze website");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 sm:py-10">
        {/* Compact URL Header when inside workspace, or Hero Landing when idle */}
        {!analysis && !isAnalyzing ? (
          <div className="space-y-12">
            <section className="chroma-card chroma-grid-bg relative overflow-hidden p-8 sm:p-14">
              <div className="mx-auto max-w-3xl text-center">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wider"
                  style={{
                    backgroundColor: "var(--chroma-surface)",
                    borderColor: "var(--chroma-border-strong)",
                    color: "var(--chroma-ink-secondary)",
                  }}
                >
                  AI Website Color Intelligence & Design Engineering
                </span>

                <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.12]">
                  Every Website Has a Color Identity. Discover Its True Potential.
                </h1>

                <p
                  className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed sm:text-base"
                  style={{ color: "var(--chroma-ink-secondary)" }}
                >
                  Enter any public website URL. CHROMA renders the live site in an isolated
                  browser, audits its existing design system, infers brand and audience context,
                  and engineers WCAG 2.2 AA verified OKLCH color systems you can preview live.
                </p>

                {/* URL Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void startAnalysis(urlInput);
                  }}
                  className="mx-auto mt-8 flex max-w-2xl flex-col gap-2.5 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Globe
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                      style={{ color: "var(--chroma-ink-muted)" }}
                    />
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com"
                      aria-label="Website URL to analyze"
                      className="h-12 w-full rounded-xl border pl-10 pr-4 text-sm outline-none transition-colors"
                      style={{
                        backgroundColor: "var(--chroma-surface)",
                        borderColor: "var(--chroma-border-strong)",
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                    style={{ backgroundColor: "var(--chroma-accent)" }}
                  >
                    <span>Analyze Website</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                {errorMsg && (
                  <p className="mt-3 text-xs font-medium" style={{ color: "var(--chroma-danger)" }}>
                    {errorMsg}
                  </p>
                )}

                {/* Reference Specimens */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span style={{ color: "var(--chroma-ink-muted)" }}>Inspect reference specimen:</span>
                  {REFERENCE_SPECIMENS.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => void startAnalysis(spec.url)}
                      className="rounded-lg border px-3 py-1.5 font-medium transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: "var(--chroma-surface)",
                        borderColor: "var(--chroma-border-strong)",
                      }}
                    >
                      {spec.label}{" "}
                      <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                        ({spec.category})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Engineering Pillars */}
            <section className="grid gap-5 md:grid-cols-3">
              <div className="chroma-card p-6">
                <Layers className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">Multi-Evidence Site Intelligence</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Extracts DOM hierarchy, computed CSS variables, typography, and rendered
                  screenshot clusters—strictly separating observed facts from AI brand hypotheses.
                </p>
              </div>
              <div className="chroma-card p-6">
                <Sparkles className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">OKLCH Perceptual Engineering</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Generates 4 distinct design directions with 19 semantic tokens, 50–950 tonal
                  scales, and paired light/dark polarity via gamut-safe OKLCH geometry.
                </p>
              </div>
              <div className="chroma-card p-6">
                <ShieldCheck className="h-5 w-5" style={{ color: "var(--chroma-accent)" }} />
                <h2 className="mt-3 text-base font-semibold">WCAG 2.2 AA Gate & Live Preview</h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--chroma-ink-secondary)" }}>
                  Verifies 4.5:1 text, 3:1 UI/focus contrast, and CVD separation while letting you
                  compare original vs recolored views with a live split slider.
                </p>
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Persistent Quick-Analyze Bar inside Workspace */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void startAnalysis(urlInput);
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

            {isAnalyzing && <AnalysisProgressCard events={progressEvents} targetUrl={urlInput} />}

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
