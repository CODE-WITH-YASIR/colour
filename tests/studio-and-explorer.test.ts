import { describe, expect, it } from "vitest";
import { DEMO_FIXTURES } from "@/lib/analyzer/fixtures";
import { buildDiscoveredElementTree } from "@/lib/analyzer/element-tree";
import { generateColourDna } from "@/lib/color/dna";
import { findSimilarColors, queryInfiniteColors } from "@/lib/color/explorer";
import { hsvToHex, toColorCoordinates } from "@/lib/color/spaces";
import { createInitialStudioState, studioReducer } from "@/lib/editor/studio-reducer";
import {
  exportCompleteJsonPalette,
  exportCssVariables,
  exportHexList,
  exportRgbList,
} from "@/lib/export/exporters";
import { runWebsiteAnalysisPipeline } from "@/lib/orchestrator";
import { buildRecolorOverrideCss, sanitizeHtmlForPreview } from "@/lib/recolor/recolor-engine";

describe("Infinite Colour Engine, Colour DNA, Studio Reducer & Expanded Exports", () => {
  it("computes RGBA, HSV, LCH, color family, and natural descriptors", () => {
    const coords = toColorCoordinates("rgba(30, 58, 138, 0.85)");
    expect(coords.hex).toBe("#1E3A8A");
    expect(coords.rgba).toEqual({ r: 30, g: 58, b: 138, a: 0.85 });
    expect(coords.hsv?.h).toBeGreaterThan(210);
    expect(coords.lch?.c).toBeGreaterThan(30);
    expect(coords.family).toBe("Blue");
    expect(coords.temperature).toBe("cool");
    expect(coords.closestName).toContain("Blue");
    expect(hsvToHex(220, 80, 75)).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("generates complete Colour DNA with 11 variation families and accessible text/surface pairings", () => {
    const dna = generateColourDna("#1D4ED8");
    expect(Object.keys(dna.variations)).toHaveLength(11);
    expect(dna.variations.extremelyLight).toHaveLength(3);
    expect(dna.variations.warmShifted).toHaveLength(3);
    expect(dna.variations.coolShifted).toHaveLength(3);
    expect(dna.harmonies.triadic).toHaveLength(3);
    expect(dna.harmonies.tetradic).toHaveLength(4);
    expect(dna.accessibleTextPairings.length).toBeGreaterThan(0);
    expect(dna.accessibleTextPairings[0].ratio).toBeGreaterThanOrEqual(4.5);
    expect(dna.suitableSurfaces.length).toBe(4);
  });

  it("supports paginated Infinite Colour Explorer search and filtering", () => {
    const allPage1 = queryInfiniteColors({ page: 1, pageSize: 24 });
    expect(allPage1.items).toHaveLength(24);
    expect(allPage1.totalVirtualColors).toBeGreaterThan(1000);

    const byHex = queryInfiniteColors({ query: "#2563EB", page: 1, pageSize: 24 });
    expect(byHex.directMatch?.hex).toBe("#2563EB");
    expect(byHex.items[0].hex).toBe("#2563EB");

    const byRgb = queryInfiniteColors({ query: "30, 58, 138", page: 1, pageSize: 12 });
    expect(byRgb.directMatch?.hex).toBe("#1E3A8A");

    const warmOnly = queryInfiniteColors({ temperature: "warm", brightness: "Light", pageSize: 12 });
    expect(warmOnly.items.every((c) => c.temperature === "warm" && c.oklch.l >= 0.72)).toBe(true);

    const similar = findSimilarColors("#1E3A8A", 10);
    expect(similar).toHaveLength(10);
  });

  it("instruments sanitized HTML with data-chroma-el and generates per-element overrides", () => {
    const fixture = DEMO_FIXTURES[0];
    const clean = sanitizeHtmlForPreview(fixture.rawHtml, fixture.url);
    expect(clean).toContain('data-chroma-el="el-header"');
    expect(clean).toContain('data-chroma-el="el-buttons"');

    const tree = buildDiscoveredElementTree(fixture.rawHtml, fixture.extraction);
    expect(tree.some((n) => n.category === "Header")).toBe(true);
    expect(tree.some((n) => n.category === "Buttons")).toBe(true);
  });

  it("maintains reversible video-editor transaction state, undo/redo, snapshots, and custom tokens", () => {
    let state = createInitialStudioState("dir-anchor-1", "light", "el-header");

    // 1. Edit header background
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-header",
      selector: "header",
      label: "Header",
      property: "background",
      value: "#0F172A",
    });

    // 2. Edit navigation text (must NOT overwrite header background)
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-navigation",
      selector: "header nav a",
      label: "Navigation Links",
      property: "text",
      value: "#F8FAFC",
    });
    expect(state.present.elementOverrides["el-header"].background).toBe("#0F172A");
    expect(state.present.elementOverrides["el-navigation"].text).toBe("#F8FAFC");

    // 3. Save snapshot
    state = studioReducer(state, { type: "SAVE_SNAPSHOT", name: "Dark Header v1" });
    expect(state.snapshots).toHaveLength(1);

    // 4. Make another edit, undo it, then redo it
    state = studioReducer(state, {
      type: "SET_ELEMENT_PROPERTY",
      elementId: "el-buttons",
      selector: "button",
      label: "Buttons",
      property: "background",
      value: "#EA580C",
    });
    expect(state.present.elementOverrides["el-buttons"].background).toBe("#EA580C");

    state = studioReducer(state, { type: "UNDO" });
    expect(state.present.elementOverrides["el-buttons"]).toBeUndefined();
    expect(state.present.elementOverrides["el-header"].background).toBe("#0F172A");

    state = studioReducer(state, { type: "REDO" });
    expect(state.present.elementOverrides["el-buttons"].background).toBe("#EA580C");

    // 5. Custom token lifecycle
    state = studioReducer(state, {
      type: "ADD_CUSTOM_TOKEN",
      token: { id: "ct-1", name: "color-promo-badge", group: "Custom", hex: "#0EA5E9" },
    });
    expect(state.present.customTokens).toHaveLength(1);
    state = studioReducer(state, {
      type: "UPDATE_CUSTOM_TOKEN",
      id: "ct-1",
      patch: { name: "color-promo-pill", hex: "#0284C7" },
    });
    expect(state.present.customTokens[0].name).toBe("color-promo-pill");

    // 6. Restore snapshot
    const snapId = state.snapshots[0].id;
    state = studioReducer(state, { type: "RESTORE_SNAPSHOT", snapshotId: snapId });
    expect(state.present.elementOverrides["el-buttons"]).toBeUndefined();
    expect(state.present.elementOverrides["el-header"].background).toBe("#0F172A");
  });

  it("generates 5 complexity-adaptive directions and exports exact overrides", async () => {
    const result = await runWebsiteAnalysisPipeline("saas-telemetry", { skipSave: true });
    expect(result.palettes).toHaveLength(5);
    expect(result.palettes[0].designReasoning?.whySuitsWebsite).toBeTruthy();
    expect(result.palettes[0].extendedTokens?.charts.length).toBeGreaterThanOrEqual(2);

    const p = result.palettes[0];
    const customTokens = [{ id: "ct-1", name: "color-brand-glow", group: "Custom", hex: "#38BDF8" }];
    const overrides = {
      "el-header": { elementId: "el-header", selector: "header", label: "Header", background: "#111827" },
    };

    const recolorCss = buildRecolorOverrideCss(p.tokens, {}, overrides, customTokens);
    expect(recolorCss).toContain("--color-brand-glow: #38BDF8");
    expect(recolorCss).toContain("background-color: #111827 !important");

    expect(exportCssVariables(p, false, "light", customTokens)).toContain(":root");
    expect(exportCssVariables(p, false, "dark", customTokens)).toContain('[data-theme="dark"]');
    expect(exportHexList(p, customTokens)).toContain("color-brand-glow: #38BDF8");
    expect(exportRgbList(p, customTokens)).toContain("primary: rgb(");
    const complete = JSON.parse(exportCompleteJsonPalette(p, customTokens, overrides));
    expect(complete.elementOverrides["el-header"].background).toBe("#111827");
  });
});
