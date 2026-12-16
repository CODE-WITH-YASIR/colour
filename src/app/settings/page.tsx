"use client";

import React, { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DEFAULT_SCORING_WEIGHTS } from "@/lib/recommendation/palette-ranker";
import type { ScoringWeights, UserSettings } from "@/types/chroma";

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings>({
    reasoningMode: "auto",
    preferredWeights: DEFAULT_SCORING_WEIGHTS,
    defaultThemePolarity: "auto",
    enforceStrictWcagAA: true,
  });
  const [healthMode, setHealthMode] = useState<string>("checking...");
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    (async () => {
      const [storeRes, healthRes] = await Promise.all([fetch("/api/store"), fetch("/api/health")]);
      if (storeRes.ok) {
        const data = (await storeRes.json()) as { settings?: UserSettings };
        if (data.settings) setSettings(data.settings);
      }
      if (healthRes.ok) {
        const h = (await healthRes.json()) as { reasoningMode: string; knowledgeBaseVersion: string };
        setHealthMode(`${h.reasoningMode} (KB v${h.knowledgeBaseVersion})`);
      }
    })();
  }, []);

  const handleSave = async () => {
    const res = await fetch("/api/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update-settings", settings }),
    });
    if (res.ok) {
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1600);
    }
  };

  const weightEntries: Array<{ key: keyof ScoringWeights; label: string }> = [
    { key: "brandRelevance", label: "Brand Relevance" },
    { key: "industrySuitability", label: "Industry Suitability" },
    { key: "audienceAlignment", label: "Audience Alignment" },
    { key: "colorHarmony", label: "Color Harmony" },
    { key: "perceptualBalance", label: "Perceptual Balance" },
    { key: "visualHierarchy", label: "Visual Hierarchy" },
    { key: "textReadability", label: "Text Readability" },
    { key: "accessibility", label: "WCAG 2.2 AA Accessibility" },
    { key: "originality", label: "Originality" },
    { key: "designConsistency", label: "Design Consistency" },
  ];

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: "var(--chroma-ink-muted)" }}>
              Platform Configuration
            </span>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Engine & Scoring Settings</h1>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            {savedToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            <span>{savedToast ? "Saved" : "Save Settings"}</span>
          </button>
        </div>

        <div className="chroma-card space-y-4 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4" style={{ borderColor: "var(--chroma-border)" }}>
            <div>
              <p className="font-semibold">Server Reasoning Runtime</p>
              <p style={{ color: "var(--chroma-ink-muted)" }}>
                When GEMINI_API_KEY or OPENAI_API_KEY is configured server-side, multimodal LLM enrichment activates automatically.
              </p>
            </div>
            <span className="rounded-md px-2.5 py-1 font-mono" style={{ backgroundColor: "var(--chroma-surface-subtle)" }}>
              {healthMode}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="block font-semibold">Reasoning Mode</span>
              <select
                value={settings.reasoningMode}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    reasoningMode: e.target.value as UserSettings["reasoningMode"],
                  }))
                }
                className="w-full rounded-lg border px-3 py-2"
                style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
              >
                <option value="auto">Auto (LLM if available + Deterministic Hybrid)</option>
                <option value="deterministic-hybrid">Deterministic Evidence Engine Only</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="block font-semibold">Default Theme Polarity</span>
              <select
                value={settings.defaultThemePolarity}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    defaultThemePolarity: e.target.value as UserSettings["defaultThemePolarity"],
                  }))
                }
                className="w-full rounded-lg border px-3 py-2"
                style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
              >
                <option value="auto">Auto (Mixed Light & Dark Directions)</option>
                <option value="light">Prefer Light Mode Primary</option>
                <option value="dark">Prefer Dark Mode Primary</option>
              </select>
            </label>
          </div>
        </div>

        <div className="chroma-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Configurable Scoring Dimension Weights</h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
                Accessibility gate enforcement remains active regardless of aesthetic weighting.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, preferredWeights: DEFAULT_SCORING_WEIGHTS }))
              }
              className="rounded-lg border px-2.5 py-1 text-xs"
              style={{ borderColor: "var(--chroma-border)" }}
            >
              Reset Defaults
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {weightEntries.map(({ key, label }) => (
              <div key={key} className="chroma-card-subtle p-3 text-xs">
                <div className="flex justify-between font-medium">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(settings.preferredWeights[key] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.01}
                  value={settings.preferredWeights[key]}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      preferredWeights: {
                        ...prev.preferredWeights,
                        [key]: Number(e.target.value),
                      },
                    }))
                  }
                  className="mt-2 w-full accent-blue-700"
                />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
