# CHROMA INTELLIGENCE — Competitive Research & Feature Matrix

> **Purpose:** Systematic evaluation of existing color palette generators, website color extractors, and live preview tools prior to architectural implementation.  
> **Principle:** Never claim a capability is unique if an existing competitor already provides it. Differentiate through *contextual website intelligence*, *explainable perceptual color engineering*, *verified accessibility*, and *non-destructive live website transformation*.

---

## 1. Competitor Profiles

### 1.1 Huemint (`huemint.com`)
1. **Primary capabilities:** Machine-learning color palette generator (transformer/diffusion-style role-aware generation) that assigns colors directly to foreground, background, and accent slots across UI/brand templates.
2. **URL analysis capabilities:** None. Does not fetch, render, or parse live website URLs.
3. **Palette generation approach:** Learns color co-occurrence and contrast relationships over template graphs using a user-configurable **Target Contrast Matrix** (0–100 pairwise contrast weights) and color locking.
4. **Website preview capabilities:** Applies palettes to built-in abstract templates (Bootstrap wireframes, geometric illustrations, magazine/brand mockups) — not the user's actual website.
5. **Accessibility functionality:** Indirect/numerical via the Target Contrast Matrix; does not output formal WCAG 2.2 AA/AAA pass/fail audits per semantic role or suggest remediations for failing pairs.
6. **Limitations:** Zero awareness of a real site's industry, copy, existing brand assets, DOM hierarchy, or live layout. Aesthetic optimization can produce inaccessible low-contrast pairs unless manually constrained.
7. **Competitive advantage:** Fast ML-driven role assignment and explicit pairwise contrast matrix control.

### 1.2 Khroma (`khroma.co`)
1. **Primary capabilities:** Personalized AI color generator trained on a user's manual selection of 50 favorite colors to generate pairings, gradients, typography blocks, and image-overlay previews.
2. **URL analysis capabilities:** None.
3. **Palette generation approach:** Trains an in-browser neural preference model from 50 user-selected swatches to rank/sample pairings aligned with personal taste.
4. **Website preview capabilities:** Displays typography, poster, gradient, and custom-image mockups rather than a full multi-section website or live external URL.
5. **Accessibility functionality:** Strong swatch-level WCAG AA/AAA contrast ratings on generated text/background pairs, plus color-vision deficiency (CVD) filtering.
6. **Limitations:** High cold-start friction (requires selecting 50 colors before first generation); reflects personal taste rather than a target business's audience, industry, or existing site structure; browser-local storage only.
7. **Competitive advantage:** Deeply personalized taste learning paired with immediate WCAG contrast badges.

### 1.3 Coolors (`coolors.co`)
1. **Primary capabilities:** Rapid multi-swatch palette generator ("spacebar workflow"), image color picker, palette visualizer, contrast checker, gradient maker, and multi-format exporter.
2. **URL analysis capabilities:** Limited/none for deep site understanding (focuses on image extraction and manual/trend exploration rather than DOM/CSS/copy analysis of a URL).
3. **Palette generation approach:** Fast procedural/harmony randomization with lockable swatches and curated community trend browsing.
4. **Website preview capabilities:** Offers a "Palette Visualizer" applying colors to generic UI component mockups (dashboards, landing cards, illustrations) rather than transforming a real user-supplied website.
5. **Accessibility functionality:** Dedicated Contrast Checker tool and color-blindness simulator, though separate from the main generation loop unless explicitly invoked.
6. **Limitations:** Context-blind generation—no semantic understanding of the website's industry, audience, or existing visual weaknesses; generic preview templates.
7. **Competitive advantage:** Unmatched speed of ideation and industry-leading developer/designer export ecosystem (CSS, SCSS, Tailwind, JSON, SVG, PDF, ASE).

### 1.4 Adobe Color (`color.adobe.com`)
1. **Primary capabilities:** Classic color-wheel harmony tool (analogous, monochromatic, triad, complementary, split complementary, compound, shades), image theme extractor, accessibility tools, and Creative Cloud Library sync.
2. **URL analysis capabilities:** None (extracts from uploaded images, not live rendered websites).
3. **Palette generation approach:** Deterministic geometric hue-angle rules on the color wheel plus trend-indexed inspiration galleries.
4. **Website preview capabilities:** Minimal; displays flat swatches and color wheel geometry rather than interactive website UI previews.
5. **Accessibility functionality:** Industry-benchmark WCAG 2.1 AA/AAA contrast checker and Protanopia/Deuteranopia/Tritanopia CVD simulator with conflict warnings.
6. **Limitations:** Geometric HSL/RYB wheel rules ignore perceptual uniformity (e.g., yellow vs. blue lightness disparities that OKLCH solves) and provide zero website or brand-context intelligence.
7. **Competitive advantage:** Mature color-theory tooling, rigorous accessibility checks, and native Adobe Creative Cloud workflow integration.

