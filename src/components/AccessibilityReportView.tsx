"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Eye, Wand2 } from "lucide-react";
import { simulateCvdHex } from "@/lib/color/accessibility";
import type { RecommendedPalette, SemanticRoleKey } from "@/types/chroma";

interface Props {
  palette: RecommendedPalette;
  useCounterpartTheme: boolean;
  onApplyRoleFix: (role: SemanticRoleKey, fixedHex: string) => void;
}

export function AccessibilityReportView({
  palette,
  useCounterpartTheme,
  onApplyRoleFix,
}: Props) {
  const report = useCounterpartTheme ? palette.counterpartAccessibility : palette.accessibility;
  const tokens = useCounterpartTheme ? palette.counterpartTokens : palette.tokens;

  return (
    <div className="space-y-6">
      {/* Top Accessibility Summary */}
      <div className="chroma-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            WCAG 2.2 AA Validation Engine • {palette.name}
          </span>
          <h2 className="mt-1 text-lg font-semibold">
            {report.overallPass
              ? "All Critical Contrast & Focus Checks Passing"
              : `${report.criticalFailures} Accessibility Failure${report.criticalFailures === 1 ? "" : "s"} Detected`}
          </h2>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            {report.summary}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="chroma-card-subtle px-4 py-2.5 text-center">
            <p className="font-mono text-[10px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
              AA Pass Rate
            </p>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {report.aaPassCount}/{report.totalChecks}
            </p>
          </div>
          <div className="chroma-card-subtle px-4 py-2.5 text-center">
            <p className="font-mono text-[10px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
              Focus Ring (3:1)
            </p>
            <p
              className="font-mono text-sm font-semibold"
              style={{ color: report.focusRingValid ? "var(--chroma-success)" : "var(--chroma-danger)" }}
            >
              {report.focusRingValid ? "PASS" : "FAIL"}
            </p>
          </div>
        </div>
      </div>

      {/* Contrast Audit Matrix */}
      <div className="chroma-card overflow-hidden">
        <div className="border-b px-6 py-4" style={{ borderColor: "var(--chroma-border)" }}>
          <h3 className="text-sm font-semibold">Semantic Pairing Contrast Matrix</h3>
          <p className="mt-0.5 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            Failing pairs display non-destructive OKLCH lightness suggestions; apply fixes explicitly when desired.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono text-[10px] uppercase tracking-wider"
                style={{
                  borderColor: "var(--chroma-border)",
                  color: "var(--chroma-ink-muted)",
                  backgroundColor: "var(--chroma-surface-subtle)",
                }}
              >
                <th className="px-4 py-3">Pair</th>
                <th className="px-4 py-3">Foreground / Background</th>
                <th className="px-4 py-3">Standard</th>
                <th className="px-4 py-3">Measured</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Remediation</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--chroma-border)" }}>
              {report.checks.map((c) => (
                <tr key={c.id} style={{ borderColor: "var(--chroma-border)" }}>
                  <td className="px-4 py-3 font-medium">{c.label}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className="inline-block h-4 w-4 rounded border"
                        style={{ backgroundColor: c.foregroundHex, borderColor: "var(--chroma-border-strong)" }}
                      />
                      <span>{c.foregroundHex}</span>
                      <span style={{ color: "var(--chroma-ink-muted)" }}>on</span>
                      <span
                        className="inline-block h-4 w-4 rounded border"
                        style={{ backgroundColor: c.backgroundHex, borderColor: "var(--chroma-border-strong)" }}
                      />
                      <span>{c.backgroundHex}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    {c.standard}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums">
                    {c.ratio.toFixed(2)}:1
                  </td>
                  <td className="px-4 py-3">
                    {c.passed ? (
                      <span className="inline-flex items-center gap-1 font-mono font-medium" style={{ color: "var(--chroma-success)" }}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {c.aaaPassed ? "AAA" : "AA"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono font-medium" style={{ color: "var(--chroma-danger)" }}>
                        <AlertCircle className="h-3.5 w-3.5" />
                        FAIL
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {!c.passed && c.suggestedFixHex && c.foregroundRole !== "primaryOnBg" ? (
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 rounded border"
                          style={{ backgroundColor: c.suggestedFixHex, borderColor: "var(--chroma-border-strong)" }}
                        />
                        <span className="font-mono text-[11px]">
                          {c.suggestedFixHex} ({c.suggestedRatio?.toFixed(2)}:1)
                        </span>
                        {!useCounterpartTheme && (
                          <button
                            type="button"
                            onClick={() =>
                              onApplyRoleFix(c.foregroundRole as SemanticRoleKey, c.suggestedFixHex!)
                            }
                            className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium"
                            style={{ borderColor: "var(--chroma-border-strong)" }}
                          >
                            <Wand2 className="h-3 w-3" />
                            Apply
                          </button>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: "var(--chroma-ink-muted)" }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Color Vision Deficiency Simulation & Advisories */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="chroma-card p-6">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4" style={{ color: "var(--chroma-accent)" }} />
            <h3 className="text-sm font-semibold">Color Vision Deficiency Simulation</h3>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-muted)" }}>
            Simulated status tokens (Success, Warning, Error) under major color deficiencies.
          </p>

          <div className="mt-4 space-y-3">
            {(["Protanopia", "Deuteranopia", "Tritanopia"] as const).map((def) => (
              <div key={def} className="chroma-card-subtle flex items-center justify-between p-3 text-xs">
                <span className="font-medium">{def}</span>
                <div className="flex items-center gap-2">
                  {(["success", "warning", "error"] as const).map((role) => {
                    const simHex = simulateCvdHex(tokens[role].hex, def);
                    return (
                      <span
                        key={role}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] text-white"
                        style={{ backgroundColor: simHex }}
                      >
                        {role}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="chroma-card p-6">
          <h3 className="text-sm font-semibold">Non-Color & Focus Guidance</h3>
          <ul className="mt-3 space-y-2 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            {report.colorOnlyWarnings.map((w, idx) => (
              <li key={idx} className="chroma-card-subtle p-3">
                {w}
              </li>
            ))}
            {report.cvdWarnings.map((w, idx) => (
              <li key={idx} className="chroma-card-subtle p-3" style={{ color: "var(--chroma-warning)" }}>
                {w.message}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
