import { cacheKey, cached } from "./cache";
import { ApiServiceError, fetchJson } from "./http";
import type { SearchFilters, SourceSearchResult, UnifiedAd } from "./types";
import { isLikelyDomain } from "./validation";

const SEARCH_ENDPOINT =
  process.env.GOOGLE_ADS_TRANSPARENCY_ENDPOINT || "https://www.searchapi.io/api/v1/search";

interface AdvertiserSearchResponse {
  advertisers?: Array<{
    name?: string;
    id?: string;
    region?: string;
    ads_count?: {
      lower?: number;
      upper?: number;
    };
    is_verified?: boolean;
  }>;
  domains?: Array<{ name?: string }>;
}

interface GoogleAdsResponse {
  search_information?: {
    total_results?: number;
  };
  ad_creatives?: GoogleCreative[];
  pagination?: {
    next_page_token?: string;
  };
}

interface GoogleCreative {
  id?: string;
  target_domain?: string;
  advertiser?: {
    id?: string;
    name?: string;
  };
  first_shown_datetime?: string;
  last_shown_datetime?: string;
  total_days_shown?: number;
  format?: string;
  details_link?: string;
  details_script_link?: string;
}

interface GoogleAdDetailsResponse {
  ad_information?: {
    format?: string;
    topic?: string;
    first_shown_date?: string;
    last_shown_date?: string;
    last_shown_datetime?: string;
    regions?: Array<{
      code?: string;
      name?: string;
      first_shown_date?: string;
      last_shown_date?: string;
    }>;
  };
  variations?: Array<{
    title?: string;
    headline?: string;
    long_headline?: string;
    snippet?: string;
    description?: string;
    displayed_link?: string;
    link?: string;
    domain?: string;
    advertiser?: string;
    call_to_action?: string;
    image?: string;
    logo?: string;
    thumbnail?: string;
    video_link?: string;
    video_id?: string;
    sitelinks?: Array<{ title?: string; snippet?: string }>;
  }>;
}

export async function searchGoogleAds(filters: SearchFilters): Promise<SourceSearchResult> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return {
      source: "google",
      items: [],
      warning: "Google Ads Transparency is not configured. Set GOOGLE_API_KEY on the server."
    };
  }

  const key = cacheKey("google-ads", {
    q: filters.query,
    limit: filters.limit,
    region: filters.region,
    platform: filters.platform,
    format: filters.adFormat,
    page: filters.googlePageToken,
    includeDetails: filters.includeDetails
  });

  try {
    return await cached(key, 5 * 60 * 1000, async () => {
      const targets = await resolveGoogleTargets(filters, apiKey);
      if (!targets.length) {
        return { source: "google" as const, items: [], warning: "No Google advertisers or domains matched this search." };
      }

      const targetLimit = Math.max(1, Math.min(targets.length, 3));
      const perTargetLimit = Math.max(4, Math.ceil(filters.limit / targetLimit));
      const responses = await Promise.all(
        targets.slice(0, targetLimit).map((target) =>
          fetchGoogleAdsForTarget(filters, apiKey, target, perTargetLimit)
        )
      );

      const merged = responses.flatMap((response) => response.items);
      const items = dedupeById(merged).slice(0, filters.limit);
      const nextPageToken = responses.find((response) => response.nextPageToken)?.nextPageToken;
      const totalResults = responses.reduce((total, response) => total + (response.totalResults || 0), 0);

      return {
        source: "google" as const,
        items,
        nextPageToken,
        totalResults
      };
    });
  } catch (error) {
    return {
      source: "google",
      items: [],
      warning: googleErrorMessage(error)
    };
  }
}

async function resolveGoogleTargets(
  filters: SearchFilters,
  apiKey: string
): Promise<Array<{ advertiserId?: string; domain?: string }>> {
  if (isLikelyDomain(filters.query)) {
    return [{ domain: filters.query.toLowerCase() }];
  }

  const url = buildGoogleUrl(apiKey, {
    engine: "google_ads_transparency_center_advertiser_search",
    q: filters.query,
    region: filters.region?.toLowerCase() || "anywhere",
    num_domains: "5"
  });

  const response = await fetchJson<AdvertiserSearchResponse>(
    url,
    { headers: { authorization: `Bearer ${apiKey}` } },
    2
  );

  const advertiserTargets =
    response.advertisers
      ?.filter((advertiser) => advertiser.id)
      .slice(0, 3)
      .map((advertiser) => ({ advertiserId: advertiser.id })) || [];
  const domainTargets =
    response.domains
      ?.filter((domain) => domain.name)
      .slice(0, 2)
      .map((domain) => ({ domain: domain.name })) || [];

  return [...advertiserTargets, ...domainTargets];
}

