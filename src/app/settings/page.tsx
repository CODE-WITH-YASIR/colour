"use client";

import React, { useEffect, useState } from "react";
import { Check, KeyRound, Save, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DEFAULT_SCORING_WEIGHTS } from "@/lib/recommendation/palette-ranker";
import type { ScoringWeights, UserSettings } from "@/types/chroma";

interface MaskedKeyStatus {
  configured: boolean;
  provider: "gemini" | "openai" | "none";
  maskedKey?: string;
  model?: string;
  source: "user-vault" | "env" | "none";
  testWarning?: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings>({
    reasoningMode: "auto",
    preferredWeights: DEFAULT_SCORING_WEIGHTS,
    defaultThemePolarity: "auto",
    enforceStrictWcagAA: true,
  });
  const [healthMode, setHealthMode] = useState<string>("checking...");
  const [savedToast, setSavedToast] = useState(false);

  const [keyStatus, setKeyStatus] = useState<MaskedKeyStatus>({
    configured: false,
    provider: "none",
    source: "none",
  });
  const [keyProvider, setKeyProvider] = useState<"gemini" | "openai">("gemini");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [keyFeedback, setKeyFeedback] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState(false);

  useEffect(() => {
    (async () => {
      const [storeRes, healthRes, keyRes] = await Promise.all([
        fetch("/api/store"),
        fetch("/api/health"),
        fetch("/api/settings/ai-key"),
      ]);
      if (storeRes.ok) {
        const data = (await storeRes.json()) as { settings?: UserSettings };
        if (data.settings) setSettings(data.settings);
      }
      if (healthRes.ok) {
        const h = (await healthRes.json()) as { reasoningMode: string; knowledgeBaseVersion: string };
        setHealthMode(`${h.reasoningMode} (KB v${h.knowledgeBaseVersion})`);
      }
      if (keyRes.ok) {
        const k = (await keyRes.json()) as MaskedKeyStatus;
        setKeyStatus(k);
        if (k.provider === "gemini" || k.provider === "openai") setKeyProvider(k.provider);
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

  const handleSaveAiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingKey(true);
    setKeyFeedback(null);
    try {
      const res = await fetch("/api/settings/ai-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: keyProvider,
          apiKey: apiKeyInput.trim(),
          model: modelInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyFeedback(data.error ?? "Failed to store key");
      } else {
        setKeyStatus(data);
        setApiKeyInput("");
        setKeyFeedback(
          data.testWarning ??
            `Saved ${data.provider.toUpperCase()} key securely server-side (${data.maskedKey}).`
        );
      }
    } finally {
      setSavingKey(false);
    }
  };

  const handleRemoveAiKey = async () => {
    const res = await fetch("/api/settings/ai-key", { method: "DELETE" });
    if (res.ok) {
      const data = (await res.json()) as MaskedKeyStatus;
      setKeyStatus(data);
      setKeyFeedback("API key removed. Platform runs cleanly on the Deterministic Color Intelligence Engine.");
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
              Platform Configuration & AI Key Vault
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

        {/* Optional Server-Side AI Provider Key Vault */}
        <section className="chroma-card space-y-4 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4" style={{ borderColor: "var(--chroma-border)" }}>
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
              <div>
                <h2 className="text-sm font-semibold">Optional AI Provider Key (Server-Side Only)</h2>
                <p style={{ color: "var(--chroma-ink-muted)" }}>
                  Keys are stored strictly server-side and never exposed to client bundles. If omitted, invalid, rate-limited, or offline, CHROMA automatically uses its Deterministic Engine without interrupting your workflow.
                </p>
              </div>
            </div>
            <span className="rounded-md px-2.5 py-1 font-mono" style={{ backgroundColor: "var(--chroma-surface-subtle)" }}>
              {keyStatus.configured
                ? `${keyStatus.provider.toUpperCase()} (${keyStatus.maskedKey})`
                : "Deterministic Mode"}
            </span>
          </div>

          <form onSubmit={handleSaveAiKey} className="grid gap-3 sm:grid-cols-12">
            <select
              aria-label="AI Provider"
              value={keyProvider}
              onChange={(e) => setKeyProvider(e.target.value as "gemini" | "openai")}
              className="rounded-lg border px-3 py-2 sm:col-span-3"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI / Compatible</option>
            </select>

            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste API key (stored server-side only)..."
              aria-label="AI Provider API Key"
              className="rounded-lg border px-3 py-2 font-mono sm:col-span-5"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
            />

            <input
              type="text"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              placeholder={keyProvider === "gemini" ? "gemini-2.0-flash" : "gpt-4o-mini"}
              aria-label="Optional Model Override"
              className="rounded-lg border px-3 py-2 font-mono sm:col-span-2"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            />

            <button
              type="submit"
              disabled={savingKey || !apiKeyInput.trim()}
              className="rounded-lg px-3 py-2 font-semibold text-white disabled:opacity-50 sm:col-span-2"
              style={{ backgroundColor: "var(--chroma-accent)" }}
            >
              {savingKey ? "Validating..." : "Save Key"}
            </button>
          </form>

          {keyStatus.configured && keyStatus.source === "user-vault" && (
            <div className="flex items-center justify-between pt-1">
              <span style={{ color: "var(--chroma-ink-muted)" }}>
                Active key: {keyStatus.provider.toUpperCase()} ({keyStatus.maskedKey})
              </span>
              <button
                type="button"
                onClick={handleRemoveAiKey}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium"
                style={{ borderColor: "var(--chroma-border)", color: "var(--chroma-danger)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Key
              </button>
            </div>
          )}

          {keyFeedback && (
            <p className="rounded-lg border p-2.5 text-[11px]" style={{ borderColor: "var(--chroma-border)" }}>
              {keyFeedback}
            </p>
          )}
        </section>

        <div className="chroma-card space-y-4 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4" style={{ borderColor: "var(--chroma-border)" }}>
            <div>
              <p className="font-semibold">Server Reasoning Runtime</p>
              <p style={{ color: "var(--chroma-ink-muted)" }}>
                Current active configuration status reported by /api/health.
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
                <option value="auto">Auto (AI-Enhanced if key valid + Deterministic Fallback)</option>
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
