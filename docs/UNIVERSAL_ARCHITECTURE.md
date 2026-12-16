# CHROMA INTELLIGENCE V2 — Universal Design Intelligence & Non-Fixed Top-5 Architecture

> **Audit Findings (Current State):**
> - **Working & Preserved:** SSRF Guard (`ssrf-guard.ts`), OKLCH/OKLAB/CIELAB/LCH/HSV/HSL/RGB/HEX Color Science (`spaces.ts`, `metrics.ts`, `harmony.ts`, `accessibility.ts`), `InfiniteColourExplorer` (`explorer.ts`), `ColourDNA` (`dna.ts`), `LiveStudioCanvas` + Smart Element Selection (`recolor-engine.ts`), `studioReducer` Undo/Redo/Snapshots, `TokenManagerView`, and `ExportStudioView`.
> - **Architectural Gaps Addressed in V2:**
>   1. **Single-Input Limitation:** Previously only accepted a website URL. V2 adds a **Universal Input Intelligence Engine** supporting Website URLs, Public GitHub Repositories, Repository ZIP archives (safe bounded decompression), Images (`PNG/JPG/JPEG/WEBP/SVG`), Documents (`PDF/TXT/MD`), Code/Styles (`HTML/CSS/SCSS/JSON/TS/TSX/JS/JSX`), and **Combined Multi-Inputs** with an explicit `AnalysisManifest`.
>   2. **Fixed 5 Blueprints:** `palette-generator.ts` previously used 5 static `DIRECTION_BLUEPRINTS`. V2 replaces that completely with a **Dynamic Candidate-Pool Search & Diversity Selection Engine** generating 36–48 context-grounded candidate systems across continuous OKLCH dimensions, scored by a **15-criterion project-adaptive ranker**, and selecting 5 genuinely distinct systems via Minimum-ΔE diversity filtering—plus true **Regenerate** and **Explore More Alternatives** (#6–#15).
>   3. **Import Design → Master AI Implementation Prompt:** Missing in V1. V2 inspects the complete final edited Studio canvas state (original project/repo analysis, stack, files to edit, original vs final tokens, element overrides, locked colors, light/dark themes, typography & WCAG rules) and opens a full-screen editable **Master Prompt Workspace** (`COPY MASTER PROMPT`, `.md`/`.txt` export, live regenerate).
>   4. **Server-Side AI Key Vault & Auto-Fallback:** V2 adds a secure server-side key store (`data/chroma-secrets.json` / `/tmp` on Vercel, never exposed to client JS), test/remove/update actions, and automatic fallback across invalid keys, quota limits, timeouts, and outages.
>   5. **Expanded Exports:** Adds PNG Palette Board (`canvas` export), Markdown Design Specification, and AI Master Implementation Prompt alongside CSS, SCSS, Tailwind, W3C JSON, Complete JSON, HEX/RGB lists, and PDF.

---

## Security & Resource Limits (Universal Input)

| Input Type | Limit / Boundary |
|---|---|
| **Website URL** | SSRF DNS + IP blocklist, redirect validation, subresource abort, 8 MB response cap, 22s timeout |
| **GitHub Repo URL** | Strict `https://github.com/<owner>/<repo>` validation, GitHub REST API tree + key design/source files cap (`<= 60` files, `<= 1.5 MB` total text), zero code execution |
| **Uploaded Files** | Max `10 MB` per file, max `20 MB` total upload, extension + MIME validation |
| **ZIP Archives** | Pure-JS `fflate` header inspection before decompression, path-traversal (`..`) rejection, max `350` files, max `25 MB` uncompressed total (zip-bomb defense), batch manifest reporting skipped/unsupported entries |
| **SVG Files** | Sanitized via `cheerio` removing `<script>`, `<iframe>`, `on*` handlers, and `javascript:` URIs before preview |
| **AI API Keys** | Stored server-side only; masked on GET (`••••last4`), never included in client bundle or logs |
