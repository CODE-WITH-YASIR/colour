import type { AnimationMetadata } from "@/lib/capture/animation-extractor";
import type { CaptureResultContract } from "@/lib/capture/capture-contract";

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

export type ColorFamily =
  | "Red"
  | "Coral"
  | "Orange"
  | "Amber"
  | "Yellow"
  | "Chartreuse"
  | "Green"
  | "Teal"
  | "Cyan"
  | "Blue"
  | "Indigo"
  | "Violet"
  | "Magenta"
  | "Pink"
  | "Neutral";

export interface RGBColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

export interface RGBAColor extends RGBColor {
  a: number; // 0-1
}

export interface HSLColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface HSVColor {
  h: number; // 0-360
  s: number; // 0-100
  v: number; // 0-100
}

export interface LABColor {
  l: number; // 0-100
  a: number;
  b: number;
}

export interface LCHColor {
  l: number; // 0-100
  c: number;
  h: number; // 0-360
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
  hex8?: string;
  alpha?: number;
  rgb: RGBColor;
  rgba?: RGBAColor;
  hsl: HSLColor;
  hsv?: HSVColor;
  lab: LABColor;
  lch?: LCHColor;
  oklab: OKLABColor;
  oklch: OKLCHColor;
  inSrgbGamut: boolean;
  family?: ColorFamily;
  temperature?: "warm" | "cool" | "neutral";
  closestName?: string;
}

export interface ColourDnaResult {
  seed: ColorCoordinates;
  variations: {
    extremelyLight: ColorCoordinates[];
    softPastel: ColorCoordinates[];
    neutral: ColorCoordinates[];
    original: ColorCoordinates[];
    rich: ColorCoordinates[];
    deep: ColorCoordinates[];
    extremelyDark: ColorCoordinates[];
    muted: ColorCoordinates[];
    vibrant: ColorCoordinates[];
    warmShifted: ColorCoordinates[];
    coolShifted: ColorCoordinates[];
  };
  harmonies: {
    complementary: ColorCoordinates[];
    analogous: ColorCoordinates[];
    splitComplementary: ColorCoordinates[];
    triadic: ColorCoordinates[];
    tetradic: ColorCoordinates[];
    monochromatic: ColorCoordinates[];
  };
  accessibleTextPairings: Array<{
    text: ColorCoordinates;
    role: string;
    ratio: number;
    level: "AAA" | "AA";
  }>;
  suitableSurfaces: Array<{
    surface: ColorCoordinates;
    contrastWithSeed: number;
    usage: string;
  }>;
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
  componentCompatibility?: number;
  originality: number;
  visualDistinction?: number;
  themeAdaptability?: number;
  responsiveReadability?: number;
  chartSuitability?: number;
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
  componentCompatibility?: number;
  originality: number;
  visualDistinction?: number;
  themeAdaptability?: number;
  responsiveReadability?: number;
  chartSuitability?: number;
  designConsistency: number;
  overallScore: number;
  accessibilityGatePassed: boolean;
  rankingExplanation: string;
  heuristicDisclaimer: string;
}

export interface DesignReasoningDetail {
  whySuitsWebsite: string;
  targetAudience: string;
  preservedBrandTraits: string[];
  visualProblemsSolved: string[];
  accentSelectionReason: string;
  backgroundSurfaceHarmony: string;
  accessibilityImprovements: string[];
}

export interface ExtendedDirectionTokens {
  complexityTier: "minimal" | "standard" | "complex-app";
  charts: string[];
  gradients: Array<{ name: string; css: string }>;
  componentTokens: Record<string, string>;
  secondaryBackground?: string;
  inputBackground?: string;
  secondaryButtonBg?: string;
  secondaryButtonText?: string;
  linkColor?: string;
  infoColor?: string;
  selectionBg?: string;
  activeStateBg?: string;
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
  designReasoning?: DesignReasoningDetail;
  extendedTokens?: ExtendedDirectionTokens;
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
  sources: Array<"background" | "text" | "border" | "cta" | "accent" | "css-var" | "screenshot" | "svg" | "logo">;
  inferredRole: "background" | "surface" | "text" | "primary" | "accent" | "border" | "image-tone" | "logo-brand";
  oklch: OKLCHColor;
}

