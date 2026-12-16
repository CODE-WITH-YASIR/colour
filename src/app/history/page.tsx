"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FolderKanban } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { WebsiteAnalysisResult, WorkspaceProject } from "@/types/chroma";

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState<WebsiteAnalysisResult[]>([]);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/store");
        if (res.ok) {
          const data = (await res.json()) as {
            analyses?: WebsiteAnalysisResult[];
            projects?: WorkspaceProject[];
          };
          setAnalyses(data.analyses ?? []);
          setProjects(data.projects ?? []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-[1380px] space-y-8 px-4 py-8 sm:px-6">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Project Version Control & Audit Archive
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Saved Projects & History</h1>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Resume any autosaved studio project with all element overrides, snapshots, and undo history intact, or inspect raw analyses.
          </p>
        </div>

        {/* Saved Studio Projects */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
            <h2 className="text-sm font-semibold">Studio Projects ({projects.length})</h2>
          </div>

          {loading ? (
            <p className="text-xs" style={{ color: "var(--chroma-ink-muted)" }}>Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="chroma-card p-6 text-center text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              No studio projects saved yet. Analyze a website to start an autosaved studio project.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {projects.map((proj) => (
                <div key={proj.id} className="chroma-card flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{proj.hostname}</span>
                      <span className="rounded px-2 py-0.5 font-mono text-[10px]" style={{ backgroundColor: "var(--chroma-surface-subtle)" }}>
                        {proj.themePolarity}
                      </span>
                    </div>
                    <p className="font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      {Object.keys(proj.elementOverrides).length} element overrides •{" "}
                      {proj.snapshots.length} snapshots • {proj.history.length} edits
                    </p>
                    <p className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      Updated {new Date(proj.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <Link
                    href={`/?projectId=${encodeURIComponent(proj.id)}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--chroma-accent)" }}
                  >
                    <span>Resume Studio</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Raw Analyses */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Analysis Archive ({analyses.length})</h2>
          {!loading && analyses.length === 0 ? (
            <div className="chroma-card p-6 text-center text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              No website analyses recorded yet. Start on the Studio page to analyze a website.
            </div>
          ) : (
            <div className="space-y-3">
              {analyses.map((item) => {
                const top = item.palettes[0];
                return (
                  <div key={item.id} className="chroma-card flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{item.extraction.hostname}</span>
                        <span
                          className="rounded px-2 py-0.5 font-mono text-[10px]"
                          style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
                        >
                          {item.brand.primaryIndustry.label}
                        </span>
                        <span className="font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
                        {item.extraction.content.title || item.url}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      {top && (
                        <div className="flex h-6 w-24 overflow-hidden rounded border" style={{ borderColor: "var(--chroma-border)" }}>
                          {[top.tokens.background.hex, top.tokens.primary.hex, top.tokens.secondary.hex, top.tokens.accent.hex].map(
                            (hex, idx) => (
                              <div key={idx} className="flex-1" style={{ backgroundColor: hex }} />
                            )
                          )}
                        </div>
                      )}
                      <Link
                        href={`/?analysisId=${encodeURIComponent(item.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                        style={{ borderColor: "var(--chroma-border-strong)" }}
                      >
                        <span>Open Report</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
