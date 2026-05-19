import { NextResponse } from "next/server";
import { searchGoogleAds } from "@/lib/googleAds";
import { searchMetaAds } from "@/lib/metaAds";
import { getClientKey, rateLimit } from "@/lib/rateLimit";
import type { SourceSearchResult, UnifiedSearchResponse } from "@/lib/types";
import { parseSearchFilters, ValidationError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = rateLimit({
    key: getClientKey(request, "ads-search"),
    limit: 40,
    windowMs: 60_000
  });

  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many searches. Please wait before trying again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((limited.resetAt - Date.now()) / 1000))
        }
      }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const filters = parseSearchFilters(searchParams);
    const tasks: Array<Promise<SourceSearchResult>> = [];

    if (filters.source === "all" || filters.source === "meta") {
      tasks.push(searchMetaAds(filters));
    }
    if (filters.source === "all" || filters.source === "google") {
      tasks.push(searchGoogleAds(filters));
    }

    const sources = await Promise.all(tasks);
    const response: UnifiedSearchResponse = {
      items: sources.flatMap((source) => source.items),
      sources,
      nextPageTokens: {
        meta: sources.find((source) => source.source === "meta")?.nextPageToken,
        google: sources.find((source) => source.source === "google")?.nextPageToken
      },
      warnings: sources.map((source) => source.warning).filter(Boolean) as string[]
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "private, max-age=60",
        "X-RateLimit-Remaining": String(limited.remaining)
      }
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: "Invalid search.", details: error.details }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to search ads right now." }, { status: 500 });
  }
}
