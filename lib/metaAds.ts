import { cacheKey, cached } from "./cache";
import { ApiServiceError, fetchJson } from "./http";
import type { SearchFilters, SourceSearchResult, UnifiedAd } from "./types";

const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v20.0";
const META_AD_FIELDS = [
  "id",
  "ad_creation_time",
  "ad_creative_bodies",
  "ad_creative_link_captions",
  "ad_creative_link_descriptions",
  "ad_creative_link_titles",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_snapshot_url",
  "bylines",
  "page_id",
  "page_name",
  "publisher_platforms"
].join(",");

interface MetaAdsArchiveResponse {
  data?: MetaAdRecord[];
  paging?: {
    cursors?: {
      after?: string;
    };
    next?: string;
  };
  error?: {
    message?: string;
    code?: number;
  };
}

interface MetaAdRecord {
  id?: string;
  ad_creation_time?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_captions?: string[];
  ad_creative_link_descriptions?: string[];
  ad_creative_link_titles?: string[];
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  ad_snapshot_url?: string;
  bylines?: string;
  page_id?: string;
  page_name?: string;
  publisher_platforms?: string[];
}

export async function searchMetaAds(filters: SearchFilters): Promise<SourceSearchResult> {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) {
    return {
      source: "meta",
      items: [],
      warning: "Meta Ad Library is not configured. Set META_ACCESS_TOKEN on the server."
    };
  }

  const key = cacheKey("meta-ads", {
    q: filters.query,
    limit: filters.limit,
    region: filters.region,
    activeOnly: filters.activeOnly,
    page: filters.metaPageToken
  });

  try {
    return await cached(key, 5 * 60 * 1000, async () => {
      const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/ads_archive`);
      url.searchParams.set("access_token", token);
      url.searchParams.set("fields", META_AD_FIELDS);
      url.searchParams.set("search_terms", filters.query);
      url.searchParams.set("ad_type", "ALL");
      url.searchParams.set("ad_active_status", filters.activeOnly ? "ACTIVE" : "ALL");
      url.searchParams.set("ad_reached_countries", JSON.stringify([filters.region || "US"]));
      url.searchParams.set("limit", String(Math.min(filters.limit, 25)));

      if (filters.metaPageToken) {
        url.searchParams.set("after", filters.metaPageToken);
      }

      const response = await fetchJson<MetaAdsArchiveResponse>(url, undefined, 2);
      if (response.error?.message) {
        throw new ApiServiceError(response.error.message, 502);
      }

      const items = (response.data || []).map(toUnifiedMetaAd).filter(Boolean) as UnifiedAd[];

      return {
        source: "meta" as const,
        items,
        nextPageToken: response.paging?.cursors?.after
      };
    });
  } catch (error) {
    return {
      source: "meta",
      items: [],
      warning: metaErrorMessage(error)
    };
  }
}

function toUnifiedMetaAd(record: MetaAdRecord): UnifiedAd | undefined {
  if (!record.id) return undefined;

  const titles = compact(record.ad_creative_link_titles);
  const descriptions = compact([
    ...(record.ad_creative_bodies || []),
    ...(record.ad_creative_link_descriptions || []),
    ...(record.ad_creative_link_captions || [])
  ]);
  const endDate = record.ad_delivery_stop_time;
  const active = !endDate || new Date(endDate).getTime() > Date.now();
  const landingPageUrl = firstLikelyUrl(record.ad_creative_link_captions);

  return {
    id: `meta:${record.id}`,
    source: "meta",
    advertiserName: record.page_name || record.bylines || "Unknown advertiser",
    advertiserId: record.page_id,
    advertiserDomain: landingPageUrl ? new URL(landingPageUrl).hostname.replace(/^www\./, "") : undefined,
    headline: titles[0],
    body: descriptions[0],
    descriptions,
    headlines: titles,
    active,
    statusLabel: active ? "Active" : "Inactive",
    platforms: (record.publisher_platforms || []).map(formatMetaPlatform),
    startDate: record.ad_delivery_start_time || record.ad_creation_time,
    endDate,
    regions: [],
    creativeImages: [],
    creativeVideos: [],
    landingPageUrl,
    snapshotUrl: record.ad_snapshot_url,
    format: "Meta archive creative",
    raw: record
  };
}

function compact(values?: Array<string | undefined>): string[] {
  return Array.from(new Set((values || []).map((value) => value?.trim()).filter(Boolean) as string[]));
}

function formatMetaPlatform(platform: string): string {
  return platform
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function firstLikelyUrl(values?: string[]): string | undefined {
  const value = (values || []).find((item) => /^https?:\/\//i.test(item));
  if (!value) return undefined;
  try {
    return new URL(value).toString();
  } catch {
    return undefined;
  }
}

function metaErrorMessage(error: unknown): string {
  if (error instanceof ApiServiceError) {
    if (error.status === 429) return "Meta rate limit reached. Try again after the reset window.";
    return `Meta Ad Library request failed: ${error.message}`;
  }
  return "Meta Ad Library request failed.";
}
