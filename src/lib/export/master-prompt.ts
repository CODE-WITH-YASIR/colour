import { formatHslCss, formatOklchCss, formatRgbCss, toColorCoordinates } from "@/lib/color/spaces";
import type {
  CustomTokenEntry,
  ElementOverride,
  ElementStyleProps,
  RecommendedPalette,
  SemanticRoleKey,
  SemanticTokenSet,
  WebsiteAnalysisResult,
} from "@/types/chroma";

function formatElementProps(props: ElementStyleProps): string[] {
  return [
    props.background && `bg=${props.background}`,
    props.text && `text=${props.text}`,
    props.border && `border=${props.border}`,
    props.hover && `hover=${props.hover}`,
    props.active && `active=${props.active}`,
    props.focus && `focus=${props.focus}`,
    props.gradient && `gradient="${props.gradient}"`,
    typeof props.opacity === "number" && `opacity=${props.opacity}`,
    props.fontFamily && `fontFamily="${props.fontFamily}"`,
    props.fontSize && `fontSize=${props.fontSize}`,
    props.fontWeight && `fontWeight=${props.fontWeight}`,
    props.lineHeight && `lineHeight=${props.lineHeight}`,
    props.letterSpacing && `letterSpacing=${props.letterSpacing}`,
    props.textAlign && `textAlign=${props.textAlign}`,
    props.textDecoration && `textDecoration=${props.textDecoration}`,
    props.textContent && `textContent=${JSON.stringify(props.textContent)}`,
    props.width && `width=${props.width}`,
    props.height && `height=${props.height}`,
    props.padding && `padding="${props.padding}"`,
    props.margin && `margin="${props.margin}"`,
    props.gap && `gap=${props.gap}`,
    props.display && `display=${props.display}`,
    props.justifyContent && `justifyContent=${props.justifyContent}`,
    props.alignItems && `alignItems=${props.alignItems}`,
    props.position && `position=${props.position}`,
    props.borderRadius && `borderRadius=${props.borderRadius}`,
    props.boxShadow && `boxShadow="${props.boxShadow}"`,
    props.filter && `filter="${props.filter}"`,
    props.imageSrc && `imageSrc=${JSON.stringify(props.imageSrc)}`,
    props.objectFit && `objectFit=${props.objectFit}`,
    props.transitionDuration && `transitionDuration=${props.transitionDuration}`,
    props.transitionTiming && `transitionTiming=${props.transitionTiming}`,
    props.animationDuration && `animationDuration=${props.animationDuration}`,
    props.animationDelay && `animationDelay=${props.animationDelay}`,
  ].filter((item): item is string => Boolean(item));
}

export interface MasterPromptBuildParams {
  analysis: WebsiteAnalysisResult;
  palette: RecommendedPalette;
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  elementOverrides: Record<string, ElementOverride>;
  versionLabel?: string;
  baselineTokens?: SemanticTokenSet;
  lockedRoles?: SemanticRoleKey[];
}

function resolveEffectiveTokens(
  tokens: SemanticTokenSet,
  overrides: Partial<Record<SemanticRoleKey, string>>
): SemanticTokenSet {
  const resolved = { ...tokens };
  for (const [roleKey, hex] of Object.entries(overrides) as Array<
    [SemanticRoleKey, string | undefined]
  >) {
    if (!hex) continue;
    try {
      resolved[roleKey] = toColorCoordinates(hex);
    } catch {
      // Keep existing coordinate if override string is mid-edit or malformed
    }
  }
  return resolved;
}

/**
 * Generates an exhaustive, repository-aware AI implementation prompt reflecting the exact
 * final live Studio canvas state (merged tokenOverrides, locked roles, custom tokens, and element overrides).
 */
