"use client";

import React, { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DEFAULT_SCORING_WEIGHTS } from "@/lib/recommendation/palette-ranker";
import type { ScoringWeights, UserSettings } from "@/types/chroma";

const WEIGHT_ENTRIES: Array<{ key: keyof ScoringWeights; label: string }> = [
  { key: "brandRelevance", label: "Brand Relevance" },
  { key: "industrySuitability", label: "Industry Suitability" },
  { key: "audienceAlignment", label: "Audience Alignment" },
  { key: "colorHarmony", label: "Color Harmony" },
  { key: "perceptualBalance", label: "Perceptual Balance (OKLCH)" },
  { key: "visualHierarchy", label: "Visual Hierarchy" },
  { key: "textReadability", label: "Text Readability" },
  { key: "accessibility", label: "Accessibility (WCAG 2.2 AA)" },
  { key: "componentCompatibility", label: "Component Compatibility" },
  { key: "originality", label: "Originality & Anti-Generic Score" },
  { key: "visualDistinction", label: "Visual Distinction" },
  { key: "themeAdaptability", label: "Light & Dark Theme Adaptability" },
  { key: "responsiveReadability", label: "Responsive Readability" },
  { key: "chartSuitability", label: "Chart & Data Visualization Fit" },
  { key: "designConsistency", label: "Design Consistency" },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings>({
    preferredWeights: DEFAULT_SCORING_WEIGHTS,
    defaultThemePolarity: "auto",
    enforceStrictWcagAA: true,
  });
  const [knowledgeVersion, setKnowledgeVersion] = useState<string>("");
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    Promise.all([fetch("/api/store"), fetch("/api/health")])
      .then(async ([storeRes, healthRes]) => {
        if (storeRes.ok) {
          const data = (await storeRes.json()) as { settings?: UserSettings };
          if (data.settings) setSettings(data.settings);
        }
        if (healthRes.ok) {
          const h = (await healthRes.json()) as { knowledgeBaseVersion?: string };
          if (h.knowledgeBaseVersion) setKnowledgeVersion(h.knowledgeBaseVersion);
        }
      })
      .catch(() => {});
  }, []);

  const saveSettings = async () => {
    const res = await fetch("/api/store", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update-settings", settings }),
    });
    if (res.ok) {
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Studio Preferences</h1>
            <p className="text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
              Configure default theme polarity, WCAG enforcement, and multi-criteria ranking weights.
            </p>
          </div>
          <button
            type="button"
            onClick={saveSettings}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            {savedToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            <span>{savedToast ? "Saved Preferences" : "Save Settings"}</span>
          </button>
        </div>

        <div className="chroma-card space-y-4 p-6 text-xs">
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b pb-4"
            style={{ borderColor: "var(--chroma-border)" }}
          >
            <div>
              <p className="font-semibold">CHROMA Intelligence Engine</p>
              <p style={{ color: "var(--chroma-ink-muted)" }}>
                Unified design intelligence runtime with perceptual OKLCH validation and WCAG 2.2 AA gating.
              </p>
            </div>
            {knowledgeVersion && (
              <span
                className="rounded-md px-2.5 py-1 font-mono"
                style={{ backgroundColor: "var(--chroma-surface-subtle)" }}
              >
                KB v{knowledgeVersion}
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
                style={{
                  borderColor: "var(--chroma-border-strong)",
                  backgroundColor: "var(--chroma-surface-subtle)",
                }}
              >
                <option value="auto">Auto (Mixed Light & Dark Directions)</option>
                <option value="light">Prefer Light Mode Primary</option>
                <option value="dark">Prefer Dark Mode Primary</option>
              </select>
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border p-3" style={{ borderColor: "var(--chroma-border)" }}>
              <input
                type="checkbox"
                checked={settings.enforceStrictWcagAA}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    enforceStrictWcagAA: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-blue-700"
              />
              <span>
                <span className="block font-semibold">Strict WCAG 2.2 AA Ranking Gate</span>
                <span style={{ color: "var(--chroma-ink-muted)" }}>
                  Prevents aesthetic or brand-fit scores from outranking recommendations with accessibility failures.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="chroma-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Configurable Scoring Dimension Weights</h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
                Brand-fit and aesthetic weights are heuristic assessments calibrated with deterministic WCAG and OKLCH checks.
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
            {WEIGHT_ENTRIES.map(({ key, label }) => (
              <div key={key} className="chroma-card-subtle p-3 text-xs">
                <div className="flex justify-between font-medium">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round((settings.preferredWeights[key] ?? 0.05) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.01}
                  value={settings.preferredWeights[key] ?? 0.05}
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
