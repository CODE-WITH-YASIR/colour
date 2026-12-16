export type HarmonyType =
  | "complementary"
  | "analogous"
  | "triadic"
  | "split-complementary"
  | "tetradic"
  | "monochromatic"
  | "neutral-based"
  | "custom";

export type IndustryId =
  | "luxury"
  | "corporate"
  | "technology"
  | "saas"
  | "finance"
  | "healthcare"
  | "education"
  | "ecommerce"
  | "fashion"
  | "hospitality"
  | "real-estate"
  | "entertainment"
  | "food"
  | "travel"
  | "portfolio"
  | "government"
  | "general";

export type BrandPersonality =
  | "Minimal"
  | "Elegant"
  | "Premium"
  | "Luxury"
  | "Modern"
  | "Futuristic"
  | "Trustworthy"
  | "Professional"
  | "Creative"
  | "Bold"
  | "Playful"
  | "Organic"
  | "Editorial"
  | "Technical"
  | "Friendly";

export interface RGBColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

export interface HSLColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface LABColor {
  l: number; // 0-100
  a: number;
  b: number;
}

export interface OKLABColor {
  l: number; // 0-1
  a: number;
  b: number;
}

export interface OKLCHColor {
  l: number; // 0-1
  c: number; // 0-~0.37
  h: number; // 0-360
}

export interface ColorCoordinates {
  hex: string;
  rgb: RGBColor;
  hsl: HSLColor;
  lab: LABColor;
  oklab: OKLABColor;
  oklch: OKLCHColor;
  inSrgbGamut: boolean;
}

export type SemanticRoleKey =
  | "primary"
  | "secondary"
  | "accent"
  | "background"
  | "surface"
  | "elevatedSurface"
  | "headingText"
  | "bodyText"
  | "mutedText"
  | "border"
  | "cta"
  | "ctaHover"
  | "ctaText"
  | "focusRing"
  | "success"
  | "warning"
  | "error"
  | "disabledBg"
  | "disabledText";

export type SemanticTokenSet = Record<SemanticRoleKey, ColorCoordinates>;

export type ScaleStep =
  | "50"
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900"
  | "950";

export type TonalScale = Record<ScaleStep, string>;

export interface PaletteScales {
  primary: TonalScale;
  secondary: TonalScale;
  accent: TonalScale;
  neutral: TonalScale;
}

export interface ContrastCheckItem {
  id: string;
  label: string;
  foregroundRole: SemanticRoleKey | "primaryOnBg";
  backgroundRole: SemanticRoleKey;
  foregroundHex: string;
  backgroundHex: string;
  ratio: number;
  requiredRatio: number;
  standard: "WCAG 2.2 AA Normal (4.5:1)" | "WCAG 2.2 AA Large (3:1)" | "WCAG 2.2 AA UI/Focus (3:1)";
  passed: boolean;
  aaaPassed: boolean;
  suggestedFixHex?: string;
  suggestedRatio?: number;
}

export interface CvdPairWarning {
  pair: string;
  deficiency: "Protanopia" | "Deuteranopia" | "Tritanopia";
  deltaE: number;
  message: string;
}

export interface AccessibilityReport {
  overallPass: boolean;
  criticalFailures: number;
  aaPassCount: number;
  totalChecks: number;
  checks: ContrastCheckItem[];
  colorOnlyWarnings: string[];
  cvdWarnings: CvdPairWarning[];
  focusRingValid: boolean;
  summary: string;
}

export interface ScoringWeights {
  brandRelevance: number;
  industrySuitability: number;
  audienceAlignment: number;
  colorHarmony: number;
  perceptualBalance: number;
  visualHierarchy: number;
  textReadability: number;
  accessibility: number;
  originality: number;
  designConsistency: number;
}

export interface PaletteScores {
  brandRelevance: number;
  industrySuitability: number;
  audienceAlignment: number;
  colorHarmony: number;
  perceptualBalance: number;
  visualHierarchy: number;
  textReadability: number;
  accessibility: number;
  originality: number;
  designConsistency: number;
  overallScore: number;
  accessibilityGatePassed: boolean;
  rankingExplanation: string;
  heuristicDisclaimer: string;
}

export interface RecommendedPalette {
  id: string;
  name: string;
  direction: string;
  harmony: HarmonyType;
  themePolarity: "light" | "dark";
  rationale: string;
  recommendedUsage: Record<string, string>;
  advantages: string[];
  drawbacks: string[];
  suitabilityExplanation: string;
  tokens: SemanticTokenSet;
  counterpartTokens: SemanticTokenSet;
  scales: PaletteScales;
  accessibility: AccessibilityReport;
  counterpartAccessibility: AccessibilityReport;
  scores: PaletteScores;
  rank: number;
  lockedRoles: SemanticRoleKey[];
  liked?: boolean;
  rejected?: boolean;
}

