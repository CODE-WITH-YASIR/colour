# CHROMA Intelligence — Root Cause Audit & 100K-Scale Capture Architecture

## 1. Root Cause Report: `Capture Status: PARTIAL (http-fallback)` Blank Canvas

Direct inspection of `src/lib/analyzer/website-analyzer.ts`, `src/lib/recolor/recolor-engine.ts`, `src/lib/analyzer/element-tree.ts`, `src/components/studio/LiveStudioCanvas.tsx`, and `next.config.ts` established the exact chain causing a blank white canvas while the editor panels still render:

1. **Missing Browser Runtime in Serverless Requests (`website-analyzer.ts:15-32`, `202-218`):**
   - `analyzeWithPlaywright()` only checks local desktop browser binaries (`chrome.exe`, `msedge.exe`, `/usr/bin/chromium`) and launches Chromium directly inside the request process.
   - In serverless deployments (e.g. Vercel 250 MB bundle / restricted sandbox), no local Chromium binary exists, so `chromium.launch()` throws immediately and routes into `analyzeWithHttpFallback()`.

2. **CSR/SPA Empty Shells & Script-Stripping (`recolor-engine.ts:29-36`, `349-368`):**
   - Modern React, Next.js, Vue, and Angular sites deliver shell HTML (`<div id="root"></div>`, `<div id="__next"></div>`) plus external CSS/JS or pre-hydration rules (`body { opacity: 0 }` / `visibility: hidden`).
   - `sanitizeHtmlForPreview()` removes all `<script>` and `<noscript>` tags (`$("script, noscript, iframe, object, embed, base, meta[http-equiv]").remove()`).
   - `buildRecolorPreviewBundle()` previously set `available: sanitizedHtml.length > 0`. Because `<head>`, `<meta>`, and empty wrapper markup make `sanitizedHtml.length > 0`, `LiveStudioCanvas` mounted `<iframe srcDoc={sanitizedHtml}>` even when `<body>` had **zero visible text or 0px layout height**, creating a blank white iframe.

3. **Unfetched Linked Stylesheets & Missing Reconstruction Layer (`website-analyzer.ts:592-694`):**
   - `analyzeWithHttpFallback()` extracted inline `<style>` tags only; external `<link rel="stylesheet">` CSS variables, tokens, fonts, and component colors were never fetched.
   - No HTML renderability gate or evidence-based partial reconstruction existed between raw `http-fallback` HTML and `LiveStudioCanvas`.

4. **Disconnected Element Explorer Baselines (`element-tree.ts:25-178`):**
   - `buildDiscoveredElementTree()` emitted fixed baseline nodes (`Header`, `Navigation`, `Hero`, `Buttons`, `Links`, `Sections`, `States`) unconditionally even when structural counts were zero.

5. **SSRF Redirect & Unbounded Body Gaps (`website-analyzer.ts:599-613`):**
   - `fetch(normalizedUrl, { redirect: "follow" })` permitted intermediate redirects before checking final destination IP/DNS, and buffered full `await res.text()` before truncating to `8 MB`.

---

## 2. Multi-Strategy Capture & Reconstruction Architecture

| Stage | Behavior |
| :--- | :--- |
| **Strategy A — Primary Browser Worker** | Connects via remote CDP WebSocket (`CHROMA_PRIMARY_BROWSER_WS`), dedicated worker HTTP API (`CHROMA_PRIMARY_BROWSER_URL`), or local Playwright Chromium. Captures hydrated DOM, computed styles, SVG fills, CSS custom properties, fonts, desktop + mobile viewports, and compressed screenshots. |
| **Strategy B — Secondary Browser Worker** | Independent secondary provider (`CHROMA_SECONDARY_BROWSER_WS` / `CHROMA_SECONDARY_BROWSER_URL`) with separate circuit breaker, cooldown, timeout, and concurrency cap. |
| **Strategy C — Streaming Static HTTP + CSS Extraction** | `safeExternalFetch()` validates DNS + IPv4/IPv6 at **every redirect hop** (`redirect: "manual"`) and aborts streaming readers at strict byte limits. Fetches up to 3 linked stylesheets to extract CSS variables and color tokens, reporting `STATIC_HTTP_CAPTURE` honestly. |
| **Strategy D — Evidence-Based Partial Reconstruction** | `inspectHtmlRenderability()` checks whether sanitized `<body>` renders non-trivial visible DOM. If raw HTML is an empty CSR shell, masked by `opacity: 0`, or unrenderable statically, `reconstructPartialWebsiteHtml()` builds an isolated semantic DOM strictly from extracted evidence (real title, headings, nav links, meta copy, buttons, cards, forms, safe images, footer). |
| **Strategy E — Recoverable Error State** | If zero usable evidence is obtained (blocked/timeout/401/unreachable), status reports `FAILED`, preserves existing project state/edits, never fabricates mock site copy, and surfaces **Retry Capture**. |

