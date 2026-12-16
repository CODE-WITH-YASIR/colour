import type { BrandPersonality, HarmonyType, IndustryId } from "@/types/chroma";

export interface IndustryKnowledgeRecord {
  id: IndustryId;
  label: string;
  version: string;
  provenance: string;
  confidenceBaseline: number;
  keywords: string[];
  ctaSignals: string[];
  preferredHueRanges: Array<{ min: number; max: number; rationale: string }>;
  chromaEnvelope: { min: number; max: number };
  lightnessBias: "light" | "dark" | "balanced";
  neutralHue: number;
  neutralChroma: number;
  recommendedHarmonies: HarmonyType[];
  typicalPersonalities: BrandPersonality[];
  avoidPatterns: string[];
  contextualGuidance: string;
}

export const KNOWLEDGE_BASE_VERSION = "1.0.0";

export const INDUSTRY_KNOWLEDGE_BASE: Record<IndustryId, IndustryKnowledgeRecord> = {
  saas: {
    id: "saas",
    label: "SaaS & Cloud Software",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Curated B2B/B2C web product design patterns & WCAG interface engineering conventions",
    confidenceBaseline: 0.84,
    keywords: [
      "workflow", "platform", "dashboard", "automation", "workspace", "api", "pricing",
      "free trial", "demo", "integrations", "cloud", "analytics", "team", "productivity",
      "deploy", "collaborate", "saas", "subscription", "enterprise", "seats",
    ],
    ctaSignals: ["start free", "book a demo", "get started", "try free", "request demo", "sign up"],
    preferredHueRanges: [
      { min: 235, max: 275, rationale: "Precision cobalt and indigo hues anchor clarity in dense UI controls." },
      { min: 155, max: 195, rationale: "Teal/emerald accents reinforce operational status and forward momentum." },
      { min: 15, max: 45, rationale: "Measured warm coral/amber highlights high-priority CTAs against cool neutrals." },
    ],
    chromaEnvelope: { min: 0.08, max: 0.19 },
    lightnessBias: "balanced",
    neutralHue: 255,
    neutralChroma: 0.01,
    recommendedHarmonies: ["neutral-based", "split-complementary", "analogous"],
    typicalPersonalities: ["Modern", "Trustworthy", "Professional", "Minimal", "Technical"],
    avoidPatterns: [
      "Excessive neon gradients that compete with interactive data badges",
      "Low-contrast muted grey text on tinted card surfaces",
    ],
    contextualGuidance:
      "SaaS interfaces spend hours in front of users; favor crisp neutral surfaces with 1–2 disciplined interactive accents rather than saturated backgrounds.",
  },
  technology: {
    id: "technology",
    label: "Technology & Developer Infrastructure",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Modern developer tooling & technical documentation system conventions",
    confidenceBaseline: 0.84,
    keywords: [
      "sdk", "cli", "infrastructure", "latency", "runtime", "database", "kubernetes",
      "ai", "model", "neural", "compute", "architecture", "open source", "docs",
      "github", "developer", "engineering", "protocol", "benchmark", "security",
    ],
    ctaSignals: ["read docs", "deploy now", "install", "view github", "explore api"],
    preferredHueRanges: [
      { min: 220, max: 265, rationale: "Electric slate-blue communicates technical precision and legibility in dark or light docs." },
      { min: 170, max: 205, rationale: "Cyan-teal accents pair cleanly with obsidian surfaces for telemetry and code states." },
      { min: 275, max: 305, rationale: "Controlled violet provides distinct visual separation for AI/compute highlights." },
    ],
    chromaEnvelope: { min: 0.09, max: 0.2 },
    lightnessBias: "dark",
    neutralHue: 250,
    neutralChroma: 0.012,
    recommendedHarmonies: ["neutral-based", "complementary", "analogous"],
    typicalPersonalities: ["Technical", "Modern", "Futuristic", "Minimal", "Bold"],
    avoidPatterns: [
      "Generic purple-pink AI gradients without functional hierarchy",
      "Pure #000000 backgrounds causing halation with pure #FFFFFF code blocks",
    ],
    contextualGuidance:
      "Technical audiences scan dense docs, terminals, and architecture diagrams; keep surface elevations cleanly stepped and code-block contrast above 7:1 where feasible.",
  },
  finance: {
    id: "finance",
    label: "Finance, Banking & Fintech",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Financial UX legibility & institutional trust design conventions",
    confidenceBaseline: 0.86,
    keywords: [
      "banking", "payments", "treasury", "wealth", "invest", "portfolio", "ledger",
      "audit", "compliance", "fintech", "credit", "transfer", "currency", "invoice",
      "billing", "capital", "yield", "risk", "settlement", "checkout",
    ],
    ctaSignals: ["open account", "start accepting", "contact sales", "apply now"],
    preferredHueRanges: [
      { min: 225, max: 258, rationale: "Deep navy and slate-indigo reinforce institutional stability and tabular legibility." },
      { min: 145, max: 178, rationale: "Forest or jade green anchors positive growth and settlement states when balanced carefully." },
      { min: 65, max: 90, rationale: "Muted brass/ochre adds executive warmth without playful saturation." },
    ],
    chromaEnvelope: { min: 0.05, max: 0.15 },
    lightnessBias: "light",
    neutralHue: 235,
    neutralChroma: 0.009,
    recommendedHarmonies: ["neutral-based", "split-complementary", "monochromatic"],
    typicalPersonalities: ["Trustworthy", "Professional", "Minimal", "Premium", "Editorial"],
    avoidPatterns: [
      "Overly playful neon hues that undermine fiduciary credibility",
      "Confusing red/green financial deltas without directional icons for color-blind users",
    ],
    contextualGuidance:
      "Financial products depend on tabular precision and regulatory trust. Keep chromatic saturation restrained and verify color-vision-deficiency separation on gain/loss indicators.",
  },
  healthcare: {
    id: "healthcare",
    label: "Healthcare, Medical & Biotech",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Clinical accessibility & calm patient-centered UI research",
    confidenceBaseline: 0.86,
    keywords: [
      "patient", "clinical", "care", "health", "medical", "doctor", "clinic",
      "hospital", "therapy", "diagnosis", "biotech", "pharmacy", "wellness",
      "telehealth", "appointment", "insurance", "mental health", "lab",
    ],
    ctaSignals: ["book appointment", "find a doctor", "patient portal", "schedule visit"],
    preferredHueRanges: [
      { min: 175, max: 225, rationale: "Calm sea-teal and clear cerulean convey clinical cleanliness without sterile harshness." },
      { min: 135, max: 168, rationale: "Soft sage/botanical green supports restorative wellness contexts." },
      { min: 25, max: 52, rationale: "Warm terracotta/apricot provides human warmth for patient-facing actions." },
    ],
    chromaEnvelope: { min: 0.05, max: 0.14 },
    lightnessBias: "light",
    neutralHue: 205,
    neutralChroma: 0.008,
    recommendedHarmonies: ["analogous", "neutral-based", "split-complementary"],
    typicalPersonalities: ["Trustworthy", "Friendly", "Organic", "Minimal", "Professional"],
    avoidPatterns: [
      "Alarming bright red accents outside genuine error/emergency alerts",
      "Low-contrast pastel text on pale tinted cards (high risk for older or impaired patients)",
    ],
    contextualGuidance:
      "Healthcare users often experience stress or visual fatigue; prioritize generous text contrast (aiming >= 7:1 on body copy) and calm, low-glare surfaces.",
  },
  luxury: {
    id: "luxury",
    label: "Luxury & High-Craft Goods",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Editorial typography, museum-grade negative space & heritage craft conventions",
    confidenceBaseline: 0.85,
    keywords: [
      "atelier", "bespoke", "craftsmanship", "maison", "heritage", "couture",
      "collection", "limited edition", "private", "concierge", "fine", "crafted",
      "artisan", "curated", "flagship", "exclusive", "watch", "jewelry",
    ],
    ctaSignals: ["discover collection", "book private viewing", "explore maison", "inquire"],
    preferredHueRanges: [
      { min: 65, max: 95, rationale: "Champagne gold and warm bronze accents complement photography without competing." },
      { min: 20, max: 48, rationale: "Deep cognac and espresso tones evoke tactile craft materials." },
      { min: 250, max: 280, rationale: "Midnight ink-navy offers an understated alternative to stark black." },
    ],
    chromaEnvelope: { min: 0.02, max: 0.09 },
    lightnessBias: "balanced",
    neutralHue: 75,
    neutralChroma: 0.01,
    recommendedHarmonies: ["neutral-based", "monochromatic", "analogous"],
    typicalPersonalities: ["Luxury", "Elegant", "Minimal", "Editorial", "Premium"],
    avoidPatterns: [
      "High-chroma primary rainbow accents that cheapen product photography",
      "Generic SaaS bright-blue buttons on editorial layouts",
    ],
    contextualGuidance:
      "Luxury digital flagships rely on warm alabaster or deep obsidian neutrals with whisper-quiet chroma, letting photography and typography carry emotional weight.",
  },
  corporate: {
    id: "corporate",
    label: "Corporate & Enterprise Advisory",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "B2B enterprise communication & multi-stakeholder web standards",
    confidenceBaseline: 0.82,
    keywords: [
      "consulting", "advisory", "global", "solutions", "enterprise", "partners",
      "leadership", "investor", "governance", "sustainability", "operations",
      "transformation", "insights", "report", "industries", "careers",
    ],
    ctaSignals: ["contact us", "speak with an expert", "read report", "our services"],
    preferredHueRanges: [
      { min: 225, max: 255, rationale: "Structured slate-blue anchors authority and cross-cultural readability." },
      { min: 195, max: 220, rationale: "Cool steel accents differentiate secondary navigation and insights." },
      { min: 25, max: 45, rationale: "Restrained warm rust/amber draws attention to key reports and CTAs." },
    ],
    chromaEnvelope: { min: 0.05, max: 0.14 },
    lightnessBias: "light",
    neutralHue: 230,
    neutralChroma: 0.008,
    recommendedHarmonies: ["neutral-based", "complementary", "monochromatic"],
    typicalPersonalities: ["Professional", "Trustworthy", "Editorial", "Minimal"],
    avoidPatterns: [
      "Over-saturated decorative backgrounds behind long-form thought leadership",
    ],
    contextualGuidance:
      "Enterprise sites serve diverse stakeholders; emphasize high readability, crisp border separation, and disciplined accent restraint.",
  },
  education: {
    id: "education",
    label: "Education, EdTech & Research",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Academic accessibility, cognitive load & learning platform design patterns",
    confidenceBaseline: 0.83,
    keywords: [
      "learn", "course", "university", "curriculum", "students", "faculty", "research",
      "academy", "degree", "lessons", "tutorial", "classroom", "certification",
      "knowledge", "library", "scholarship", "campus", "enrollment",
    ],
    ctaSignals: ["enroll now", "start learning", "browse courses", "apply today"],
    preferredHueRanges: [
      { min: 235, max: 265, rationale: "Focused academic cobalt supports sustained reading focus." },
      { min: 45, max: 82, rationale: "Warm ochre/amber highlights active learning milestones without eye strain." },
      { min: 155, max: 185, rationale: "Clear teal signals progress and completion states." },
    ],
    chromaEnvelope: { min: 0.07, max: 0.17 },
    lightnessBias: "light",
    neutralHue: 85,
    neutralChroma: 0.009,
    recommendedHarmonies: ["split-complementary", "analogous", "neutral-based"],
    typicalPersonalities: ["Trustworthy", "Friendly", "Editorial", "Modern", "Professional"],
    avoidPatterns: [
      "Harsh pure white #FFFFFF with low-contrast gray body text during long reading sessions",
    ],
    contextualGuidance:
      "Educational platforms benefit from warm paper-like neutral backgrounds that reduce glare alongside vivid-yet-accessible progress and CTA colors.",
  },
  ecommerce: {
    id: "ecommerce",
    label: "E-commerce & Online Retail",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Conversion clarity, product-neutral merchandising & checkout accessibility patterns",
    confidenceBaseline: 0.83,
    keywords: [
      "shop", "cart", "add to cart", "checkout", "shipping", "returns", "bestsellers",
      "price", "discount", "sale", "catalog", "store", "reviews", "in stock", "buy",
      "orders", "wishlist", "collection", "bundle",
    ],
    ctaSignals: ["add to cart", "shop now", "buy now", "view bag", "checkout"],
    preferredHueRanges: [
      { min: 20, max: 50, rationale: "Warm terracotta or amber CTAs create unmistakable purchase affordances." },
      { min: 235, max: 265, rationale: "Dependable navy/indigo keeps checkout flows reassuring and scannable." },
      { min: 145, max: 175, rationale: "Clean emerald reinforces stock availability and trust badges." },
    ],
    chromaEnvelope: { min: 0.06, max: 0.18 },
    lightnessBias: "light",
    neutralHue: 70,
    neutralChroma: 0.007,
    recommendedHarmonies: ["neutral-based", "complementary", "split-complementary"],
    typicalPersonalities: ["Modern", "Friendly", "Bold", "Trustworthy", "Minimal"],
    avoidPatterns: [
      "Tinted page backgrounds that distort how customers perceive product photography colors",
    ],
    contextualGuidance:
      "Merchandising surfaces should stay near-neutral so product photos remain color-accurate, while reserving strong chromatic contrast strictly for pricing, badges, and Add-to-Cart CTAs.",
  },
  fashion: {
    id: "fashion",
    label: "Fashion, Beauty & Apparel",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Editorial lookbook merchandising & seasonal neutral balancing conventions",
    confidenceBaseline: 0.82,
    keywords: [
      "apparel", "wardrobe", "lookbook", "silk", "denim", "tailored", "runway",
      "wear", "sizing", "fit", "skincare", "cosmetics", "fragrance", "drop",
      "season", "garment", "accessories", "shoes",
    ],
    ctaSignals: ["shop the look", "explore drop", "select size", "add to bag"],
    preferredHueRanges: [
      { min: 10, max: 35, rationale: "Warm rosewood, clay, and burgundy complement skin tones and editorial photography." },
      { min: 60, max: 95, rationale: "Stone, sand, and olive-brass neutrals create tactile warmth." },
      { min: 255, max: 285, rationale: "Deep plum-ink elevates eveningwear or modern beauty aesthetics." },
    ],
    chromaEnvelope: { min: 0.03, max: 0.13 },
    lightnessBias: "light",
    neutralHue: 55,
    neutralChroma: 0.01,
    recommendedHarmonies: ["neutral-based", "monochromatic", "analogous"],
    typicalPersonalities: ["Editorial", "Elegant", "Minimal", "Bold", "Luxury"],
    avoidPatterns: [
      "Heavy saturated borders or noisy UI badges obscuring garment imagery",
    ],
    contextualGuidance:
      "Fashion sites thrive on warm stone/bone neutrals and crisp ink typography so seasonal photography dictates the mood.",
  },
  hospitality: {
    id: "hospitality",
    label: "Hospitality, Hotels & Wellness",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Atmospheric editorial booking & tactile sensory design patterns",
    confidenceBaseline: 0.82,
    keywords: [
      "hotel", "resort", "suites", "spa", "stay", "reservations", "dining",
      "sanctuary", "retreat", "check-in", "rooms", "amenities", "concierge",
      "wellness", "lounge", "experience", "book your stay",
    ],
    ctaSignals: ["book a stay", "reserve table", "check availability", "view rooms"],
    preferredHueRanges: [
      { min: 40, max: 75, rationale: "Warm sand, travertine, and muted gold evoke architectural calm." },
      { min: 120, max: 160, rationale: "Olive and eucalyptus greens pair naturally with sanctuary/spa themes." },
      { min: 20, max: 42, rationale: "Terracotta warmth invites action on booking CTAs." },
    ],
    chromaEnvelope: { min: 0.04, max: 0.13 },
    lightnessBias: "light",
    neutralHue: 65,
    neutralChroma: 0.012,
    recommendedHarmonies: ["analogous", "neutral-based", "split-complementary"],
    typicalPersonalities: ["Elegant", "Organic", "Premium", "Friendly", "Editorial"],
    avoidPatterns: [
      "Cold sterile clinical blues that strip warmth from hospitality photography",
    ],
    contextualGuidance:
      "Hospitality brands communicate sensory atmosphere; pair warm architectural neutrals with clear booking button contrast.",
  },
  "real-estate": {
    id: "real-estate",
    label: "Real Estate & Architecture",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Architectural editorial layout & property listing clarity standards",
    confidenceBaseline: 0.82,
    keywords: [
      "property", "properties", "residences", "apartments", "homes", "real estate",
      "architecture", "square feet", "neighborhood", "listings", "floorplan",
      "mortgage", "lease", "brokerage", "interior", "penthouse", "estate",
    ],
    ctaSignals: ["schedule tour", "view listings", "contact agent", "explore floorplans"],
    preferredHueRanges: [
      { min: 145, max: 180, rationale: "Architectural pine/slate-green pairs gracefully with interior photography." },
      { min: 220, max: 250, rationale: "Deep blueprint navy lends credibility to brokerage & financing tools." },
      { min: 45, max: 75, rationale: "Warm brass/stone highlights premium developments." },
    ],
    chromaEnvelope: { min: 0.04, max: 0.13 },
    lightnessBias: "light",
    neutralHue: 70,
    neutralChroma: 0.009,
    recommendedHarmonies: ["neutral-based", "monochromatic", "complementary"],
    typicalPersonalities: ["Premium", "Trustworthy", "Editorial", "Minimal", "Modern"],
    avoidPatterns: [
      "Cluttered multi-color status tags crowding listing cards",
    ],
    contextualGuidance:
      "Property listings combine aspirational photography with dense specs (price, sq ft, map pins); maintain neutral backdrops with sharp metadata contrast.",
  },
  entertainment: {
    id: "entertainment",
    label: "Entertainment, Gaming & Media",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "High-impact dark theater & kinetic media interface conventions",
    confidenceBaseline: 0.81,
    keywords: [
      "stream", "watch", "episodes", "podcast", "music", "gaming", "tickets",
      "festival", "trailer", "studio", "cinema", "artists", "tracks", "live",
      "events", "shows", "creators", "community",
    ],
    ctaSignals: ["watch now", "listen now", "get tickets", "play", "subscribe"],
    preferredHueRanges: [
      { min: 280, max: 345, rationale: "Rich magenta-violet and crimson accents create theatrical contrast on dark surfaces." },
      { min: 190, max: 235, rationale: "Electric cyan-cobalt energizes interactive media controls." },
      { min: 35, max: 65, rationale: "Warm spotlight gold highlights featured releases." },
    ],
    chromaEnvelope: { min: 0.11, max: 0.22 },
    lightnessBias: "dark",
    neutralHue: 265,
    neutralChroma: 0.014,
    recommendedHarmonies: ["triadic", "complementary", "split-complementary"],
    typicalPersonalities: ["Bold", "Creative", "Playful", "Futuristic", "Modern"],
    avoidPatterns: [
      "Uncontrolled neon text on dark grays failing 4.5:1 contrast",
    ],
    contextualGuidance:
      "Media and entertainment platforms benefit from deep theatrical surfaces that make artwork and video thumbnails pop, paired with crisp high-contrast player controls.",
  },
  food: {
    id: "food",
    label: "Food, Beverage & Culinary",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Culinary editorial & appetite-friendly warm neutral systems",
    confidenceBaseline: 0.83,
    keywords: [
      "menu", "kitchen", "ingredients", "coffee", "roast", "bakery", "restaurant",
      "organic", "flavor", "recipe", "delivery", "chef", "craft beer", "wine",
      "tasting", "fresh", "order online", "farm",
    ],
    ctaSignals: ["order now", "view menu", "book a table", "shop beans"],
    preferredHueRanges: [
      { min: 18, max: 48, rationale: "Warm tomato, terracotta, and spice tones complement culinary photography." },
      { min: 115, max: 155, rationale: "Herbaceous greens reinforce freshness and botanical sourcing." },
      { min: 55, max: 85, rationale: "Toasted amber and cream anchor artisan packaging and menus." },
    ],
    chromaEnvelope: { min: 0.07, max: 0.18 },
    lightnessBias: "light",
    neutralHue: 68,
    neutralChroma: 0.014,
    recommendedHarmonies: ["analogous", "split-complementary", "neutral-based"],
    typicalPersonalities: ["Organic", "Friendly", "Bold", "Editorial", "Playful"],
    avoidPatterns: [
      "Cold sterile blue-violet surfaces that clash with natural food photography",
    ],
    contextualGuidance:
      "Culinary brands look strongest on warm cream/linen surfaces with rich espresso ink and appetite-friendly botanical or terracotta accents.",
  },
  travel: {
    id: "travel",
    label: "Travel, Mobility & Destinations",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Wayfinding clarity & itinerary booking UX conventions",
    confidenceBaseline: 0.82,
    keywords: [
      "flights", "itinerary", "destinations", "explore", "adventure", "tours",
      "booking", "passport", "guides", "map", "transit", "airlines", "cruise",
      "expedition", "trips", "travelers",
    ],
    ctaSignals: ["plan trip", "search flights", "explore destinations", "book tour"],
    preferredHueRanges: [
      { min: 195, max: 240, rationale: "Coastal sky and deep ocean blues anchor itinerary and map widgets." },
      { min: 25, max: 55, rationale: "Sunlit coral/ochre signals booking actions and highlights." },
      { min: 145, max: 175, rationale: "Emerald-teal communicates eco-travel and confirmed routes." },
    ],
    chromaEnvelope: { min: 0.08, max: 0.19 },
    lightnessBias: "light",
    neutralHue: 215,
    neutralChroma: 0.008,
    recommendedHarmonies: ["complementary", "split-complementary", "analogous"],
    typicalPersonalities: ["Friendly", "Modern", "Bold", "Organic", "Trustworthy"],
    avoidPatterns: [
      "Low-contrast text overlaid on scenic destination banners without scrims",
    ],
    contextualGuidance:
      "Travel UX blends inspiring photography with dense date/price pickers; keep interactive forms clean and crisp while letting accents guide booking.",
  },
  portfolio: {
    id: "portfolio",
    label: "Creative Portfolio & Design Studio",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Editorial monograph & agency showcase design standards",
    confidenceBaseline: 0.81,
    keywords: [
      "studio", "portfolio", "case studies", "selected work", "designer", "architect",
      "director", "agency", "branding", "typography", "projects", "exhibitions",
      "clients", "awards", "journal", "about me",
    ],
    ctaSignals: ["view case study", "get in touch", "selected work", "start a project"],
    preferredHueRanges: [
      { min: 18, max: 45, rationale: "Gallery vermilion/burnt-orange gives a bold signature mark on monochrome canvases." },
      { min: 240, max: 270, rationale: "Studio ultramarine brings Swiss-grid precision." },
      { min: 85, max: 135, rationale: "Editorial chartreuse/moss creates distinctive contemporary character." },
    ],
    chromaEnvelope: { min: 0.04, max: 0.2 },
    lightnessBias: "balanced",
    neutralHue: 80,
    neutralChroma: 0.008,
    recommendedHarmonies: ["neutral-based", "monochromatic", "complementary"],
    typicalPersonalities: ["Editorial", "Creative", "Minimal", "Bold", "Modern"],
    avoidPatterns: [
      "Over-styled chrome competing with client case-study imagery",
    ],
    contextualGuidance:
      "Portfolios succeed when 85%+ of the canvas is disciplined gallery neutral and a single memorable accent establishes authorial signature.",
  },
  government: {
    id: "government",
    label: "Government, Civic & Public Sector",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "USWDS / GOV.UK public digital service accessibility standards",
    confidenceBaseline: 0.87,
    keywords: [
      "gov", "public", "services", "citizens", "apply", "benefits", "regulations",
      "department", "municipal", "city", "civic", "forms", "tax", "permit",
      "compliance", "transparency", "official", "accessibility",
    ],
    ctaSignals: ["apply online", "find services", "submit form", "check eligibility"],
    preferredHueRanges: [
      { min: 230, max: 255, rationale: "High-legibility civic navy maximizes link/button clarity across all devices." },
      { min: 155, max: 180, rationale: "Clear civic green anchors primary form submission and completion steps." },
      { min: 25, max: 45, rationale: "High-contrast amber/rust supports official advisories when paired with icons." },
    ],
    chromaEnvelope: { min: 0.05, max: 0.14 },
    lightnessBias: "light",
    neutralHue: 225,
    neutralChroma: 0.006,
    recommendedHarmonies: ["neutral-based", "complementary"],
    typicalPersonalities: ["Trustworthy", "Professional", "Minimal"],
    avoidPatterns: [
      "Low-contrast decorative grays or ambiguous button hierarchies",
      "Dark-only themes that hinder printed/form workflows",
    ],
    contextualGuidance:
      "Public-sector platforms require uncompromising WCAG 2.2 AA/AAA legibility, unmistakable link states, and predictable semantic status tokens.",
  },
  general: {
    id: "general",
    label: "General / Multi-Category Web",
    version: KNOWLEDGE_BASE_VERSION,
    provenance: "Balanced perceptual web design defaults",
    confidenceBaseline: 0.65,
    keywords: [],
    ctaSignals: ["learn more", "get started", "contact"],
    preferredHueRanges: [
      { min: 235, max: 265, rationale: "Balanced indigo-blue provides versatile cross-domain legibility." },
      { min: 165, max: 195, rationale: "Teal offers crisp secondary differentiation." },
      { min: 25, max: 48, rationale: "Warm amber-coral delivers clear CTA prominence." },
    ],
    chromaEnvelope: { min: 0.06, max: 0.16 },
    lightnessBias: "balanced",
    neutralHue: 240,
    neutralChroma: 0.008,
    recommendedHarmonies: ["neutral-based", "split-complementary", "analogous"],
    typicalPersonalities: ["Modern", "Minimal", "Trustworthy", "Professional"],
    avoidPatterns: [
      "Unstructured multi-hue accents lacking clear visual hierarchy",
    ],
    contextualGuidance:
      "When domain evidence is mixed or sparse, anchor on clean neutral surfaces with a controlled primary and single high-contrast CTA accent.",
  },
};