export type ElementCategory =
  | "Website"
  | "Announcement"
  | "Header"
  | "Navigation"
  | "Search"
  | "Categories"
  | "Hero"
  | "Products"
  | "Pricing"
  | "Ratings"
  | "Cart"
  | "Typography"
  | "Buttons"
  | "Links"
  | "Cards"
  | "Sections"
  | "Forms"
  | "Images"
  | "Footer"
  | "Charts"
  | "Backgrounds"
  | "Borders"
  | "States";

export interface DiscoveredElementProperties {
  background?: string;
  text?: string;
  border?: string;
  hover?: string;
  active?: string;
  focus?: string;
  disabled?: string;
  borderRadius?: string;
  opacity?: number;
  gradient?: string;
  svgFill?: string;
  svgStroke?: string;
}

export interface DiscoveredElementNode {
  id: string;
  category: ElementCategory;
  label: string;
  selector: string;
  tagName: string;
  properties: DiscoveredElementProperties;
  children?: DiscoveredElementNode[];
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
    chartCount?: number;
    ecommerce?: {
      hasAnnouncementBar: boolean;
      searchBarCount: number;
      productCardCount: number;
      priceCount: number;
      ratingCount: number;
      discountBadgeCount: number;
      addToCartCount: number;
    };
    responsiveViewportChecked: boolean;
    mobileOverflowDetected: boolean;
  };
  content: {
    title: string;
    metaDescription: string;
    ogSiteName: string;
    headings: string[];
    ctaLabels: string[];
    navLinks?: Array<{ label: string; href: string }>;
    cardSnippets?: Array<{ title: string; body: string }>;
    imageUrls?: string[];
    footerText?: string;
    textExcerpt: string;
    language: string;
    conversionGoals?: string[];
  };
  visual: {
    dominantTheme: "light" | "dark" | "mixed";
    backgroundHex: string;
    surfaceHex: string;
    primaryTextHex: string;
    accentHexes: string[];
    extractedColors: ExtractedColorSample[];
    screenshotColors: ExtractedColorSample[];
    uiDesignColors?: ExtractedColorSample[];
    imageDominantColors?: ExtractedColorSample[];
    logoColors?: ExtractedColorSample[];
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
  technical?: {
    svgColors: Array<{ hex: string; kind: "fill" | "stroke"; count: number }>;
    repeatedPatterns: string[];
    breakpoints: string[];
    animations?: AnimationMetadata;
  };
  captureResult?: CaptureResultContract;
  elementTree?: DiscoveredElementNode[];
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
  duplicatedColors?: Array<{ hexA: string; hexB: string; deltaE: number }>;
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
  conversionGoals?: string[];
  personalities: Array<{ trait: BrandPersonality; confidence: number; reason: string }>;
  overallConfidence: number;
  reasoningMode: "deterministic-hybrid" | "multimodal-llm";
  summaryNarrative: string;
  observedFacts: EvidenceItem[];
  inferredHypotheses: EvidenceItem[];
}

