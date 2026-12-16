"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { AnalysisProgressEvent } from "@/types/chroma";

const ORDERED_STAGES: Array<{ key: AnalysisProgressEvent["stage"]; title: string }> = [
  { key: "security", title: "URL & SSRF Security Gate" },
  { key: "browser", title: "Isolated Browser Rendering" },
  { key: "extraction", title: "DOM, CSS & Screenshot Extraction" },
  { key: "intelligence", title: "Brand & Audience Classification" },
  { key: "palettes", title: "OKLCH Palette Engineering" },
  { key: "accessibility", title: "WCAG 2.2 AA & Scoring Gate" },
  { key: "preview", title: "Live Website Recolor Sandbox" },
];

export function AnalysisProgressCard({
  events,
  targetUrl,
}: {
  events: AnalysisProgressEvent[];
  targetUrl: string;
}) {
  const latest = events[events.length - 1];
  const currentStage = latest?.stage ?? "security";
  const progress = latest?.progress ?? 8;
  const currentIndex = ORDERED_STAGES.findIndex((s) => s.key === currentStage);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="chroma-card mx-auto max-w-2xl p-6 sm:p-8"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Multi-Stage Design Pipeline
          </span>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            Analyzing {targetUrl}
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--chroma-ink-secondary)" }}>
            {latest?.detail ?? "Initializing isolated analysis environment..."}
          </p>
        </div>
        <span className="font-mono text-sm font-semibold tabular-nums">{progress}%</span>
      </div>

      <div
        className="mt-5 h-1.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: "var(--chroma-accent)" }}
          initial={{ width: "6%" }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>

      <div className="mt-6 space-y-2.5">
        {ORDERED_STAGES.map((stage, idx) => {
          const isDone = currentStage === "complete" || (currentIndex !== -1 && idx < currentIndex);
          const isActive = currentStage === stage.key;
          return (
            <div
              key={stage.key}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
              style={{
                backgroundColor: isActive ? "var(--chroma-surface-subtle)" : "transparent",
                color: isDone || isActive ? "var(--chroma-ink)" : "var(--chroma-ink-muted)",
              }}
            >
              <div className="flex items-center gap-2.5">
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--chroma-success)" }} />
                ) : isActive ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" style={{ color: "var(--chroma-accent)" }} />
                ) : (
                  <span
                    className="h-2 w-2 rounded-full mx-1"
                    style={{ backgroundColor: "var(--chroma-border-strong)" }}
                  />
                )}
                <span className={isActive ? "font-semibold" : "font-medium"}>{stage.title}</span>
              </div>
              <span className="font-mono text-[11px]">
                {isDone ? "DONE" : isActive ? "RUNNING" : "QUEUED"}
              </span>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
