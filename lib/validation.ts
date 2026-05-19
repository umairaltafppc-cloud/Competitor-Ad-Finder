import type { AiTool, GooglePlatform, SearchFilters, SearchSource } from "./types";

const SOURCES = new Set<SearchSource>(["all", "meta", "google"]);
const GOOGLE_PLATFORMS = new Set<GooglePlatform | "all">([
  "all",
  "google_play",
  "google_maps",
  "google_search",
  "youtube",
  "google_shopping"
]);
const AD_FORMATS = new Set(["all", "text", "image", "video"]);
const AI_TOOLS = new Set<AiTool>([
  "generate_similar_ad",
  "improve_headline",
  "rewrite_cta",
  "generate_10_hooks",
  "analyze_competitor_strategy",
  "summarize_marketing_angle",
  "score_ad"
]);

export class ValidationError extends Error {
  constructor(public readonly details: string[]) {
    super("Invalid request");
  }
}

export function sanitizeText(value: unknown, maxLength = 240): string {
  if (typeof value !== "string") return "";

  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function parseBoolean(value: string | null): boolean | undefined {
  if (value === null || value === "") return undefined;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export function parseSearchFilters(params: URLSearchParams): SearchFilters {
  const details: string[] = [];
  const query = sanitizeText(params.get("query"), 160);
  const source = (params.get("source") || "all") as SearchSource;
  const platform = (params.get("platform") || "all") as GooglePlatform | "all";
  const adFormat = (params.get("adFormat") || "all") as SearchFilters["adFormat"];
  const limit = Math.min(Math.max(Number(params.get("limit") || 18), 1), 40);
  const includeDetails = parseBoolean(params.get("includeDetails")) ?? true;

  if (query.length < 2) {
    details.push("Search query must be at least 2 characters.");
  }
  if (!SOURCES.has(source)) {
    details.push("Source must be one of: all, meta, google.");
  }
  if (!GOOGLE_PLATFORMS.has(platform)) {
    details.push("Unsupported Google platform filter.");
  }
  if (!AD_FORMATS.has(adFormat || "all")) {
    details.push("Unsupported ad format filter.");
  }

  const region = sanitizeText(params.get("region"), 12).toUpperCase();

  if (details.length) {
    throw new ValidationError(details);
  }

  return {
    query,
    source,
    limit,
    region: region || undefined,
    metaPageToken: sanitizeText(params.get("metaPageToken"), 200) || undefined,
    googlePageToken: sanitizeText(params.get("googlePageToken"), 500) || undefined,
    platform,
    adFormat,
    activeOnly: parseBoolean(params.get("activeOnly")),
    includeDetails
  };
}

export function parseAiTool(value: unknown): AiTool {
  if (typeof value !== "string" || !AI_TOOLS.has(value as AiTool)) {
    throw new ValidationError(["Unsupported AI tool."]);
  }
  return value as AiTool;
}

export function isLikelyDomain(query: string): boolean {
  return /^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(query.trim());
}

export function safeArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => sanitizeText(item, 500))
    .filter(Boolean)
    .slice(0, 12);
}