### 1.5 Realtime Colors (`realtimecolors.com`)
1. **Primary capabilities:** Live UI color & font visualizer where 5 core semantic tokens (Text, Background, Primary, Secondary, Accent) update a complete dummy SaaS landing page in real time.
2. **URL analysis capabilities:** None. Operates solely on its own built-in template page (shareable via URL query parameters).
3. **Palette generation approach:** Procedural randomization with hue/harmony modes, light/dark toggle, and manual hex/oklch editing across 5 semantic roles.
4. **Website preview capabilities:** Best-in-class *template* preview—shows navbar, hero, cards, pricing, FAQ, and footer live—but only on its single generic template.
5. **Accessibility functionality:** Real-time visual legibility plus contrast checking indicators on key text/background combinations.
6. **Limitations:** Cannot ingest an existing website URL, diagnose what is wrong with its current colors, or transform the user's real layout; limited to 5 top-level tokens without full semantic design-system states (surface elevations, focus rings, semantic status colors, scales).
7. **Competitive advantage:** Zero-friction, immediate visual feedback on how semantic tokens behave in a realistic SaaS layout.

### 1.6 Enrichr (`enrichr.dev`)
1. **Primary capabilities:** Website color palette extractor that inspects live web pages and ranks extracted colors by usage frequency.
2. **URL analysis capabilities:** Yes—renders/parses live URLs (including CSS and JS-rendered styles) to extract background, text, and brand colors.
3. **Palette generation approach:** Extraction and frequency clustering of *existing* colors rather than context-aware *new* palette engineering.
4. **Website preview capabilities:** Displays extracted swatches and distribution breakdowns, not interactive recolored live website transformations.
5. **Accessibility functionality:** Minimal/diagnostic; focuses on extraction rather than full WCAG 2.2 remediation workflows.
6. **Limitations:** Descriptive ("what colors does this site currently use?") rather than prescriptive ("why are they failing, who is the audience, and what new accessible design systems should replace them?").
7. **Competitive advantage:** Fast, accurate frequency-ranked extraction from live JS-rendered pages.

### 1.7 Colorit (`colorit.website`)
1. **Primary capabilities:** URL-based live page restyler allowing users to paste a website URL and cycle through alternative color palettes and font pairings on their own page.
2. **URL analysis capabilities:** Fetches/proxies a target webpage to apply palette/font overrides.
3. **Palette generation approach:** Applies preset or curated palette/font themes onto the fetched page.
4. **Website preview capabilities:** Previews the user's submitted URL with alternative palettes and fonts before theme export.
5. **Accessibility functionality:** Limited compared to dedicated WCAG 2.2 AA auditing engines; does not produce structured semantic role contrast remediation reports.
6. **Limitations:** Primarily a visual skinning/theme-browsing tool rather than a deep brand/audience/DOM diagnostic and explainable perceptual color science platform.
7. **Competitive advantage:** Direct URL-to-live-restyled-preview loop reduces imagination gap.

### 1.8 Colorize.design (`colorize.design`)
1. **Primary capabilities:** Free online URL color extractor and palette explorer that extracts color schemes directly from any website URL without sign-up.
2. **URL analysis capabilities:** Yes—accepts a website URL and extracts its color scheme.
3. **Palette generation approach:** Extraction + scheme exploration from existing site styles.
4. **Website preview capabilities:** Swatch and scheme presentation rather than full interactive before/after live DOM transformation across viewports.
5. **Accessibility functionality:** Basic/limited compared to formal WCAG 2.2 AA validation suites.
6. **Limitations:** Lacks brand/industry classification, semantic role diagnostics, OKLCH scale engineering, explainable scoring, and live multi-viewport DOM recoloring.
7. **Competitive advantage:** Zero-signup, instant URL-to-palette extraction simplicity.

### 1.9 Recolor / Extraction Utilities (e.g., Folge Website Color Extractor, CSS/Brand Extractors)
1. **Primary capabilities:** Browser-based or script-based color extraction and simple CSS variable / swatch replacement utilities.
2. **URL analysis capabilities:** Basic CSS/HTML parsing or static color scraping.
3. **Palette generation approach:** Extraction or simple hue rotation/inversion.
4. **Website preview capabilities:** Static swatch grids or simple stylesheet swaps that frequently break complex layouts or gradients.
5. **Accessibility functionality:** Typically absent or basic foreground/background checks.
6. **Limitations:** No perceptual color space (OKLCH) normalization, no industry/brand reasoning, no structured design system export.
7. **Competitive advantage:** Lightweight utility for quick hex retrieval.