export function buildMasterImplementationPrompt(params: MasterPromptBuildParams): string {
  const {
    analysis,
    palette,
    tokenOverrides,
    customTokens,
    elementOverrides,
    versionLabel,
    baselineTokens,
    lockedRoles,
  } = params;

  const { brand, extraction, audit, repositoryContext, manifest } = analysis;
  const effectiveTokens = resolveEffectiveTokens(palette.tokens, tokenOverrides);
  const lockedList = lockedRoles ?? palette.lockedRoles ?? [];

  const diffRows: string[] = [];
  for (const role of Object.keys(effectiveTokens) as SemanticRoleKey[]) {
    const finalHex = effectiveTokens[role].hex;
    const baseHex = baselineTokens?.[role]?.hex;
    const overrideHex = tokenOverrides[role];
    if (overrideHex || (baseHex && baseHex.toUpperCase() !== finalHex.toUpperCase())) {
      diffRows.push(
        `- \`--color-${role}\`: ${baseHex ? `\`${baseHex}\` -> ` : ""}\`${finalHex}\` (User customized${lockedList.includes(role) ? ", LOCKED" : ""})`
      );
    }
  }

  const tokenRows = (Object.keys(effectiveTokens) as SemanticRoleKey[])
    .map((role) => {
      const c = effectiveTokens[role];
      const lockedTag = lockedList.includes(role) ? "LOCKED" : "Auto";
      const isModified =
        Boolean(tokenOverrides[role]) ||
        Boolean(baselineTokens?.[role] && baselineTokens[role].hex.toUpperCase() !== c.hex.toUpperCase());
      const editedTag = isModified ? "Manual Edit" : "Generated";
      return `| \`--color-${role}\` | \`${c.hex}\` | \`${formatRgbCss(c.rgb)}\` | \`${formatHslCss(c.hsl)}\` | \`${formatOklchCss(c.oklch)}\` | ${editedTag} / ${lockedTag} |`;
    })
    .join("\n");

  const customTokenSection =
    customTokens.length > 0
      ? customTokens.map((ct) => `- \`--${ct.name.replace(/^--/, "")}\`: \`${ct.hex}\` (${ct.group})`).join("\n")
      : "- None added.";

  const elementSection =
    Object.values(elementOverrides).length > 0
      ? Object.values(elementOverrides)
          .map((el) => {
            const parts = [
              ...formatElementProps(el),
              el.hidden ? "hidden=true (display: none)" : undefined,
              el.locked ? "locked=true (preserve verbatim)" : undefined,
              el.tablet && formatElementProps(el.tablet).length > 0
                ? `tablet(@media <=1024px): { ${formatElementProps(el.tablet).join(", ")} }`
                : undefined,
              el.mobile && formatElementProps(el.mobile).length > 0
                ? `mobile(@media <=640px): { ${formatElementProps(el.mobile).join(", ")} }`
                : undefined,
            ].filter(Boolean);
            return `- **${el.label}** (\`${el.selector}\`): ${parts.length > 0 ? parts.join(", ") : "default mapped tokens"}`;
          })
          .join("\n")
      : "- Apply semantic role mapping uniformly across Header, Navigation, Hero, Cards, Forms, Primary/Secondary Buttons, and Footer.";

  const cssVarCount = Object.keys(extraction.visual.cssVariables ?? {}).length;
  const stackSummary = repositoryContext
    ? `${repositoryContext.framework} (${repositoryContext.language}) • Styling: ${repositoryContext.stylingApproach}`
    : `Web application (${extraction.visual.stylesheetsCount} stylesheets, ${cssVarCount} existing CSS custom properties)`;

  const filesHint = repositoryContext
    ? [...repositoryContext.designSystemFiles, ...repositoryContext.pagesAndRoutes].slice(0, 12)
    : ["Global CSS stylesheet / theme file", "Tailwind configuration (if present)", "Primary button & navigation components"];

  const darkTokens =
    palette.themePolarity === "dark" ? effectiveTokens : palette.counterpartTokens;
  const lightTokens =
    palette.themePolarity === "light" ? effectiveTokens : palette.counterpartTokens;

  return `# MASTER AI REDESIGN IMPLEMENTATION PROMPT
Generated by CHROMA INTELLIGENCE • Version: ${versionLabel ?? "Live Studio Draft"} • Date: ${new Date().toISOString()}

---

## 1. Role & Engineering Instructions
You are acting as a Principal Frontend & Design Systems Engineer modifying the target codebase.
**CRITICAL SAFEGUARDS:**
1. Inspect the actual target repository files FIRST before editing anything.
2. **Do NOT rebuild the project from scratch.**
3. **Do NOT delete existing business logic, routes, hooks, tests, or unrelated features.**
4. **Do NOT invent unavailable file paths** — verify exact paths present in the repository before modifying them.
5. **Preserve unedited layout geometry, spacing, and typography scale**; apply only the explicit element overrides listed in Section 10.
6. Use the **exact HEX and OKLCH color codes** listed below — do not approximate or substitute random shades.
7. Run lint, TypeScript check, build, and existing tests after making edits, and report every changed and unverified item honestly.

---

## 2. Original Project Context
- **Target Identifier:** ${analysis.url} (${extraction.hostname})
- **Input Kind:** ${analysis.inputKind ?? "website"}
- **Industry & Category:** ${brand.primaryIndustry.label} (${Math.round(brand.primaryIndustry.confidence * 100)}% confidence)
- **Business Model:** ${brand.businessModel}
- **Target Audience:** ${brand.targetAudience}
- **Brand Personality:** ${brand.personalities.map((p) => p.trait).join(", ")}

---

## 3. Project Technology Stack
- **Detected Architecture:** ${stackSummary}
- **Detected Fonts:** ${extraction.visual.fonts.map((f) => `${f.family} (${f.usage})`).join(", ") || "System sans-serif / serif stack (preserve existing fonts)"}

---

## 4. Repository & Visual Analysis Summary
- **Analyzed Sources:** ${manifest ? manifest.sourcesAnalyzed.map((s) => `${s.name} (${s.details})`).join("; ") : extraction.hostname}
- **Observed Baseline:** ${extraction.visual.dominantTheme} baseline (${extraction.visual.backgroundHex}), ${extraction.structure.sectionsCount} sections, ${extraction.structure.cardCount} card blocks, ${extraction.structure.buttonCount} interactive controls.

---

## 5. Current Design Problems Diagnosed
${audit.weaknesses.length > 0 ? audit.weaknesses.map((w) => `- ${w}`).join("\n") : "- Refine visual hierarchy, interactive state feedback, and semantic surface separation."}
${audit.existingContrastIssues.length > 0 ? `\n### Existing Contrast Deficits\n${audit.existingContrastIssues.slice(0, 6).map((c) => `- **${c.context}**: \`${c.foregroundHex}\` on \`${c.backgroundHex}\` measured **${c.ratio}:1** (requires ${c.required}:1)`).join("\n")}` : ""}