export interface RecolorPreviewBundle {
  available: boolean;
  reconstructed?: boolean;
  usableElementCount?: number;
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

export interface ElementStyleProps {
  background?: string;
  text?: string;
  border?: string;
  hover?: string;
  active?: string;
  focus?: string;
  disabled?: string;
  borderRadius?: string;
  opacity?: number;
  gradient?: string;
  svgFill?: string;
  svgStroke?: string;
  // Typography & Copy
  textContent?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  textDecoration?: "none" | "underline" | "line-through";
  // Layout & Spacing
  width?: string;
  height?: string;
  padding?: string;
  margin?: string;
  gap?: string;
  display?: string;
  justifyContent?: string;
  alignItems?: string;
  position?: "static" | "relative" | "sticky";
  // Appearance, Effects & Media
  boxShadow?: string;
  filter?: string;
  imageSrc?: string;
  objectFit?: "cover" | "contain" | "fill";
  backdropOverlay?: string;
  // Animation & Motion
  transitionDuration?: string;
  transitionTiming?: string;
  animationDuration?: string;
  animationDelay?: string;
}

export interface ElementOverride extends ElementStyleProps {
  elementId: string;
  selector: string;
  label: string;
  locked?: boolean;
  hidden?: boolean;
  tablet?: ElementStyleProps;
  mobile?: ElementStyleProps;
}

export interface CustomTokenEntry {
  id: string;
  name: string;
  group: string;
  hex: string;
  locked?: boolean;
  description?: string;
}

export interface EditHistoryEntry {
  id: string;
  timestamp: string;
  targetType: "element" | "token" | "theme" | "snapshot";
  targetId: string;
  targetLabel: string;
  property: string;
  previousValue: string;
  newValue: string;
}

export interface DesignSnapshot {
  id: string;
  name: string;
  createdAt: string;
  selectedDirectionId: string;
  themePolarity: "light" | "dark";
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  elementOverrides: Record<string, ElementOverride>;
}

export interface WorkspaceProject {
  id: string;
  url: string;
  hostname: string;
  createdAt: string;
  updatedAt: string;
  analysis: WebsiteAnalysisResult;
  selectedDirectionId: string;
  themePolarity: "light" | "dark";
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  elementOverrides: Record<string, ElementOverride>;
  history: EditHistoryEntry[];
  snapshots: DesignSnapshot[];
  recentColors: string[];
  favoriteColors: string[];
}

export type InputSourceKind =
  | "website"
  | "github"
  | "zip"
  | "image"
  | "svg"
  | "pdf"
  | "code"
  | "document"
  | "combined";

export interface AnalysisManifest {
  sourcesAnalyzed: Array<{ kind: string; name: string; details: string }>;
  skippedFiles: Array<{ path: string; reason: string }>;
  unsupportedFormats: Array<{ name: string; explanation: string }>;
  limitations: string[];
  totalFilesInspected: number;
}

export interface RepositoryContext {
  sourceLabel: string;
  repoUrl?: string;
  framework: string;
  language: string;
  stylingApproach: string;
  pagesAndRoutes: string[];
  componentNames: string[];
  designSystemFiles: string[];
  dependencies: string[];
  tailwindColors: Record<string, string>;
  themesDetected: string[];
  filesLikelyToModify: string[];
}

export type CaptureLifecycleState =
  | "QUEUED"
  | "CAPTURING"
  | "FULL_BROWSER_CAPTURE"
  | "STATIC_HTTP_CAPTURE"
  | "PARTIAL_RECONSTRUCTION"
  | "READY"
  | "FAILED"
  | "CANCELLED";

export type CaptureStrategy =
  | "cloudflare-browser-run"
  | "browserless"
  | "primary-browser-service"
  | "secondary-browser-service"
  | "local-playwright"
  | "static-http"
  | "partial-reconstruction"
  | "visual-reconstruction"
  | "none";

export interface CaptureQualityDimensions {
  browserRenderingCompleted: boolean;
  domExtractionCompleted: boolean;
  cssExtractionCompleted: boolean;
  screenshotCaptured: boolean;
  assetCoverage: number;
  elementMappingCoverage: number;
  responsiveCaptureCoverage: boolean;
}

export interface CaptureTelemetry {
  jobId: string;
  strategyUsed: CaptureStrategy;
  providerLabel: string;
  lifecycleState: CaptureLifecycleState;
  navigationOutcome: string;
  failureCategory?: "blocked" | "auth_required" | "timeout" | "dns" | "network" | "empty" | "ssrf" | "provider_unavailable";
  renderDurationMs: number;
  extractionDurationMs: number;
  reconstructionDurationMs: number;
  queueDelayMs: number;
  retryCount: number;
  cacheHit: boolean;
  quality: CaptureQualityDimensions;
  limitations: string[];
}

export interface WebsiteAnalysisResult {
  id: string;
  url: string;
  createdAt: string;
  inputKind?: InputSourceKind;
  manifest?: AnalysisManifest;
  repositoryContext?: RepositoryContext;
  extraction: ExtractedWebsiteEvidence;
  audit: VisualAudit;
  brand: BrandIntelligence;
  palettes: RecommendedPalette[];
  alternativePalettes?: RecommendedPalette[];
  selectedPaletteId: string;
  recolorPreview: RecolorPreviewBundle;
  capture?: CaptureTelemetry;
  captureResult?: CaptureResultContract;
}

export interface AnalysisProgressEvent {
  stage: "security" | "browser" | "extraction" | "intelligence" | "palettes" | "accessibility" | "preview" | "complete" | "error";
  progress: number;
  label: string;
  detail: string;
}

export interface UserSettings {
  reasoningMode?: "auto" | "deterministic-hybrid";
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
