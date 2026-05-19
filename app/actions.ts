"use server";

import { searchGoogleAds } from "@/lib/googleAds";
import { searchMetaAds } from "@/lib/metaAds";
import { runAiTool } from "@/lib/openai";
import type { AiToolRequest, SearchFilters, UnifiedSearchResponse } from "@/lib/types";

export async function searchAdsAction(filters: SearchFilters): Promise<UnifiedSearchResponse> {
  const sources = await Promise.all([
    ...(filters.source === "all" || filters.source === "meta" ? [searchMetaAds(filters)] : []),
    ...(filters.source === "all" || filters.source === "google" ? [searchGoogleAds(filters)] : [])
  ]);

  return {
    items: sources.flatMap((source) => source.items),
    sources,
    nextPageTokens: {
      meta: sources.find((source) => source.source === "meta")?.nextPageToken,
      google: sources.find((source) => source.source === "google")?.nextPageToken
    },
    warnings: sources.map((source) => source.warning).filter(Boolean) as string[]
  };
}

export async function runAiToolAction(request: AiToolRequest) {
  return runAiTool(request);
}
