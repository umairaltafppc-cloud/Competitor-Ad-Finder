import { NextResponse } from "next/server";
import { runAiTool } from "@/lib/openai";
import { ApiServiceError } from "@/lib/http";
import { getClientKey, rateLimit } from "@/lib/rateLimit";
import type { AiToolRequest } from "@/lib/types";
import { parseAiTool, safeArray, sanitizeText, ValidationError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = rateLimit({
    key: getClientKey(request, "ai-tool"),
    limit: 15,
    windowMs: 60_000
  });

  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many AI requests. Please wait before trying again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((limited.resetAt - Date.now()) / 1000))
        }
      }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const ad = (body.ad || {}) as Record<string, unknown>;
    const requestBody: AiToolRequest = {
      tool: parseAiTool(body.tool),
      context: sanitizeText(body.context, 1000) || undefined,
      ad: {
        source: ad.source === "google" ? "google" : "meta",
        advertiserName: sanitizeText(ad.advertiserName, 160) || "Unknown advertiser",
        headline: sanitizeText(ad.headline, 240) || undefined,
        body: sanitizeText(ad.body, 1200) || undefined,
        descriptions: safeArray(ad.descriptions),
        headlines: safeArray(ad.headlines),
        cta: sanitizeText(ad.cta, 120) || undefined,
        platforms: safeArray(ad.platforms),
        landingPageUrl: sanitizeText(ad.landingPageUrl, 500) || undefined
      }
    };

    const analysis = await runAiTool(requestBody);
    return NextResponse.json(
      { analysis },
      {
        headers: {
          "Cache-Control": "private, max-age=300",
          "X-RateLimit-Remaining": String(limited.remaining)
        }
      }
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: "Invalid AI request.", details: error.details }, { status: 400 });
    }
    if (error instanceof ApiServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    return NextResponse.json({ error: "Unable to run AI analysis right now." }, { status: 500 });
  }
}
