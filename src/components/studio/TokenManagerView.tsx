"use client";

import React, { useState } from "react";
import { Copy, Lock, Plus, RotateCcw, Search, ShieldCheck, ShieldAlert, Trash2, Unlock } from "lucide-react";
import { validateTokensAccessibility } from "@/lib/color/accessibility";
import { formatOklchCss } from "@/lib/color/spaces";
import type { CustomTokenEntry, RecommendedPalette, SemanticRoleKey } from "@/types/chroma";

interface TokenManagerViewProps {
  palette: RecommendedPalette;
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  onEditSemanticToken: (role: SemanticRoleKey, hex: string, prevHex: string) => void;
  onResetSemanticToken: (role: SemanticRoleKey, prevHex: string) => void;
  onToggleLock: (role: SemanticRoleKey) => void;
  onAddCustomToken: (token: CustomTokenEntry) => void;
  onUpdateCustomToken: (id: string, patch: Partial<CustomTokenEntry>) => void;
  onDeleteCustomToken: (id: string) => void;
  onExportRedirect: () => void;
}

const ROLE_GROUPS: Array<{ key: SemanticRoleKey; label: string; group: string }> = [
  { key: "primary", label: "--color-brand-primary", group: "Brand" },
  { key: "secondary", label: "--color-brand-secondary", group: "Brand" },
  { key: "accent", label: "--color-accent", group: "Brand" },
  { key: "background", label: "--color-background", group: "Surfaces" },
  { key: "surface", label: "--color-surface", group: "Surfaces" },
  { key: "elevatedSurface", label: "--color-surface-elevated", group: "Surfaces" },
  { key: "border", label: "--color-border", group: "Surfaces" },
  { key: "headingText", label: "--color-text-heading", group: "Typography" },
  { key: "bodyText", label: "--color-text-primary", group: "Typography" },
  { key: "mutedText", label: "--color-text-secondary", group: "Typography" },
  { key: "cta", label: "--color-interactive", group: "Interactive" },
  { key: "ctaHover", label: "--color-interactive-hover", group: "Interactive" },
  { key: "ctaText", label: "--color-interactive-text", group: "Interactive" },
  { key: "focusRing", label: "--color-focus", group: "Interactive" },
  { key: "success", label: "--color-success", group: "Status" },
  { key: "warning", label: "--color-warning", group: "Status" },
  { key: "error", label: "--color-danger", group: "Status" },
  { key: "disabledBg", label: "--color-disabled-bg", group: "Status" },
  { key: "disabledText", label: "--color-disabled-text", group: "Status" },
];

