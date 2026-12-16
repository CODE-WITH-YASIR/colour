import { toColorCoordinates } from "@/lib/color/spaces";
import type { ExtractedColorSample, ExtractedWebsiteEvidence } from "@/types/chroma";

export interface DemoWebsiteFixture {
  id: string;
  label: string;
  url: string;
  description: string;
  rawHtml: string;
  extraction: ExtractedWebsiteEvidence;
}

function makeSample(
  hex: string,
  percentage: number,
  inferredRole: ExtractedColorSample["inferredRole"],
  sources: ExtractedColorSample["sources"]
): ExtractedColorSample {
  const coords = toColorCoordinates(hex);
  return {
    hex: coords.hex,
    count: Math.round(percentage * 10),
    percentage,
    sources,
    inferredRole,
    oklch: coords.oklch,
  };
}

export const DEMO_FIXTURES: DemoWebsiteFixture[] = [
  {
    id: "saas-telemetry",
    label: "Kestrel Cloud (B2B SaaS / Observability)",
    url: "https://demo-kestrel.chroma.internal",
    description: "Developer observability SaaS with weak muted gray text and competing accent buttons.",
    rawHtml: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Kestrel Cloud — Real-Time Infrastructure Observability</title>
  <style>
    :root {
      --bg-page: #F8FAFC;
      --bg-card: #FFFFFF;
      --text-main: #1E293B;
      --text-muted: #94A3B8;
      --brand-primary: #3B82F6;
      --brand-accent: #8B5CF6;
      --border-subtle: #E2E8F0;
    }
    * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
    body { margin: 0; background: var(--bg-page); color: var(--text-main); line-height: 1.6; }
    header { background: var(--bg-card); border-bottom: 1px solid var(--border-subtle); padding: 16px 32px; display: flex; justify-content: space-between; align-items: center; }
    nav a { margin: 0 12px; color: var(--text-main); text-decoration: none; font-size: 14px; font-weight: 500; }
    .btn { background: var(--brand-primary); color: #FFFFFF; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .btn-secondary { background: var(--brand-accent); color: #FFFFFF; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; }
    .hero { max-width: 960px; margin: 48px auto; padding: 0 24px; }
    .hero h1 { font-size: 42px; line-height: 1.15; margin-bottom: 16px; }
    .muted { color: var(--text-muted); }
    .grid { max-width: 960px; margin: 32px auto; padding: 0 24px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
    .card { background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 22px; }
    footer { max-width: 960px; margin: 48px auto 24px; padding: 24px; border-top: 1px solid var(--border-subtle); color: var(--text-muted); font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <strong>Kestrel Cloud</strong>
    <nav>
      <a href="#platform">Platform</a>
      <a href="#pricing">Pricing</a>
      <a href="#docs">Docs</a>
    </nav>
    <button class="btn">Start Free Trial</button>
  </header>
  <main>
    <section class="hero">
      <h1>Trace every API request across distributed clusters in milliseconds.</h1>
      <p class="muted">Unified telemetry, Kubernetes anomaly alerts, and automated SLA diagnostics for engineering teams.</p>
      <div style="display:flex;gap:12px;margin-top:24px;">
        <button class="btn">Deploy Agent</button>
        <button class="btn-secondary">Book a Demo</button>
      </div>
    </section>
    <section class="grid">
      <article class="card">
        <h3>Zero-Overhead Collector</h3>
        <p class="muted">Deploy the lightweight runtime SDK in under 90 seconds with OpenTelemetry parity.</p>
      </article>
      <article class="card">
        <h3>Live Incident Correlation</h3>
        <p class="muted">Automatically map latency spikes to recent CI deployments and database locks.</p>
      </article>
      <article class="card">
        <h3>Predictable Enterprise Billing</h3>
        <p class="muted">Transparent workspace pricing without hidden ingestion overage penalties.</p>
      </article>
    </section>
  </main>
  <footer>Kestrel Cloud Platform • Security • API Status • Documentation</footer>
</body>
</html>`,
    extraction: {
      url: "https://demo-kestrel.chroma.internal",
      finalUrl: "https://demo-kestrel.chroma.internal",
      hostname: "demo-kestrel.chroma.internal",
      analyzedAt: new Date().toISOString(),
      status: "success",
      statusMessage: "Loaded built-in reference specimen (SaaS Observability).",
      captureMethod: "demo-fixture",
      structure: {
        domNodes: 142,
        sectionsCount: 3,
        hasHeader: true,
        hasNav: true,
        hasHero: true,
        hasFooter: true,
        navLinksCount: 3,
        buttonCount: 3,
        formCount: 0,
        cardCount: 3,
        imageCount: 0,
        svgCount: 0,
        responsiveViewportChecked: true,
        mobileOverflowDetected: false,
      },
      content: {
        title: "Kestrel Cloud — Real-Time Infrastructure Observability",
        metaDescription: "Unified telemetry, Kubernetes anomaly alerts, and automated SLA diagnostics for engineering teams.",
        ogSiteName: "Kestrel Cloud",
        headings: [
          "Trace every API request across distributed clusters in milliseconds.",
          "Zero-Overhead Collector",
          "Live Incident Correlation",
          "Predictable Enterprise Billing",
        ],
        ctaLabels: ["Start Free Trial", "Deploy Agent", "Book a Demo"],
        textExcerpt: "Unified telemetry, Kubernetes anomaly alerts, and automated SLA diagnostics for engineering teams. Deploy the lightweight runtime SDK with OpenTelemetry parity.",
        language: "en",
      },
      visual: {
        dominantTheme: "light",
        backgroundHex: "#F8FAFC",
        surfaceHex: "#FFFFFF",
        primaryTextHex: "#1E293B",
        accentHexes: ["#3B82F6", "#8B5CF6"],
        extractedColors: [
          makeSample("#F8FAFC", 44, "background", ["background", "css-var"]),
          makeSample("#FFFFFF", 28, "surface", ["background", "css-var"]),
          makeSample("#1E293B", 12, "text", ["text", "css-var"]),
          makeSample("#94A3B8", 8, "text", ["text", "css-var"]),
          makeSample("#3B82F6", 4, "primary", ["cta", "css-var"]),
          makeSample("#8B5CF6", 2, "accent", ["accent", "css-var"]),
          makeSample("#E2E8F0", 2, "border", ["border", "css-var"]),
        ],
        screenshotColors: [],
        gradients: [],
        borders: ["#E2E8F0"],
        shadowsCount: 0,
        fonts: [
          { family: "Inter", usage: "heading", sampleSizePx: 42 },
          { family: "Inter", usage: "body", sampleSizePx: 16 },
        ],
        cssVariables: {
          "--bg-page": "#F8FAFC",
          "--bg-card": "#FFFFFF",
          "--text-main": "#1E293B",
          "--text-muted": "#94A3B8",
          "--brand-primary": "#3B82F6",
          "--brand-accent": "#8B5CF6",
          "--border-subtle": "#E2E8F0",
        },
        stylesheetsCount: 1,
      },
    },
  },
  {
    id: "luxury-atelier",
    label: "Maison Solenne (Luxury Editorial / Watchmaking)",
    url: "https://demo-solenne.chroma.internal",
    description: "Heritage atelier storefront with low-contrast gold text over warm ivory.",
    rawHtml: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Maison Solenne — Bespoke Mechanical Timepieces</title>
  <style>
    :root {
      --canvas: #FAF7F2;
      --surface: #F3EDE3;
      --ink: #241F1C;
      --gold: #C2A46D;
      --line: #E4DACB;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--canvas); color: var(--ink); font-family: Georgia, serif; line-height: 1.7; }
    header { padding: 24px 48px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; }
    nav a { margin: 0 16px; color: var(--ink); text-decoration: none; font-size: 13px; letter-spacing: 0.12em; text-transform: uppercase; font-family: system-ui, sans-serif; }
    .hero { max-width: 880px; margin: 64px auto; text-align: center; padding: 0 24px; }
    .hero h1 { font-size: 46px; font-weight: 400; margin-bottom: 16px; }
    .sub { color: var(--gold); font-size: 15px; letter-spacing: 0.08em; text-transform: uppercase; font-family: system-ui, sans-serif; }
    .btn { background: var(--gold); color: #FFFFFF; border: none; padding: 14px 28px; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; margin-top: 24px; }
    .cards { max-width: 920px; margin: 48px auto; display: grid; grid-template-columns: repeat(2, 1fr); gap: 28px; padding: 0 24px; }
    .card { background: var(--surface); border: 1px solid var(--line); padding: 32px; }
  </style>
</head>
<body>
  <header>
    <span>MAISON SOLENNE</span>
    <nav><a href="#atelier">Atelier</a><a href="#collection">Collection</a><a href="#heritage">Heritage</a></nav>
    <button class="btn" style="margin-top:0;padding:10px 18px;">Inquire</button>
  </header>
  <main>
    <section class="hero">
      <p class="sub">Geneva Craftsmanship Since 1924</p>
      <h1>Bespoke mechanical calibres finished entirely by hand.</h1>
      <p>Each limited edition timepiece undergoes 400 hours of artisanal assembly in our private Geneva salon.</p>
      <button class="btn">Discover Collection</button>
    </section>
    <section class="cards">
      <article class="card"><h3>Calibre 09 Tourbillon</h3><p>Hand-beveled bridges in warm rose gold with sapphire exhibition caseback.</p></article>
      <article class="card"><h3>Private Salon Viewing</h3><p>Arrange a personal concierge consultation for bespoke dial engraving.</p></article>
    </section>
  </main>
</body>
</html>`,
    extraction: {
      url: "https://demo-solenne.chroma.internal",
      finalUrl: "https://demo-solenne.chroma.internal",
      hostname: "demo-solenne.chroma.internal",
      analyzedAt: new Date().toISOString(),
      status: "success",
      statusMessage: "Loaded built-in reference specimen (Luxury Atelier).",
      captureMethod: "demo-fixture",
      structure: {
        domNodes: 96,
        sectionsCount: 2,
        hasHeader: true,
        hasNav: true,
        hasHero: true,
        hasFooter: false,
        navLinksCount: 3,
        buttonCount: 2,
        formCount: 0,
        cardCount: 2,
        imageCount: 0,
        svgCount: 0,
        responsiveViewportChecked: true,
        mobileOverflowDetected: false,
      },
      content: {
        title: "Maison Solenne — Bespoke Mechanical Timepieces",
        metaDescription: "Each limited edition timepiece undergoes 400 hours of artisanal assembly in our private Geneva salon.",
        ogSiteName: "Maison Solenne",
        headings: [
          "Bespoke mechanical calibres finished entirely by hand.",
          "Calibre 09 Tourbillon",
          "Private Salon Viewing",
        ],
        ctaLabels: ["Inquire", "Discover Collection"],
        textExcerpt: "Geneva craftsmanship since 1924. Bespoke mechanical calibres finished entirely by hand. Private concierge salon.",
        language: "en",
      },
      visual: {
        dominantTheme: "light",
        backgroundHex: "#FAF7F2",
        surfaceHex: "#F3EDE3",
        primaryTextHex: "#241F1C",
        accentHexes: ["#C2A46D"],
        extractedColors: [
          makeSample("#FAF7F2", 52, "background", ["background", "css-var"]),
          makeSample("#F3EDE3", 24, "surface", ["background", "css-var"]),
          makeSample("#241F1C", 14, "text", ["text", "css-var"]),
          makeSample("#C2A46D", 7, "accent", ["cta", "text", "css-var"]),
          makeSample("#E4DACB", 3, "border", ["border", "css-var"]),
        ],
        screenshotColors: [],
        gradients: [],
        borders: ["#E4DACB"],
        shadowsCount: 0,
        fonts: [
          { family: "Georgia, serif", usage: "heading", sampleSizePx: 46 },
          { family: "Georgia, serif", usage: "body", sampleSizePx: 16 },
        ],
        cssVariables: {
          "--canvas": "#FAF7F2",
          "--surface": "#F3EDE3",
          "--ink": "#241F1C",
          "--gold": "#C2A46D",
          "--line": "#E4DACB",
        },
        stylesheetsCount: 1,
      },
    },
  },
  {
    id: "healthcare-portal",
    label: "Verdant Care (Clinical Healthcare / Telehealth)",
    url: "https://demo-verdantcare.chroma.internal",
    description: "Patient care portal needing calm contrast precision and clear appointment hierarchy.",
    rawHtml: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Verdant Care — Integrated Clinical Telehealth & Diagnostics</title>
  <style>
    :root {
      --bg: #F3FAF8;
      --card: #FFFFFF;
      --ink: #16302B;
      --teal: #2DD4BF;
      --muted: #6C8A84;
      --border: #CBE5DF;
    }
    body { margin: 0; background: var(--bg); color: var(--ink); font-family: system-ui, sans-serif; }
    header { background: var(--card); padding: 18px 36px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
    .btn { background: var(--teal); color: #FFFFFF; border: none; padding: 11px 20px; border-radius: 8px; font-weight: 600; }
    .hero { max-width: 900px; margin: 48px auto; padding: 0 24px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 24px; margin-top: 20px; }
  </style>
</head>
<body>
  <header><strong>Verdant Care</strong><button class="btn">Patient Portal</button></header>
  <main class="hero">
    <h1>Connected clinical care and lab diagnostics for every patient.</h1>
    <p style="color:var(--muted);">Schedule virtual doctor visits, review medical prescriptions, and track preventive lab screenings securely.</p>
    <button class="btn">Book Appointment</button>
    <div class="card"><h3>Same-Day Telehealth</h3><p style="color:var(--muted);">Board-certified physicians available 7 days a week.</p></div>
  </main>
</body>
</html>`,
    extraction: {
      url: "https://demo-verdantcare.chroma.internal",
      finalUrl: "https://demo-verdantcare.chroma.internal",
      hostname: "demo-verdantcare.chroma.internal",
      analyzedAt: new Date().toISOString(),
      status: "success",
      statusMessage: "Loaded built-in reference specimen (Healthcare Portal).",
      captureMethod: "demo-fixture",
      structure: {
        domNodes: 64,
        sectionsCount: 2,
        hasHeader: true,
        hasNav: false,
        hasHero: true,
        hasFooter: false,
        navLinksCount: 0,
        buttonCount: 2,
        formCount: 0,
        cardCount: 1,
        imageCount: 0,
        svgCount: 0,
        responsiveViewportChecked: true,
        mobileOverflowDetected: false,
      },
      content: {
        title: "Verdant Care — Integrated Clinical Telehealth & Diagnostics",
        metaDescription: "Schedule virtual doctor visits, review medical prescriptions, and track preventive lab screenings.",
        ogSiteName: "Verdant Care",
        headings: [
          "Connected clinical care and lab diagnostics for every patient.",
          "Same-Day Telehealth",
        ],
        ctaLabels: ["Patient Portal", "Book Appointment"],
        textExcerpt: "Schedule virtual doctor visits, review medical prescriptions, and track preventive lab screenings with board-certified physicians.",
        language: "en",
      },
      visual: {
        dominantTheme: "light",
        backgroundHex: "#F3FAF8",
        surfaceHex: "#FFFFFF",
        primaryTextHex: "#16302B",
        accentHexes: ["#2DD4BF"],
        extractedColors: [
          makeSample("#F3FAF8", 48, "background", ["background", "css-var"]),
          makeSample("#FFFFFF", 24, "surface", ["background", "css-var"]),
          makeSample("#16302B", 14, "text", ["text", "css-var"]),
          makeSample("#2DD4BF", 8, "primary", ["cta", "css-var"]),
          makeSample("#6C8A84", 4, "text", ["text", "css-var"]),
          makeSample("#CBE5DF", 2, "border", ["border", "css-var"]),
        ],
        screenshotColors: [],
        gradients: [],
        borders: ["#CBE5DF"],
        shadowsCount: 0,
        fonts: [{ family: "system-ui", usage: "body", sampleSizePx: 16 }],
        cssVariables: {
          "--bg": "#F3FAF8",
          "--card": "#FFFFFF",
          "--ink": "#16302B",
          "--teal": "#2DD4BF",
          "--muted": "#6C8A84",
          "--border": "#CBE5DF",
        },
        stylesheetsCount: 1,
      },
    },
  },
];