export interface ExtractedColorSample {
  hex: string;
  count: number;
  percentage: number;
  sources: Array<"background" | "text" | "border" | "cta" | "accent" | "css-var" | "screenshot">;
  inferredRole: "background" | "surface" | "text" | "primary" | "accent" | "border" | "image-tone";
  oklch: OKLCHColor;
}

export interface ExtractedWebsiteEvidence {
  url: string;
  finalUrl: string;
  hostname: string;
  analyzedAt: string;
  status: "success" | "partial" | "blocked" | "auth_required" | "timeout" | "error";
  statusMessage: string;
  captureMethod: "playwright-browser" | "http-fallback" | "demo-fixture";
  structure: {
    domNodes: number;
    sectionsCount: number;
    hasHeader: boolean;
    hasNav: boolean;
    hasHero: boolean;
    hasFooter: boolean;
    navLinksCount: number;
    buttonCount: number;
    formCount: number;
    cardCount: number;
    imageCount: number;
    svgCount: number;
    responsiveViewportChecked: boolean;
    mobileOverflowDetected: boolean;
  };
  content: {
    title: string;
    metaDescription: string;
    ogSiteName: string;
    headings: string[];
    ctaLabels: string[];
    textExcerpt: string;
    language: string;
  };
  visual: {
    dominantTheme: "light" | "dark" | "mixed";
    backgroundHex: string;
    surfaceHex: string;
    primaryTextHex: string;
    accentHexes: string[];
    extractedColors: ExtractedColorSample[];
    screenshotColors: ExtractedColorSample[];
    gradients: string[];
    borders: string[];
    shadowsCount: number;
    fonts: Array<{ family: string; usage: "heading" | "body" | "mono"; sampleSizePx: number }>;
    cssVariables: Record<string, string>;
    stylesheetsCount: number;
    logoUrl?: string;
    desktopScreenshotDataUrl?: string;
    mobileScreenshotDataUrl?: string;
  };
}

export interface VisualAudit {
  strengths: string[];
  weaknesses: string[];
  existingContrastIssues: Array<{
    context: string;
    foregroundHex: string;
    backgroundHex: string;
    ratio: number;
    required: number;
  }>;
  distinctHueCount: number;
  averageChroma: number;
  neutralProportion: number;
  warmCoolBalance: "warm" | "cool" | "balanced" | "achromatic";
  consistencyScore: number;
}

export interface EvidenceItem {
  claim: string;
  type: "observed_fact" | "ai_inference";
  source: string;
  confidence: number; // 0-1
}

export interface BrandIntelligence {
  primaryIndustry: { id: IndustryId; label: string; confidence: number; evidence: string[] };
  secondaryIndustries: Array<{ id: IndustryId; label: string; confidence: number; evidence: string[] }>;
  isMixedCategory: boolean;
  businessModel: string;
  targetAudience: string;
  visualPositioning: string;
  emotionalTone: string;
  professionalismLevel: "emerging" | "established" | "enterprise" | "editorial";
  userExperienceGoals: string[];
  personalities: Array<{ trait: BrandPersonality; confidence: number; reason: string }>;
  overallConfidence: number;
  reasoningMode: "deterministic-hybrid" | "multimodal-llm";
  summaryNarrative: string;
  observedFacts: EvidenceItem[];
  inferredHypotheses: EvidenceItem[];
}

export interface RecolorPreviewBundle {
  available: boolean;
  fidelity: "exact" | "high" | "approximate" | "unavailable";
  fidelityReason: string;
  sanitizedHtml: string;
  mappedTokenCount: number;
  totalExtractedColors: number;
  sourceColorMap: {
    backgrounds: string[];
    surfaces: string[];
    texts: string[];
    mutedTexts: string[];
    borders: string[];
    primaries: string[];
    accents: string[];
  };
}

export interface WebsiteAnalysisResult {
  id: string;
  url: string;
  createdAt: string;
  extraction: ExtractedWebsiteEvidence;
  audit: VisualAudit;
  brand: BrandIntelligence;
  palettes: RecommendedPalette[];
  selectedPaletteId: string;
  recolorPreview: RecolorPreviewBundle;
}

export interface AnalysisProgressEvent {
  stage: "security" | "browser" | "extraction" | "intelligence" | "palettes" | "accessibility" | "preview" | "complete" | "error";
  progress: number;
  label: string;
  detail: string;
}

export interface UserSettings {
  reasoningMode: "auto" | "deterministic-hybrid";
  preferredWeights: ScoringWeights;
  defaultThemePolarity: "auto" | "light" | "dark";
  enforceStrictWcagAA: boolean;
}

export interface FeedbackEvent {
  id: string;
  analysisId: string;
  paletteId: string;
  signal: "like" | "reject" | "select" | "save" | "lock" | "edit";
  harmony?: HarmonyType;
  primaryHue?: number;
  timestamp: string;
}