export function TokenManagerView({
  palette,
  tokenOverrides,
  customTokens,
  onEditSemanticToken,
  onResetSemanticToken,
  onToggleLock,
  onAddCustomToken,
  onUpdateCustomToken,
  onDeleteCustomToken,
  onExportRedirect,
}: TokenManagerViewProps) {
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("All");
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState("Custom");
  const [newHex, setNewHex] = useState("#2563EB");

  const lightValidation = validateTokensAccessibility(
    palette.themePolarity === "light" ? palette.tokens : palette.counterpartTokens
  );
  const darkValidation = validateTokensAccessibility(
    palette.themePolarity === "dark" ? palette.tokens : palette.counterpartTokens
  );

  const filteredRoles = ROLE_GROUPS.filter((r) => {
    const matchesGroup = groupFilter === "All" || r.group === groupFilter;
    const matchesSearch =
      !search.trim() ||
      r.label.toLowerCase().includes(search.toLowerCase()) ||
      r.group.toLowerCase().includes(search.toLowerCase()) ||
      palette.tokens[r.key].hex.toLowerCase().includes(search.toLowerCase());
    return matchesGroup && matchesSearch;
  });

  const filteredCustom = customTokens.filter((ct) => {
    const matchesGroup = groupFilter === "All" || groupFilter === "Custom" || ct.group === groupFilter;
    const matchesSearch =
      !search.trim() ||
      ct.name.toLowerCase().includes(search.toLowerCase()) ||
      ct.hex.toLowerCase().includes(search.toLowerCase());
    return matchesGroup && matchesSearch;
  });

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!cleanName || !/^#[0-9a-fA-F]{6}$/.test(newHex)) return;
    onAddCustomToken({
      id: `ct-${Date.now()}`,
      name: cleanName.startsWith("color-") ? cleanName : `color-${cleanName}`,
      group: newGroup,
      hex: newHex.toUpperCase(),
    });
    setNewName("");
  };

  return (
    <div className="space-y-5">
      {/* Independent Light & Dark Theme Intelligence Comparison Strip */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="chroma-card flex items-center justify-between p-4 text-xs">
          <div>
            <p className="font-mono text-[10px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
              Light Theme Validation
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {lightValidation.aaPassCount}/{lightValidation.totalChecks} WCAG 2.2 AA Checks Pass
            </p>
          </div>
          {lightValidation.overallPass ? (
            <ShieldCheck className="h-5 w-5" style={{ color: "var(--chroma-success)" }} />
          ) : (
            <ShieldAlert className="h-5 w-5" style={{ color: "var(--chroma-danger)" }} />
          )}
        </div>

        <div className="chroma-card flex items-center justify-between p-4 text-xs">
          <div>
            <p className="font-mono text-[10px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
              Dark Theme Validation
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {darkValidation.aaPassCount}/{darkValidation.totalChecks} WCAG 2.2 AA Checks Pass
            </p>
          </div>
          {darkValidation.overallPass ? (
            <ShieldCheck className="h-5 w-5" style={{ color: "var(--chroma-success)" }} />
          ) : (
            <ShieldAlert className="h-5 w-5" style={{ color: "var(--chroma-danger)" }} />
          )}
        </div>
      </div>

      {/* Search, Group Filter & Add Custom Token */}
      <div className="chroma-card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--chroma-ink-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tokens or HEX..."
              className="h-8 rounded-lg border pl-8 pr-3"
              style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
            />
          </div>

          <select
            aria-label="Filter token group"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="h-8 rounded-lg border px-2.5"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          >
            {["All", "Brand", "Surfaces", "Typography", "Interactive", "Status", "Custom"].map((g) => (
              <option key={g} value={g}>
                Group: {g}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleCreateCustom} className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="custom-token-name"
            className="h-8 w-36 rounded-lg border px-2.5 font-mono"
            style={{ borderColor: "var(--chroma-border-strong)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
          <input
            type="color"
            value={newHex}
            onChange={(e) => setNewHex(e.target.value.toUpperCase())}
            className="h-8 w-9 cursor-pointer rounded border p-0.5"
            style={{ borderColor: "var(--chroma-border)" }}
          />
          <select
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            className="h-8 rounded-lg border px-2"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          >
            <option value="Custom">Custom</option>
            <option value="Brand">Brand</option>
            <option value="Component">Component</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-8 items-center gap-1 rounded-lg px-3 font-semibold text-white"
            style={{ backgroundColor: "var(--chroma-accent)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Token
          </button>
          <button
            type="button"
            onClick={onExportRedirect}
            className="h-8 rounded-lg border px-3 font-medium"
            style={{ borderColor: "var(--chroma-border-strong)" }}
          >
            Export Tokens
          </button>
        </form>
      </div>

      {/* Token Table */}
      <div className="chroma-card overflow-hidden">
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
                <th className="px-4 py-2.5">Token Name</th>
                <th className="px-4 py-2.5">Group</th>
                <th className="px-4 py-2.5">Color Value</th>
                <th className="px-4 py-2.5">OKLCH</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--chroma-border)" }}>
              {filteredRoles.map(({ key, label, group }) => {
                const token = palette.tokens[key];
                const isLocked = palette.lockedRoles.includes(key);
                const isEdited = Boolean(tokenOverrides[key]);
                return (
                  <tr key={key} style={{ borderColor: "var(--chroma-border)" }}>
                    <td className="px-4 py-2.5 font-mono font-medium">{label}</td>
                    <td className="px-4 py-2.5" style={{ color: "var(--chroma-ink-muted)" }}>{group}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={token.hex}
                          onChange={(e) => onEditSemanticToken(key, e.target.value.toUpperCase(), token.hex)}
                          className="h-6 w-8 cursor-pointer rounded border p-0.5"
                          style={{ borderColor: "var(--chroma-border)" }}
                        />
                        <span className="font-mono font-semibold">{token.hex}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                      {formatOklchCss(token.oklch)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleLock(key)}
                          title={isLocked ? "Unlock token" : "Lock token"}
                          className="rounded border p-1"
                          style={{
                            borderColor: isLocked ? "var(--chroma-accent)" : "var(--chroma-border)",
                            color: isLocked ? "var(--chroma-accent)" : "var(--chroma-ink-muted)",
                          }}
                        >
                          {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAddCustomToken({
                              id: `ct-${Date.now()}`,
                              name: `${label.replace(/^--/, "")}-copy`,
                              group,
                              hex: token.hex,
                            })
                          }
                          title="Duplicate into custom token"
                          className="rounded border p-1"
                          style={{ borderColor: "var(--chroma-border)" }}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        {isEdited && (
                          <button
                            type="button"
                            onClick={() => onResetSemanticToken(key, token.hex)}
                            title="Reset to default"
                            className="rounded border p-1"
                            style={{ borderColor: "var(--chroma-border)" }}
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredCustom.map((ct) => (
                <tr key={ct.id} style={{ borderColor: "var(--chroma-border)" }}>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      value={ct.name}
                      onChange={(e) => onUpdateCustomToken(ct.id, { name: e.target.value })}
                      className="rounded border px-2 py-0.5 font-mono text-xs font-medium"
                      style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
                    />
                  </td>
                  <td className="px-4 py-2.5" style={{ color: "var(--chroma-accent)" }}>{ct.group}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={ct.hex}
                        onChange={(e) => onUpdateCustomToken(ct.id, { hex: e.target.value.toUpperCase() })}
                        className="h-6 w-8 cursor-pointer rounded border p-0.5"
                        style={{ borderColor: "var(--chroma-border)" }}
                      />
                      <span className="font-mono font-semibold">{ct.hex}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px]" style={{ color: "var(--chroma-ink-muted)" }}>
                    Custom Token
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteCustomToken(ct.id)}
                      title="Delete custom token"
                      className="rounded border p-1"
                      style={{ borderColor: "var(--chroma-border)", color: "var(--chroma-danger)" }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
