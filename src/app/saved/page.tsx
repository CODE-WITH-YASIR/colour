"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { exportCssVariables } from "@/lib/export/exporters";
import type { SavedPaletteEntry } from "@/lib/storage/store";

export default function SavedPalettesPage() {
  const [saved, setSaved] = useState<SavedPaletteEntry[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/store");
        if (res.ok) {
          const data = (await res.json()) as { savedPalettes?: SavedPaletteEntry[] };
          setSaved(data.savedPalettes ?? []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleDelete = async (id: string) => {
    const res = await fetch("/api/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete-saved", id }),
    });
    if (res.ok) {
      const data = (await res.json()) as { savedPalettes: SavedPaletteEntry[] };
      setSaved(data.savedPalettes);
      setCompareIds((prev) => prev.filter((c) => c !== id));
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 3
          ? [...prev, id]
          : [...prev.slice(1), id]
    );
  };

  const copyCss = async (entry: SavedPaletteEntry) => {
    await navigator.clipboard.writeText(exportCssVariables(entry.palette));
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 1200);
  };

  const comparedEntries = saved.filter((s) => compareIds.includes(s.id));

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 sm:px-6">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
            Design Library
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Saved Palettes & Comparison</h1>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Select up to 3 saved color systems to compare scores, WCAG pass rates, and tokens side-by-side.
          </p>
        </div>

        {comparedEntries.length > 0 && (
          <section className="chroma-card p-6">
            <h2 className="text-sm font-semibold">Side-by-Side Comparison ({comparedEntries.length})</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {comparedEntries.map((entry) => {
                const t = entry.palette.tokens;
                return (
                  <div key={entry.id} className="chroma-card-subtle p-4 text-xs">
                    <p className="font-semibold">{entry.palette.name}</p>
                    <p style={{ color: "var(--chroma-ink-muted)" }}>
                      {entry.hostname} • Score {entry.palette.scores.overallScore}/100
                    </p>
                    <div className="mt-3 flex h-8 overflow-hidden rounded border" style={{ borderColor: "var(--chroma-border)" }}>
                      {[t.background.hex, t.surface.hex, t.primary.hex, t.secondary.hex, t.accent.hex, t.bodyText.hex].map(
                        (hex, i) => (
                          <div key={i} className="flex-1" style={{ backgroundColor: hex }} />
                        )
                      )}
                    </div>
                    <dl className="mt-3 space-y-1 font-mono text-[11px]">
                      <div className="flex justify-between">
                        <dt>WCAG AA</dt>
                        <dd>{entry.palette.accessibility.aaPassCount}/{entry.palette.accessibility.totalChecks}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Harmony</dt>
                        <dd>{entry.palette.harmony}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Primary</dt>
                        <dd>{t.primary.hex}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>CTA</dt>
                        <dd>{t.cta.hex}</dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {loading ? (
          <p className="text-xs" style={{ color: "var(--chroma-ink-muted)" }}>Loading saved palettes...</p>
        ) : saved.length === 0 ? (
          <div className="chroma-card p-8 text-center text-sm" style={{ color: "var(--chroma-ink-muted)" }}>
            No palettes saved yet. Run a website analysis and click Save on any recommended color direction.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {saved.map((entry) => {
              const t = entry.palette.tokens;
              const isCompared = compareIds.includes(entry.id);
              return (
                <div key={entry.id} className="chroma-card p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
                        {entry.hostname} • {entry.industryLabel}
                      </span>
                      <h3 className="mt-0.5 text-sm font-semibold">{entry.palette.name}</h3>
                    </div>
                    <span className="rounded px-2 py-0.5 font-mono text-xs font-semibold" style={{ backgroundColor: "var(--chroma-surface-subtle)" }}>
                      {entry.palette.scores.overallScore}
                    </span>
                  </div>

                  <div className="mt-3 flex h-10 overflow-hidden rounded-lg border" style={{ borderColor: "var(--chroma-border)" }}>
                    {[t.background.hex, t.surface.hex, t.primary.hex, t.secondary.hex, t.accent.hex, t.cta.hex].map(
                      (hex, idx) => (
                        <div key={idx} className="flex-1" style={{ backgroundColor: hex }} title={hex} />
                      )
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleCompare(entry.id)}
                      className="rounded-lg border px-2.5 py-1 font-medium"
                      style={{
                        borderColor: isCompared ? "var(--chroma-accent)" : "var(--chroma-border)",
                        color: isCompared ? "var(--chroma-accent)" : "var(--chroma-ink)",
                      }}
                    >
                      {isCompared ? "Selected to Compare" : "Compare"}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyCss(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium"
                        style={{ borderColor: "var(--chroma-border)" }}
                      >
                        {copiedId === entry.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedId === entry.id ? "Copied" : "CSS"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.id)}
                        aria-label="Delete saved palette"
                        className="rounded-lg border p-1.5"
                        style={{ borderColor: "var(--chroma-border)", color: "var(--chroma-danger)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