---

## 3. Security Controls

- **Per-Hop SSRF & DNS Rebinding Guard:** `safeExternalFetch()` validates URL syntax, resolves DNS records (`A`/`AAAA`), rejects loopback (`127.0.0.0/8`, `::1`), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), ULA (`fc00::/7`), CGNAT (`100.64.0.0/10`), and IPv4-mapped IPv6 before connecting on **each** manual redirect hop (max 5 hops).
- **Streaming Cap:** Enforces `MAX_HTML_BYTES` (4 MB) and `MAX_CSS_BYTES` (512 KB/sheet) while reading `ReadableStream` chunks—aborting early rather than buffering unlimited responses into RAM.
- **Isolated Preview Sandbox:** `<iframe sandbox="allow-same-origin">` strips `<script>`, `<iframe>`, `<object>`, `<base>`, inline `on*` handlers, and `javascript:` URIs. Untrusted pages cannot read parent cookies, storage, or internal APIs.

---

## 4. Asynchronous Job Queue & 100K Capacity Engineering Model

### Capacity Assumptions (100,000 Registered Users)
- **Registered Users:** 100,000
- **Daily Active Users (DAU ~15%):** 15,000 users/day
- **Peak Concurrent App Sessions (UI / Live Editing / Prompt & Code Gen):** 1,500–3,000 concurrent sessions (client-side live editing, OKLCH math, Contrast, Master Prompt, and Code Gen require **0 backend browser workers**)
- **Peak Concurrent Website Captures:** 150–300 capture requests/min (~2.5–5 req/s sustained; burst ~25 concurrent captures)
- **Browser Worker Memory Budget:** ~220–300 MB RAM per isolated browser context; 1 pooled Chromium browser per 2 vCPU / 4 GB worker hosting 8–10 isolated contexts max (`MAX_CONCURRENT_CAPTURES`).
- **Cache Hit Ratio (~55–70% on repeated public URLs):** Public unauthenticated URL captures cached with SHA-256 `(normalizedUrl)` key & bounded TTL, cutting worker load >2x.

### Hosting & Production Infrastructure Requirements
- **Web Tier (Next.js App & Edge CDN):** Vercel Pro/Enterprise or multi-region Node/container replicas behind CDN (handles 10k–100k concurrent static + API sessions with <30ms p95 for live studio/export routes).
- **Durable Queue & Coordination:** Redis / BullMQ (or Upstash Redis + QStash) with per-user token-bucket quotas, per-domain concurrency locks (`<= 2` active captures per target hostname), job leases, dead-letter queue, and cancellation pub/sub.
- **Browser Worker Fleet:** Dedicated autoscaling Chromium container pool (ECS/Fly.io/Cloudflare Browser Rendering/Browserless) separate from serverless API functions—never 100,000 simultaneous Chromium instances.
- **Database & Object Storage:** Managed PostgreSQL with PgBouncer connection pooling (project metadata, indexed user/job records, design versions) + S3/R2 object storage with lifecycle expiration for sanitized HTML & PNG screenshot artefacts.
- **Local Single-Node Runtime Constraints:** This repository implements the in-process bounded async job manager, token-bucket limiter, circuit-broken multi-provider capture abstraction, SHA-256 capture cache, artefact file separation (`data/artefacts/`), structured latency histograms (`p50/p95/p99`), and alerting thresholds ready to swap Redis/Postgres/S3 adapters for multi-node scale.
