export type AdSource = "meta" | "google";
export type SearchSource = "all" | AdSource;

export type GooglePlatform =
  | "google_play"
  | "google_maps"
  | "google_search"
  | "youtube"
  | "google_shopping";

export type AiTool =
  | "generate_similar_ad"
  | "improve_headline"
  | "rewrite_cta"
  | "generate_10_hooks"
  | "analyze_competitor_strategy"
  | "summarize_marketing_angle"
  | "score_ad";

export interface SearchFilters {
  query: string;
  source: SearchSource;
  limit: number;
  region?: string;
  metaPageToken?: string;
  googlePageToken?: string;
  platform?: GooglePlatform | "all";
  adFormat?: "all" | "text" | "image" | "video";
  activeOnly?: boolean;
  includeDetails?: boolean;
}

export interface UnifiedAd {
  id: string;
  source: AdSource;
  advertiserName: string;
  advertiserId?: string;
  advertiserDomain?: string;
  headline?: string;
  body?: string;
  descriptions: string[];
  headlines: string[];
  cta?: string;
  active: boolean;
  statusLabel: string;
  platforms: string[];
  startDate?: string;
  endDate?: string;
  durationText?: string;
  regions: string[];
  creativeImages: string[];
  creativeVideos: string[];
  landingPageUrl?: string;
  snapshotUrl?: string;
  format?: string;
  raw: unknown;
}

export interface SourceSearchResult {
  source: AdSource;
  items: UnifiedAd[];
  nextPageToken?: string;
  totalResults?: number;
  warning?: string;
}

export interface UnifiedSearchResponse {
  items: UnifiedAd[];
  sources: SourceSearchResult[];
  nextPageTokens: {
    meta?: string;
    google?: string;
  };
  warnings: string[];
}

export interface ApiErrorBody {
  error: string;
  details?: string[];
}

export interface AiScore {
  urgency: number;
  cta: number;
  conversion: number;
  clarity: number;
  viralPotential: number;
}

export interface AiAnalysis {
  summary: string;
  emotionalTriggers: string[];
  urgencyScore: number;
  ctaScore: number;
  conversionScore: number;
  funnelStage: "awareness" | "consideration" | "conversion" | "retention";
  audienceSophistication: "low" | "medium" | "high" | "expert";
  adAngleClassification: string;
  audienceIntent: string;
  recommendations: string[];
  hooks?: string[];
  rewrittenHeadline?: string | null;
  rewrittenCta?: string | null;
  generatedAd?: {
    headline: string;
    body: string;
    cta: string;
  } | null;
  competitorStrategy?: string | null;
  marketingAngle?: string | null;
  scores?: AiScore;
}

export interface AiToolRequest {
  tool: AiTool;
  ad: Pick<
    UnifiedAd,
    | "source"
    | "advertiserName"
    | "headline"
    | "body"
    | "descriptions"
    | "headlines"
    | "cta"
    | "platforms"
    | "landingPageUrl"
  >;
  context?: string;
}
