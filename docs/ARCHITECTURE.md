# CHROMA INTELLIGENCE — Technical Architecture & Engineering Specification

> **Version:** 1.0.0  
> **Product:** CHROMA INTELLIGENCE — AI Website Color Intelligence & Design Engineering Platform  
> **Core Principle:** Separate deterministic color science, verifiable DOM/pixel evidence, and structured AI reasoning so every recommendation is explainable, accessible, and grounded in reality.

---

## 1. High-Level System Architecture

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        Next.js 16 App Router (UI)                          │
│  Landing • Analysis Workspace • Intelligence Report • Palette Lab •        │
│  Live Website Preview • Accessibility Audit • Export • Saved & History     │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Typed REST / Streaming SSE (/api/analyze)
┌───────────────────────────────▼────────────────────────────────────────────┐
│                    Orchestration & Security Gateway                        │
│  1. SSRFGuard (URL normalize, DNS/IP private range block, redirect check)  │
│  2. AnalysisPipeline (Stage A–E progress events + typed Zod schemas)       │
│  3. Persistence Layer (Local JSON/SQLite-compatible store + optional DB)   │
└───────┬───────────────────────┬────────────────────────┬───────────────────┘
        │                       │                        │
┌───────▼───────────┐   ┌───────▼───────────┐   ┌────────▼──────────────────┐
│  WebsiteAnalyzer  │   │  Hybrid AI Layer  │   │   Color Engineering Core  │
│ (Isolated Browser)│   │  (Optional LLM +  │   │  • Culori OKLCH/OKLAB/LAB │
│ • Playwright/Edge │   │   Deterministic   │   │  • Knowledge Base (17+    │
│ • DOM & Section   │   │   Evidence NLP/CV │   │    industries, 15 moods)  │
│ • Computed CSS    │   │   Fallback)       │   │  • PaletteGenerator (3–5) │
│ • CSS Variables   │   │ • BrandClassifier │   │  • PaletteRanker (weights)│
│ • Screenshot PNG  │   │ • AudienceAnalyzer│   │  • AccessibilityValidator │
│ • Color Clustering│   │ • ReportGenerator │   │  • WebsiteRecolorEngine   │
└───────────────────┘   └───────────────────┘   └───────────────────────────┘
```

---

## 2. Module Breakdown & Responsibilities

### 2.1 Security & Acquisition (`src/lib/security/`, `src/lib/analyzer/`)
- **`ssrf-guard.ts`**:
  - Enforces `http:` / `https:` schemes only.
  - Blocks `localhost`, `.local`, `.internal`, `0.0.0.0`, IPv4 loopback (`127.0.0.0/8`), RFC1918 private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata (`169.254.0.0/16`, `metadata.google.internal`), CGNAT (`100.64.0.0/10`), IPv6 loopback/ULA/link-local (`::1`, `fc00::/7`, `fe80::/10`).
  - Resolves DNS via `dns.lookup` before navigation and inspects all resolved IP addresses; validates every HTTP redirect hop against the same IP/hostname rules.
- **`website-analyzer.ts`**:
  - Launches isolated Playwright browser context (`ignoreHTTPSErrors: false`, strict timeout budget, disabled persistent cookies/storage, response size cap, blocked non-HTTP requests).
  - Handles incomplete access gracefully: detects Cloudflare/WAF/CAPTCHA/login walls and reports exact failure/partial status (`blocked`, `auth_required`, `timeout`, `partial_html`) without hallucinating missing DOM.
  - Extracts:
    - **Structure:** DOM metrics, semantic landmarks (`header`, `nav`, `main`, `section`, `footer`), hero detection, headings (`h1`–`h3`), buttons/CTAs, forms, cards, responsive viewport snapshot (desktop `1440×900`, mobile `390×844`).
    - **Visual Design:** Computed `backgroundColor`, `color`, `borderColor`, `boxShadow`, `backgroundImage` (gradients), font families/sizes/weights, spacing rhythm, and quantized dominant pixel colors from rendered screenshots.
    - **Technical Extraction:** `:root` CSS custom properties, stylesheets count, logo candidates (`img`/`svg` inside header/brand), image tones.
    - **Content Intelligence:** Title, meta description, OpenGraph tags, sanitized headings, CTA labels, body text excerpt (truncated & sanitized against prompt injection).

### 2.2 Deterministic Color Science Engine (`src/lib/color/`)
Powered by `culori` + custom perceptual algorithms:
- **`spaces.ts`**: Lossless parsing and conversion across `HEX`, `sRGB`, `RGB`, `HSL`, `CIELAB`, `CIELCH`, `OKLAB`, `OKLCH`, plus sRGB gamut checking and binary-search chroma reduction gamut mapping (preserving OKLCH hue & lightness).
- **`metrics.ts`**:
  - Relative luminance & WCAG 2.2 contrast ratio (`wcagContrast`).
  - CIEDE2000 perceptual color distance (`differenceCiede2000`).
  - OKLCH Euclidean/weighted perceptual distance ($\Delta E_{\text{OK}}$).
  - Warm/cool temperature index, chroma saturation balance, lightness hierarchy spread, neutral proportion index.
- **`harmony.ts`**:
  - Deterministic generators in OKLCH space for: `complementary`, `analogous`, `triadic`, `split-complementary`, `tetradic`, `monochromatic`, `neutral-editorial`, and `custom` harmonies.
  - Generates 11-step perceptual tonal scales (`50`–`950`) per key brand color with chroma tapering at extreme lightness (`50` and `950`) to prevent muddy/neon clipping.
- **`accessibility.ts`**:
  - Full WCAG 2.2 AA audit across all semantic token pairings:
    - Normal text (`bodyText` on `background` / `surface` / `elevatedSurface`, `mutedText` on surfaces, `ctaText` on `cta` / `ctaHover`): **>= 4.5:1**.
    - Large text (`headingText` on `background` / `surface`): **>= 3.0:1** (and reports AA normal **4.5:1** too).
    - Non-text UI & state boundaries (`border` vs `surface`, `focusRing` vs `background`/`surface`, `success`/`warning`/`error` indicators): **>= 3.0:1** (SC 1.4.11 & SC 2.4.13 guidance).
  - **Non-Silent Auto-Remediation:** Computes minimal-$\Delta E$ OKLCH lightness adjustments to fix failing pairs and returns `{ original, suggested, originalRatio, fixedRatio }` without silently overwriting user choices.
  - Simulates color vision deficiency (Protanopia, Deuteranopia, Tritanopia) via Brettel/Viénot linear-RGB matrices to warn against color-only status confusion.

### 2.3 Color Intelligence Knowledge Base (`src/lib/knowledge/`)
Structured, versioned JSON/TypeScript dataset (`v1.0.0`):
- **17+ Industry Profiles**: SaaS/Cloud, Technology/Developer Tools, Finance/Fintech, Healthcare/Biotech, Luxury/Editorial, Corporate/Enterprise, Education/EdTech, E-commerce/Retail, Fashion/Apparel, Hospitality/Wellness, Real Estate/Architecture, Entertainment/Media, Food/Beverage, Travel/Mobility, Creative Portfolio/Agency, Government/Civic, General/Multi-sector.
- **15 Brand Personalities**: Minimal, Elegant, Premium, Luxury, Modern, Futuristic, Trustworthy, Professional, Creative, Bold, Playful, Organic, Editorial, Technical, Friendly.
- Every record specifies: `id`, `category`, `preferredHueRanges` (OKLCH hue intervals), `chromaEnvelope`, `lightnessPreference` (light/dark/balanced), `recommendedHarmonies`, `neutralTemperature`, `avoidPatterns`, `contextualGuidance` (explicitly framed as cultural/design convention rather than universal psychological law), `provenance`, `confidence`, and `version`.

### 2.4 Brand Classification & Diagnosis (`src/lib/intelligence/`)
- **`brand-classifier.ts`**:
  - Multi-evidence scoring across extracted domain/title/headings/CTA text/structure/typography (explicitly **not** inferring industry from existing color alone!).
  - Supports **mixed / multi-industry classification** (top 1–3 industries with probabilities) and uncertain fallback with calibrated confidence scores (`0.0–1.0`), plus itemized `observedFacts` vs `inferredHypotheses`.
- **`visual-auditor.ts`**:
  - Audits the site's current extracted palette: hue scatter, excessive competing accents, surface elevation flatness, weak CTA distinction, and real WCAG contrast failures on extracted foreground/background pairs.
- **`llm-adapter.ts`**:
  - Optional server-side adapter for Vision-Capable LLMs (Gemini / OpenAI) when API keys are configured in `.env.local` or passed via encrypted/server-verified settings.
  - Uses strict JSON schema validation (Zod) and prompt-injection defense (wrapping extracted site text as untrusted data).
  - Automatically falls back to deterministic evidence synthesis when no API key is configured, clearly setting `reasoningMode: "deterministic-hybrid"` vs `"multimodal-llm"`.

### 2.5 Palette Generation, Scoring & Continuous Feedback (`src/lib/recommendation/`)
- **`palette-generator.ts`**:
  - Produces **4 distinct, named design directions** per site (e.g., *Precision Anchor*, *Editorial Warmth*, *High-Contrast Dark Obsidian*, *Modern Harmonic Accent*), ensuring minimum inter-palette perceptual distance ($\Delta E_{00}$ threshold) so directions never collapse into slight variations of the same color.
  - Populates all **17+ required semantic tokens** (`primary`, `secondary`, `accent`, `background`, `surface`, `elevatedSurface`, `headingText`, `bodyText`, `mutedText`, `border`, `cta`, `ctaHover`, `ctaText`, `focusRing`, `success`, `warning`, `error`, `disabledBg`, `disabledText`), tonal scales, and light + dark theme variants.
  - Supports **color locking** and **regenerating unlocked tokens** while preserving harmony and accessibility.
- **`palette-ranker.ts`**:
  - Evaluates 10 configurable dimensions (`brandRelevance`, `industrySuitability`, `audienceAlignment`, `colorHarmony`, `perceptualBalance`, `visualHierarchy`, `textReadability`, `accessibility`, `originality`, `designConsistency`).
  - **Hard Accessibility Gate:** Any palette with critical WCAG AA text failures receives a capped rank penalty and cannot outrank an accessible palette regardless of heuristic aesthetic score.
  - Discloses explicitly that brand/aesthetic sub-scores are *heuristic design assessments*, not empirical user-test claims.
- **`feedback-store.ts`**:
  - Records explicit (`like`, `reject`, `select`, `save`) and implicit (`lock`, `manual_edit`) user preference signals to re-rank or bias subsequent generations without mutating base knowledge versions.

### 2.6 Isolated Live Website Transformation Engine (`src/lib/recolor/`)
- Captures a **sanitized HTML + inline-resolved CSS snapshot** of the analyzed website (strips `<script>` tags, event handlers, tracking pixels, and CSP frame blockers; rewrites relative asset URLs to absolute HTTPS URLs or proxied static assets safely).
- Maps extracted original colors (backgrounds, surfaces, text, borders, buttons/CTAs, accents) to CHROMA semantic token slots (`--chroma-bg`, `--chroma-surface`, `--chroma-text`, `--chroma-primary`, `--chroma-cta`, etc.).
- Injects a non-destructive CSS override stylesheet inside a sandboxed `<iframe sandbox="allow-same-origin">` (no scripts allowed!), allowing instant client-side palette switching, desktop/tablet/mobile viewport toggles, and a draggable **Before / After Split Comparison**.
- Calculates a **Transformation Fidelity Score** (`exact`, `high`, `approximate`) based on CSS custom property coverage vs. hardcoded/image-baked styles, displaying an explicit approximation notice when complex/image-heavy sites cannot be 100% tokenized.

### 2.7 Export Engine (`src/lib/export/`)
- CSS Custom Properties (`:root` + `[data-theme="dark"]` with `--color-*` semantic names).
- Tailwind CSS v3/v4 `@theme` & `tailwind.config.ts` snippet.
- W3C Design Tokens JSON (`$value`, `$type`, HEX + OKLCH + HSL + RGB).
- SCSS variables & maps.
- Printable / downloadable **Design Intelligence PDF Report** (clean print stylesheet / client PDF export).

---

## 3. Data & Persistence Model

Without requiring external cloud setup to boot locally, we persist analysis history, saved palettes, and preference feedback in a clean server-side JSON-backed repository (`data/chroma-store.json` with atomic writes, easily swappable for PostgreSQL/Supabase via a typed `StorageAdapter` interface).

---

## 4. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **SSRF / Internal Network Probing** | Strict DNS resolution check + private/metadata IP blocklist + redirect validation + isolated browser context. |
| **Bot-protected / Auth-gated Websites** | Detect HTTP 403/429/CAPTCHA/login walls cleanly; surface exact status + let user test with built-in live fixtures or retry. |
| **Untrusted Website Script Execution** | Strip all `<script>` tags and `on*` handlers in snapshot HTML; render preview inside `<iframe sandbox="allow-same-origin">` without `allow-scripts`. |
| **No External LLM API Key in Local Env** | Deterministic multi-evidence NLP/CV + OKLCH color science pipeline runs 100% locally; optional LLM adapter upgrades narrative depth when key is supplied. |
| **Playwright Binary Availability** | Support Playwright bundled Chromium OR system Edge/Chrome executable auto-detection cleanly. |