---

## 2. Competitive Feature Matrix

| Capability | Huemint | Khroma | Coolors | Adobe Color | Realtime Colors | Enrichr | Colorit | Colorize.design | **CHROMA INTELLIGENCE** |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Live URL Browser Rendering & DOM Extraction** | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ | **✓ (Isolated Chromium + CSS/DOM + Screenshot CV)** |
| **Brand, Industry & Audience Intelligence (Multi-Evidence)** | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | **✓ (Copy + DOM + Visual + Confidence + Evidence)** |
| **Existing Color System Diagnosis (Weaknesses & Contrast Audit)** | ✗ | ✗ | ✗ | ✗ | ✗ | Partial | ✗ | ✗ | **✓ (Full Role & Contrast Audit)** |
| **OKLCH Perceptual Color Science Engine** | Partial | ✗ | Partial | ✗ | Partial | ✗ | ✗ | ✗ | **✓ (OKLCH/OKLAB/CIELAB/CIEDE2000 + Gamut Mapping)** |
| **Context-Aware Multi-Direction Palette Engineering (3–5)** | ✓ | ✓ | Random | Wheel | Random | ✗ | Preset | Extract | **✓ (Evidence-Grounded + Knowledge Base + Ranked)** |
| **Explainable Multi-Dimension Scoring (Non-Overridable WCAG)** | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | **✓ (Configurable Weights + Disclosed Heuristics)** |
| **WCAG 2.2 AA Validation + Non-Silent Auto-Remediation** | Matrix | ✓ | Separate | ✓ | Partial | ✗ | ✗ | ✗ | **✓ (Text 4.5:1, Large/UI 3:1, Focus, Before/After)** |
| **Isolated Live Website Transformation + Before/After Slider** | Template | Mockup | Mockup | ✗ | Template | ✗ | ✓ | ✗ | **✓ (Token Mapping + Desktop/Tablet/Mobile + Honest Approximation)** |
| **Complete 17+ Semantic Token System + Light/Dark + Scales** | 3–6 roles | 2 roles | Swatches | 5 swatches | 5 roles | Swatches | Theme | Swatches | **✓ (17+ Roles + 50–950 Scales + Light/Dark)** |
| **Multi-Format Export (CSS, Tailwind, JSON, SCSS, PDF Report)** | Partial | ✓ | ✓ | Adobe/CSS | ✓ | Partial | Theme | Partial | **✓ (All Formats + Explainable PDF/Printable Report)** |
| **Continuous Preference Feedback Loop (Lock, Like, Reject, Edit)** | Lock | Train-50 | Lock | ✗ | Lock | ✗ | ✗ | ✗ | **✓ (Explicit/Implicit Signals + Adaptive Re-Ranking)** |

---

## 3. Honest Differentiation Strategy

Competitors already solve **isolated pieces** well:
- **Enrichr / Colorize.design** extract colors from a URL.
- **Colorit / Realtime Colors** preview palettes on web layouts.
- **Adobe Color / Khroma** evaluate WCAG contrast and CVD.
- **Coolors** excels at multi-format exports.
- **Huemint** uses ML to slot colors into roles with contrast matrices.

**CHROMA INTELLIGENCE's genuine differentiation lies in unifying the full Design Engineering loop:**
1. **Website-Specific Multi-Evidence Intelligence:** Separates *observed DOM/CSS/pixel facts* from *inferred brand/industry/audience hypotheses* with explicit confidence scores and evidence citations.
2. **Diagnostic Critique Before Prescription:** Audits the current site's hue scatter, contrast failures, surface hierarchy, and CTA prominence before proposing fixes.
3. **Deterministic OKLCH Color Engineering + Knowledge Base:** Generates genuinely diverse design directions grounded in industry/personality constraints and perceptual OKLCH gamut-safe math—never random hex guessing.
4. **Strict Accessibility Gate:** Heuristic aesthetic scores cannot override WCAG 2.2 AA failures; failing pairs are flagged with exact contrast deltas and transparent, user-approved OKLCH lightness-adjusted alternatives.
5. **Honest Isolated Live Site Transformation:** Maps existing CSS/computed colors to semantic roles inside a sandboxed preview (supporting desktop/tablet/mobile and a draggable before/after split), explicitly indicating exact vs. approximate DOM transformation fidelity.
