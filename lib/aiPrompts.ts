import type { AiTool, UnifiedAd } from "./types";

export const AI_ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    emotionalTriggers: { type: "array", items: { type: "string" } },
    urgencyScore: { type: "number", minimum: 0, maximum: 100 },
    ctaScore: { type: "number", minimum: 0, maximum: 100 },
    conversionScore: { type: "number", minimum: 0, maximum: 100 },
    funnelStage: { type: "string", enum: ["awareness", "consideration", "conversion", "retention"] },
    audienceSophistication: { type: "string", enum: ["low", "medium", "high", "expert"] },
    adAngleClassification: { type: "string" },
    audienceIntent: { type: "string" },
    recommendations: { type: "array", items: { type: "string" } },
    hooks: { type: "array", items: { type: "string" } },
    rewrittenHeadline: { type: ["string", "null"] },
    rewrittenCta: { type: ["string", "null"] },
    generatedAd: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        headline: { type: "string" },
        body: { type: "string" },
        cta: { type: "string" }
      },
      required: ["headline", "body", "cta"]
    },
    competitorStrategy: { type: ["string", "null"] },
    marketingAngle: { type: ["string", "null"] },
    scores: {
      type: "object",
      additionalProperties: false,
      properties: {
        urgency: { type: "number", minimum: 0, maximum: 100 },
        cta: { type: "number", minimum: 0, maximum: 100 },
        conversion: { type: "number", minimum: 0, maximum: 100 },
        clarity: { type: "number", minimum: 0, maximum: 100 },
        viralPotential: { type: "number", minimum: 0, maximum: 100 }
      },
      required: ["urgency", "cta", "conversion", "clarity", "viralPotential"]
    }
  },
  required: [
    "summary",
    "emotionalTriggers",
    "urgencyScore",
    "ctaScore",
    "conversionScore",
    "funnelStage",
    "audienceSophistication",
    "adAngleClassification",
    "audienceIntent",
    "recommendations",
    "hooks",
    "rewrittenHeadline",
    "rewrittenCta",
    "generatedAd",
    "competitorStrategy",
    "marketingAngle",
    "scores"
  ]
} as const;

const TOOL_INSTRUCTIONS: Record<AiTool, string> = {
  generate_similar_ad:
    "Generate a fresh ad that keeps the strategic angle but avoids copying phrasing. Return the generatedAd field with a concise headline, body, and CTA.",
  improve_headline:
    "Improve the strongest existing headline for direct response performance. Return rewrittenHeadline and explain why it is stronger in recommendations.",
  rewrite_cta:
    "Rewrite the call to action to increase specificity, urgency, and intent alignment. Return rewrittenCta.",
  generate_10_hooks:
    "Generate exactly 10 scroll-stopping hooks using different emotional triggers. Return them in hooks.",
  analyze_competitor_strategy:
    "Analyze the competitor's likely acquisition strategy, funnel stage, positioning, and offer mechanics. Return competitorStrategy.",
  summarize_marketing_angle:
    "Summarize the core marketing angle, promise, proof, mechanism, and objection handling. Return marketingAngle.",
  score_ad:
    "Score the ad for urgency, CTA strength, conversion intent, clarity, and viral potential. Return scores and concise recommendations."
};

export function buildAiMessages(tool: AiTool, ad: Partial<UnifiedAd>, context?: string) {
  return [
    {
      role: "system",
      content:
        "You are a senior direct-response marketing strategist and conversion copywriter. Analyze ads with practical rigor: identify buyer psychology, emotional selling triggers, funnel intent, direct response mechanics, offer clarity, CTA friction, and likely conversion impact. Keep all outputs concise, production-ready, and structured for UI display. Do not mention that you are an AI model."
    },
    {
      role: "user",
      content: [
        `Task: ${TOOL_INSTRUCTIONS[tool]}`,
        "Ad data:",
        JSON.stringify(
          {
            source: ad.source,
            advertiserName: ad.advertiserName,
            headline: ad.headline,
            headlines: ad.headlines,
            body: ad.body,
            descriptions: ad.descriptions,
            cta: ad.cta,
            platforms: ad.platforms,
            landingPageUrl: ad.landingPageUrl
          },
          null,
          2
        ),
        context ? `Additional context: ${context}` : "",
        "Return only JSON matching the provided schema. Scores must be 0-100."
      ]
        .filter(Boolean)
        .join("\n\n")
    }
  ];
}
