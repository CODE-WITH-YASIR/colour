"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { WebsiteAnalysisResult } from "@/types/chroma";

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState<WebsiteAnalysisResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/store");
        if (res.ok) {
          const data = (await res.json()) as { analyses?: WebsiteAnalysisResult[] };
          setAnalyses(data.analyses ?? []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 sm:px-6">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Audit Archive
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Analysis History</h1>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Re-open previous website intelligence reports, extracted evidence, and recommended palettes.
          </p>
        </div>

        {loading ? (
          <p className="text-xs" style={{ color: "var(--chroma-ink-muted)" }}>Loading analysis history...</p>
        ) : analyses.length === 0 ? (
          <div className="chroma-card p-8 text-center text-sm" style={{ color: "var(--chroma-ink-muted)" }}>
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
      </main>
    </div>
  );
}
