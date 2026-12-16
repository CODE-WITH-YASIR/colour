# CHROMA INTELLIGENCE

**AI Website Color Intelligence & Design Engineering Platform**

> *"Every Website Has a Color Identity. Discover Its True Potential."*

CHROMA INTELLIGENCE analyzes any public website URL in an isolated browser environment, audits its existing design system, infers brand and audience context from multi-source evidence, and engineers WCAG 2.2 AA verified OKLCH color systems with live isolated website recoloring.

---

## Key Capabilities

- **Isolated Website Acquisition & Extraction:** Playwright-based desktop (`1440×900`) and mobile (`390×844`) capture extracting DOM structure, computed CSS, `:root` custom properties, typography, and quantized PNG screenshot color clusters.
- **SSRF & Content Security:** Validates URLs, resolves DNS, blocks loopback/RFC1918/CGNAT/link-local/cloud metadata IPs and redirects, and renders live previews inside script-disabled `<iframe sandbox="allow-same-origin">`.
- **Deterministic OKLCH Color Science Engine:** Powered by `culori` with HEX, RGB, HSL, CIELAB, OKLAB, and OKLCH conversions, binary-search sRGB gamut mapping, CIEDE2000 color distance, and 11-step (`50`–`950`) tonal scales.
- **Knowledge Base & Multi-Evidence Brand Intelligence:** Versioned industry (`17` categories) and personality (`15` traits) knowledge engine separating directly observed DOM/pixel facts from probabilistic AI inferences (with optional server-side Gemini/OpenAI enrichment and deterministic fallback).
- **WCAG 2.2 AA Validation & Non-Silent Remediation:** Validates `4.5:1` normal text, `3:1` large text, and `3:1` UI/focus ring contrast, simulates Protanopia/Deuteranopia/Tritanopia status separation, and computes minimal OKLCH lightness fixes.
- **Live Website Transformation Sandbox:** Interactive before/after split slider, side-by-side comparison, desktop/tablet/mobile viewport toggles, and honest transformation fidelity reporting.
- **Multi-Format Export Engine:** Export CSS custom properties (HEX or `oklch()`), Tailwind configuration, W3C JSON design tokens, SCSS variables, and downloadable PDF design intelligence reports.

---

## Getting Started

```bash
npm install
cp .env.example .env.local # optional: add GEMINI_API_KEY or OPENAI_API_KEY
npm run dev
```

### Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Documentation

- [Competitive Research & Feature Matrix](docs/COMPETITIVE_RESEARCH.md)
- [Technical Architecture & Engineering Specification](docs/ARCHITECTURE.md)
