import { INDUSTRY_KNOWLEDGE_BASE } from "@/lib/knowledge/industries";
import { PERSONALITY_RULES } from "@/lib/knowledge/personalities";
import type {
  BrandIntelligence,
  BrandPersonality,
  EvidenceItem,
  ExtractedWebsiteEvidence,
  IndustryId,
} from "@/types/chroma";

/**
 * Multi-evidence Brand & Industry Classification Engine.
 * Explicitly avoids inferring industry from existing color alone; combines
 * domain, title, headings, CTA copy, DOM structure, and typography evidence.
 */
export function classifyBrandFromEvidence(
  extraction: ExtractedWebsiteEvidence
): BrandIntelligence {
  const { content, structure, visual, hostname } = extraction;

  const combinedCopy = [
    hostname,
    content.title,
    content.metaDescription,
    content.ogSiteName,
    ...content.headings,
    ...content.ctaLabels,
    content.textExcerpt,
  ]
    .join(" ")
    .toLowerCase();

  const observedFacts: EvidenceItem[] = [];
  const inferredHypotheses: EvidenceItem[] = [];

  if (content.title) {
    observedFacts.push({
      claim: `Page title is "${content.title}"`,
      type: "observed_fact",
      source: "HTML <title>",
      confidence: 1,
    });
  }
  if (content.headings.length > 0) {
    observedFacts.push({
      claim: `Primary headings include: ${content.headings.slice(0, 3).map((h) => `"${h}"`).join(", ")}`,
      type: "observed_fact",
      source: "DOM H1–H3",
      confidence: 1,
    });
  }
  if (content.ctaLabels.length > 0) {
    observedFacts.push({
      claim: `Observed calls-to-action: ${content.ctaLabels.slice(0, 5).join(", ")}`,
      type: "observed_fact",
      source: "Interactive buttons/links",
      confidence: 1,
    });
  }
  observedFacts.push({
    claim: `Rendered layout contains ${structure.sectionsCount} sections, ${structure.buttonCount} buttons, ${structure.cardCount} card blocks, and ${structure.formCount} forms on a ${visual.dominantTheme} baseline (${visual.backgroundHex}).`,
    type: "observed_fact",
    source: "DOM & Computed Styles",
    confidence: 1,
  });

  if (visual.fonts.length > 0) {
    observedFacts.push({
      claim: `Typography uses ${visual.fonts.map((f) => `${f.family} (${f.usage})`).slice(0, 3).join(", ")}`,
      type: "observed_fact",
      source: "Computed font-family",
      confidence: 1,
    });
  }

  // Score every industry strictly from copy + structure + typography (not existing colors)
  const scoredIndustries: Array<{
    id: IndustryId;
    label: string;
    score: number;
    evidence: string[];
  }> = [];

  for (const record of Object.values(INDUSTRY_KNOWLEDGE_BASE)) {
    if (record.id === "general") continue;
    let score = 0;
    const evidence: string[] = [];

    for (const kw of record.keywords) {
      const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (regex.test(combinedCopy)) {
        score += 1.4;
        if (evidence.length < 4) evidence.push(`Copy keyword "${kw}"`);
      }
    }

    for (const cta of record.ctaSignals) {
      if (content.ctaLabels.some((label) => label.toLowerCase().includes(cta))) {
        score += 2.2;
        if (evidence.length < 5) evidence.push(`CTA signal "${cta}"`);
      }
    }

    // Structural & typographic corroboration
    if (record.id === "ecommerce" && (structure.cardCount >= 4 || /cart|bag|shop|price/i.test(combinedCopy))) {
      score += 1.5;
      evidence.push("Product-grid / merchandising structure");
    }
    if (record.id === "saas" && structure.formCount >= 1 && /pricing|demo|trial/i.test(combinedCopy)) {
      score += 1.5;
      evidence.push("SaaS conversion/pricing funnel indicators");
    }
    if ((record.id === "luxury" || record.id === "fashion" || record.id === "portfolio") &&
      visual.fonts.some((f) => /serif|garamond|playfair|baskerville|georgia|didot|bodoni/i.test(f.family))) {
      score += 1.6;
      evidence.push("Editorial serif typography pairing");
    }
    if (record.id === "technology" &&
      visual.fonts.some((f) => /mono|jetbrains|fira|consolas|courier|geist\s*mono/i.test(f.family))) {
      score += 1.0;
      evidence.push("Technical monospace/code typography");
    }
    if (record.id === "government" && /\.(gov|mil|edu)(\.|$)/i.test(hostname)) {
      score += 4.0;
      evidence.push(`Official public-sector TLD (${hostname})`);
    }

    if (score > 0) {
      scoredIndustries.push({ id: record.id, label: record.label, score, evidence });
    }
  }

  scoredIndustries.sort((a, b) => b.score - a.score);

  const hasSubstantiveCopy =
    content.headings.length > 0 || content.ctaLabels.length > 0 || content.textExcerpt.trim().length >= 40;
  const top = hasSubstantiveCopy ? scoredIndustries[0] : undefined;
  const totalTopScore = scoredIndustries.slice(0, 3).reduce((sum, s) => sum + s.score, 0) || 1;

  const primaryIndustry = top
    ? {
        id: top.id,
        label: top.label,
        confidence: Math.min(0.95, Math.max(0.38, Number(((top.score / (top.score + 4.5)) * 0.96).toFixed(2)))),
        evidence: top.evidence.length > 0 ? top.evidence : ["Inferred from overall copy context"],
      }
    : {
        id: "general" as IndustryId,
        label: INDUSTRY_KNOWLEDGE_BASE.general.label,
        confidence: 0.42,
        evidence: ["Limited domain-specific keywords extracted; using balanced multi-category baseline"],
      };

  const secondaryIndustries = (hasSubstantiveCopy ? scoredIndustries : [])
    .slice(1, 3)
    .filter((item) => item.score >= Math.max(2.0, (top?.score ?? 0) * 0.45))
    .map((item) => ({
      id: item.id,
      label: item.label,
      confidence: Math.min(0.85, Number(((item.score / totalTopScore) * 0.9).toFixed(2))),
      evidence: item.evidence,
    }));

  const isMixedCategory =
    secondaryIndustries.length > 0 &&
    secondaryIndustries[0].confidence >= 0.25;

  // Classify personalities from copy + layout density + typography
  const personalityScores: Array<{ trait: BrandPersonality; score: number; reason: string }> = [];
  const industryProfile = INDUSTRY_KNOWLEDGE_BASE[primaryIndustry.id];

  for (const rule of Object.values(PERSONALITY_RULES)) {
    let pScore = industryProfile.typicalPersonalities.includes(rule.trait) ? 1.5 : 0;
    const reasons: string[] = [];

    if (pScore > 0) {
      reasons.push(`Common alignment with ${primaryIndustry.label}`);
    }

    for (const kw of rule.keywords) {
      if (combinedCopy.includes(kw)) {
        pScore += 1.2;
        if (reasons.length < 3) reasons.push(`Copy reflects "${kw}"`);
      }
    }

    if (rule.trait === "Minimal" && structure.domNodes < 450 && structure.buttonCount <= 8) {
      pScore += 1.1;
      reasons.push("Low visual clutter & restrained CTA density");
    }
    if (rule.trait === "Editorial" &&
      visual.fonts.some((f) => /serif|editorial|playfair|georgia/i.test(f.family))) {
      pScore += 1.4;
      reasons.push("Editorial serif typographic hierarchy");
    }
    if (rule.trait === "Technical" &&
      (visual.fonts.some((f) => /mono|code/i.test(f.family)) || /api|sdk|docs|cli/i.test(combinedCopy))) {
      pScore += 1.5;
      reasons.push("Developer/technical semantics and font pairing");
    }

    if (pScore > 0.8) {
      personalityScores.push({
        trait: rule.trait,
        score: pScore,
        reason: reasons.join("; "),
      });
    }
  }

  personalityScores.sort((a, b) => b.score - a.score);
  const topPersonalities = personalityScores.slice(0, 4).map((p) => ({
    trait: p.trait,
    confidence: Math.min(0.92, Number((p.score / (p.score + 2.5)).toFixed(2))),
    reason: p.reason,
  }));

  if (topPersonalities.length === 0) {
    topPersonalities.push(
      { trait: "Modern", confidence: 0.6, reason: "Default baseline web positioning" },
      { trait: "Trustworthy", confidence: 0.58, reason: "Standard web legibility baseline" }
    );
  }

  // Business model & audience hypotheses (explicitly labeled as inferences)
  let businessModel = "Informational / Brand Web Presence";
  if (structure.cardCount >= 4 && /price|cart|shop|buy/i.test(combinedCopy)) {
    businessModel = "Direct-to-Consumer / Online Retail Merchandising";
  } else if (/pricing|trial|demo|enterprise|subscription|plan/i.test(combinedCopy)) {
    businessModel = "B2B / Product-Led SaaS Subscription";
  } else if (/book|reserve|appointment|schedule/i.test(combinedCopy)) {
    businessModel = "Service Booking & Appointment Conversion";
  } else if (/case study|agency|portfolio|hire/i.test(combinedCopy)) {
    businessModel = "Agency / Specialist Client Acquisition";
  }

  const audienceMap: Record<IndustryId, string> = {
    saas: "Software buyers, team leads, and product practitioners evaluating workflow ROI",
    technology: "Software engineers, technical architects, and engineering decision-makers",
    finance: "Risk-conscious consumers, CFOs, or institutional financial operators",
    healthcare: "Patients, caregivers, and clinical practitioners seeking clear, low-stress guidance",
    luxury: "Design-discerning buyers valuing provenance, craftsmanship, and visual restraint",
    corporate: "Enterprise executives, procurement teams, and institutional partners",
    education: "Students, educators, and lifelong learners navigating structured curricula",
    ecommerce: "Intent-driven shoppers comparing product quality, pricing, and trust cues",
    fashion: "Style-oriented shoppers evaluating visual lookbooks, fit, and brand identity",
    hospitality: "Travelers and guests seeking atmospheric reassurance before booking",
    "real-estate": "Prospective buyers, tenants, and investors comparing architectural details",
    entertainment: "Audiences seeking immersive media discovery, events, or creator content",
    food: "Diners and culinary shoppers responding to appetite appeal and clear ordering",
    travel: "Travelers planning itineraries, comparing dates, and booking destinations",
    portfolio: "Creative directors, founders, and prospective clients vetting aesthetic craft",
    government: "General public across all age groups and assistive technologies",
    general: "Broad web visitors seeking fast comprehension and trustworthy navigation",
  };

  const targetAudience = audienceMap[primaryIndustry.id];
  const professionalismLevel: BrandIntelligence["professionalismLevel"] =
    /enterprise|compliance|global|audit|institutional/i.test(combinedCopy)
      ? "enterprise"
      : topPersonalities.some((p) => p.trait === "Editorial" || p.trait === "Luxury")
        ? "editorial"
        : primaryIndustry.confidence >= 0.65
          ? "established"
          : "emerging";

  const visualPositioning = `${topPersonalities
    .slice(0, 2)
    .map((p) => p.trait)
    .join(" & ")} ${primaryIndustry.label} positioning`;

  const emotionalTone =
    topPersonalities[0]?.trait === "Playful" || topPersonalities[0]?.trait === "Friendly"
      ? "Approachable, energetic, and welcoming"
      : topPersonalities[0]?.trait === "Luxury" || topPersonalities[0]?.trait === "Editorial"
        ? "Composed, tactile, and understated"
        : topPersonalities[0]?.trait === "Technical" || topPersonalities[0]?.trait === "Futuristic"
          ? "Analytical, precise, and forward-looking"
          : "Credible, clear, and purposeful";

  const userExperienceGoals = [
    "Establish immediate visual hierarchy between primary value proposition and supporting content",
    "Maintain effortless WCAG 2.2 AA readability across headings, body copy, and muted metadata",
    `Direct visitor attention cleanly toward ${content.ctaLabels[0] ? `"${content.ctaLabels[0]}"` : "primary conversion CTAs"}`,
  ];

  const conversionGoals: string[] = [];
  if (content.ctaLabels.length > 0) {
    conversionGoals.push(`Primary conversion path via "${content.ctaLabels[0]}"`);
  }
  if (/pricing|trial|demo|buy|cart|book|subscribe/i.test(combinedCopy)) {
    conversionGoals.push("Self-serve trial, booking, or purchase funnel clarity");
  }
  if (structure.formCount > 0) {
    conversionGoals.push("Lead capture or interactive form completion");
  }
  if (conversionGoals.length === 0) {
    conversionGoals.push("Brand trust, scannable navigation, and content engagement");
  }

  inferredHypotheses.push(
    {
      claim: `Likely industry: ${primaryIndustry.label}${isMixedCategory ? ` (with ${secondaryIndustries.map((s) => s.label).join(", ")} overlap)` : ""}`,
      type: "ai_inference",
      source: primaryIndustry.evidence.join("; "),
      confidence: primaryIndustry.confidence,
    },
    {
      claim: `Target audience hypothesis: ${targetAudience}`,
      type: "ai_inference",
      source: "Business model & copy tone synthesis",
      confidence: Number((primaryIndustry.confidence * 0.9).toFixed(2)),
    },
    {
      claim: `Brand personality profile: ${topPersonalities.map((p) => p.trait).join(", ")}`,
      type: "ai_inference",
      source: "Copy semantics, typography, and layout density",
      confidence: topPersonalities[0]?.confidence ?? 0.6,
    }
  );

  const overallConfidence = Number(
    (
      primaryIndustry.confidence * 0.55 +
      (topPersonalities[0]?.confidence ?? 0.55) * 0.45
    ).toFixed(2)
  );

  const summaryNarrative =
    `Based on observed DOM copy, typography, and structural cues on ${hostname}, this site aligns most closely with ${primaryIndustry.label}` +
    (isMixedCategory ? ` alongside ${secondaryIndustries.map((s) => s.label).join(" and ")}` : "") +
    `. Its inferred positioning is ${visualPositioning.toLowerCase()}, serving ${targetAudience.toLowerCase()}.`;

  return {
    primaryIndustry,
    secondaryIndustries,
    isMixedCategory,
    businessModel,
    targetAudience,
    visualPositioning,
    emotionalTone,
    professionalismLevel,
    userExperienceGoals,
    conversionGoals,
    personalities: topPersonalities,
    overallConfidence,
    reasoningMode: "deterministic-hybrid",
    summaryNarrative,
    observedFacts,
    inferredHypotheses,
  };
}