---

## 6. New Design Vision
- **Selected Direction:** **${palette.name}** (${palette.direction} • Harmony: ${palette.harmony} • Primary Polarity: ${palette.themePolarity})
- **Design Rationale:** ${palette.rationale}
- **Suitability:** ${palette.suitabilityExplanation}
${palette.designReasoning ? `- **Accent Rationale:** ${palette.designReasoning.accentSelectionReason}\n- **Surface Harmony:** ${palette.designReasoning.backgroundSurfaceHarmony}` : ""}

### Changes Made After Selecting Original Recommendation & Locked Roles
${diffRows.length > 0 ? diffRows.join("\n") : "- No manual overrides recorded beyond the active direction's calibrated tokens."}
${lockedList.length > 0 ? `- **Locked Semantic Roles (Preserve Exact Values):** ${lockedList.map((r) => `--color-${r} (${effectiveTokens[r].hex})`).join(", ")}` : "- **Locked Roles:** None."}

---

## 7 & 8 & 9. Complete Semantic Color Token Table (Exact Final Edited Values)
| Semantic Token | Final HEX | RGB | HSL | OKLCH | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
${tokenRows}

### Custom Studio Tokens
${customTokenSection}

### Chart & Extended Tokens
- **Chart Palette:** ${(palette.extendedTokens?.charts ?? []).join(", ") || "Derive cleanly from primary/secondary/accent"}
- **Secondary Background:** \`${palette.extendedTokens?.secondaryBackground ?? effectiveTokens.surface.hex}\`
- **Input Background:** \`${palette.extendedTokens?.inputBackground ?? effectiveTokens.elevatedSurface.hex}\`
- **Info Semantic:** \`${palette.extendedTokens?.infoColor ?? effectiveTokens.primary.hex}\`

---

## 10. Component-by-Component Color Mapping (Including Manual Canvas Edits)
- **Navigation & Header Bar:** Background \`${effectiveTokens.surface.hex}\`, Nav link text \`${effectiveTokens.headingText.hex}\`, Active indicator \`${effectiveTokens.primary.hex}\`, Bottom border \`${effectiveTokens.border.hex}\`
- **Hero & Primary Feature Band:** Canvas background \`${effectiveTokens.background.hex}\`, Display heading \`${effectiveTokens.headingText.hex}\`, Subcopy \`${effectiveTokens.bodyText.hex}\`, Highlight badge \`${effectiveTokens.accent.hex}\`
- **Cards, Panels & Form Inputs:** Card fill \`${effectiveTokens.surface.hex}\`, Input/Popover fill \`${effectiveTokens.elevatedSurface.hex}\`, Card/Input border \`${effectiveTokens.border.hex}\`, Helper/placeholder text \`${effectiveTokens.mutedText.hex}\`
- **Links & Secondary Controls:** Link text \`${effectiveTokens.primary.hex}\`, Secondary outline border \`${effectiveTokens.border.hex}\`
${elementSection}

---

## 11. Background & Surface Specifications
- **Primary Canvas:** \`${effectiveTokens.background.hex}\`
- **Card / Panel Surface:** \`${effectiveTokens.surface.hex}\`
- **Elevated Surface (Modals / Popovers / Inputs):** \`${effectiveTokens.elevatedSurface.hex}\`
- **Hairline Borders:** \`${effectiveTokens.border.hex}\`

---

## 12. Typography & Contrast Requirements
- **Headings (H1–H6):** \`${effectiveTokens.headingText.hex}\` (preserve existing font families and type scale)
- **Body Text:** \`${effectiveTokens.bodyText.hex}\` (WCAG 2.2 AA normal text >= 4.5:1)
- **Muted / Metadata Text:** \`${effectiveTokens.mutedText.hex}\` (>= 4.5:1 against background & card surfaces)

---

## 13. Button & Interactive States
- **Primary CTA Background:** \`${effectiveTokens.cta.hex}\`
- **Primary CTA Hover:** \`${effectiveTokens.ctaHover.hex}\`
- **Primary CTA Text:** \`${effectiveTokens.ctaText.hex}\`
- **Active State:** \`${palette.extendedTokens?.activeStateBg ?? effectiveTokens.ctaHover.hex}\`
- **Focus Ring (SC 2.4.13):** \`2px solid ${effectiveTokens.focusRing.hex}\` with \`2px\` offset
- **Disabled State:** background \`${effectiveTokens.disabledBg.hex}\`, text \`${effectiveTokens.disabledText.hex}\`

---

## 14. Gradients & Effects
${palette.extendedTokens?.gradients.length ? palette.extendedTokens.gradients.map((g) => `- ${g}`).join("\n") : "- Keep gradients restrained; prefer crisp flat neutral surfaces and 1px hairline borders."}

---

## 15. Responsive Design Instructions
- Maintain identical contrast across desktop (\`1440px\`), tablet (\`768px\`), and mobile (\`390px\`).
- Ensure sticky headers and mobile drawer backdrops use \`${effectiveTokens.surface.hex}\` with visible \`${effectiveTokens.border.hex}\` hairline separation.

---

## 16. Light & Dark Theme Instructions
- **Light Mode Tokens:** Background \`${lightTokens.background.hex}\`, Surface \`${lightTokens.surface.hex}\`, Heading \`${lightTokens.headingText.hex}\`, Body \`${lightTokens.bodyText.hex}\`, Primary \`${lightTokens.primary.hex}\`, Accent \`${lightTokens.accent.hex}\`
- **Dark Mode Tokens:** Background \`${darkTokens.background.hex}\`, Surface \`${darkTokens.surface.hex}\`, Heading \`${darkTokens.headingText.hex}\`, Body \`${darkTokens.bodyText.hex}\`, Primary \`${darkTokens.primary.hex}\`, Accent \`${darkTokens.accent.hex}\`
- Implement theme tokens under \`:root\` and \`[data-theme="dark"]\` (or existing dark class strategy).

---

## 17. Accessibility Requirements (WCAG 2.2 AA)
- Minimum normal text contrast ratio: **4.5:1**.
- Minimum large text & UI control boundary contrast: **3.0:1**.
- Always pair semantic status colors (\`success: ${effectiveTokens.success.hex}\`, \`warning: ${effectiveTokens.warning.hex}\`, \`error: ${effectiveTokens.error.hex}\`) with explicit text or icons.
- Preserve visible focus indicators on every keyboard-navigable control.

---

## 18. Existing Functionality Preservation
Keep all routing, API handlers, state stores, form validation, authentication, and non-color layout CSS completely intact.

---

## 19. Files & Components Likely Requiring Modification
${filesHint.map((f) => `- \`${f}\` *(verify exact path in repo before editing)*`).join("\n")}

---

## 20. Step-by-Step Implementation Strategy
1. Inspect global stylesheet / Tailwind config and map existing hardcoded color literals to CSS variables above.
2. Update theme token definitions in global CSS + framework config with exact light/dark values.
3. Apply semantic surface, typography, border, and button role mappings across shared components.
4. Apply any component-specific manual canvas overrides listed in Section 10.
5. Verify light and dark modes visually across desktop and mobile viewports.

---

## 21. Validation & Testing Instructions
- Run project typecheck, linter, unit tests, and production build.
- Verify no inline hardcoded legacy colors remain on updated interactive states.
- Spot-check WCAG 2.2 AA contrast on buttons, inputs, cards, and navigation links.

---

## 22. Final Acceptance Criteria
- 100% of tokens match the exact HEX/OKLCH values in Section 7.
- All user-modified and locked roles match verbatim.
- Zero regression in application behavior, responsiveness, or accessibility.
`;
}