async function fetchGoogleAdsForTarget(
  filters: SearchFilters,
  apiKey: string,
  target: { advertiserId?: string; domain?: string },
  limit: number
): Promise<SourceSearchResult> {
  const params: Record<string, string | undefined> = {
    engine: "google_ads_transparency_center",
    advertiser_id: target.advertiserId,
    domain: target.domain,
    region: filters.region?.toLowerCase() || "anywhere",
    num: String(Math.min(limit, 100)),
    next_page_token: filters.googlePageToken,
    platform: filters.platform && filters.platform !== "all" ? filters.platform : undefined,
    ad_format: filters.adFormat && filters.adFormat !== "all" ? filters.adFormat : undefined,
    time_period: filters.activeOnly ? "last_30_days" : undefined
  };

  const response = await fetchJson<GoogleAdsResponse>(
    buildGoogleUrl(apiKey, params),
    { headers: { authorization: `Bearer ${apiKey}` } },
    2
  );
  const creatives = response.ad_creatives || [];
  const detailsById =
    filters.includeDetails === false
      ? new Map<string, GoogleAdDetailsResponse>()
      : await fetchDetailsForCreatives(apiKey, creatives.slice(0, Math.min(creatives.length, 8)));

  return {
    source: "google",
    items: creatives.map((creative) => toUnifiedGoogleAd(creative, detailsById.get(creative.id || ""))),
    nextPageToken: response.pagination?.next_page_token,
    totalResults: response.search_information?.total_results
  };
}

async function fetchDetailsForCreatives(
  apiKey: string,
  creatives: GoogleCreative[]
): Promise<Map<string, GoogleAdDetailsResponse>> {
  const pairs = await Promise.all(
    creatives.map(async (creative) => {
      if (!creative.id || !creative.advertiser?.id) return undefined;
      try {
        const url = buildGoogleUrl(apiKey, {
          engine: "google_ads_transparency_center_ad_details",
          advertiser_id: creative.advertiser.id,
          creative_id: creative.id
        });
        const details = await fetchJson<GoogleAdDetailsResponse>(
          url,
          { headers: { authorization: `Bearer ${apiKey}` } },
          1
        );
        return [creative.id, details] as const;
      } catch {
        return undefined;
      }
    })
  );

  return new Map(pairs.filter(Boolean) as Array<readonly [string, GoogleAdDetailsResponse]>);
}

function toUnifiedGoogleAd(creative: GoogleCreative, details?: GoogleAdDetailsResponse): UnifiedAd {
  const variations = details?.variations || [];
  const headlines = unique(
    variations.flatMap((variation) => [
      variation.title,
      variation.headline,
      variation.long_headline,
      ...(variation.sitelinks?.map((sitelink) => sitelink.title) || [])
    ])
  );
  const descriptions = unique(
    variations.flatMap((variation) => [
      variation.description,
      variation.snippet,
      ...(variation.sitelinks?.map((sitelink) => sitelink.snippet) || [])
    ])
  );
  const firstVariation = variations[0];
  const active = !creative.last_shown_datetime || daysSince(creative.last_shown_datetime) <= 35;
  const regions = unique(details?.ad_information?.regions?.map((region) => region.name || region.code) || []);
  const images = unique(variations.flatMap((variation) => [variation.image, variation.logo, variation.thumbnail]));
  const videos = unique(variations.flatMap((variation) => [variation.video_link]));
  const landingPageUrl = firstValidUrl(variations.map((variation) => variation.link));

  return {
    id: `google:${creative.id || crypto.randomUUID()}`,
    source: "google",
    advertiserName: creative.advertiser?.name || firstVariation?.advertiser || "Unknown advertiser",
    advertiserId: creative.advertiser?.id,
    advertiserDomain:
      creative.target_domain || firstVariation?.domain || normalizeDisplayedLink(firstVariation?.displayed_link),
    headline: headlines[0],
    body: descriptions[0],
    descriptions,
    headlines,
    cta: firstVariation?.call_to_action,
    active,
    statusLabel: active ? "Recently active" : "Inactive",
    platforms: inferGooglePlatforms(creative, variations),
    startDate: creative.first_shown_datetime || details?.ad_information?.first_shown_date,
    endDate: creative.last_shown_datetime || details?.ad_information?.last_shown_date,
    durationText: creative.total_days_shown ? `${creative.total_days_shown} days shown` : undefined,
    regions,
    creativeImages: images,
    creativeVideos: videos,
    landingPageUrl,
    snapshotUrl: creative.details_link,
    format: details?.ad_information?.format || creative.format,
    raw: { creative, details }
  };
}

function buildGoogleUrl(apiKey: string, params: Record<string, string | undefined>): URL {
  const url = new URL(SEARCH_ENDPOINT);
  url.searchParams.set("api_key", apiKey);
  Object.entries(params).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  return url;
}

function unique(values: Array<string | undefined>): string[] {
  return Array.from(new Set(values.map((value) => value?.trim()).filter(Boolean) as string[])).slice(0, 12);
}

function dedupeById(items: UnifiedAd[]): UnifiedAd[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function daysSince(date: string): number {
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return Number.POSITIVE_INFINITY;
  return (Date.now() - time) / 86_400_000;
}

function normalizeDisplayedLink(value?: string): string | undefined {
  if (!value) return undefined;
  return value.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
}

function firstValidUrl(values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (!value) continue;
    try {
      return new URL(value).toString();
    } catch {
      continue;
    }
  }
}

function inferGooglePlatforms(creative: GoogleCreative, variations: GoogleAdDetailsResponse["variations"]): string[] {
  const platforms = new Set<string>();
  if (creative.format) platforms.add(`Google ${creative.format}`);
  if (variations?.some((variation) => variation.video_link || variation.video_id)) platforms.add("YouTube");
  if (!platforms.size) platforms.add("Google Ads");
  return Array.from(platforms);
}

function googleErrorMessage(error: unknown): string {
  if (error instanceof ApiServiceError) {
    if (error.status === 429) return "Google Ads Transparency rate limit reached.";
    return `Google Ads Transparency request failed: ${error.message}`;
  }
  return "Google Ads Transparency request failed.";
}
