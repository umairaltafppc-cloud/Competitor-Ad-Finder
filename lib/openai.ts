import { cacheKey, cached } from "./cache";
import { AI_ANALYSIS_SCHEMA, buildAiMessages } from "./aiPrompts";
import { ApiServiceError, fetchJson } from "./http";
import type { AiAnalysis, AiToolRequest } from "./types";

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

export async function runAiTool(request: AiToolRequest): Promise<AiAnalysis> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new ApiServiceError("OpenAI is not configured. Set OPENAI_API_KEY on the server.", 503);
  }

  const key = cacheKey("openai-tool", {
    tool: request.tool,
    ad: request.ad,
    context: request.context
  });

  return cached(key, 30 * 60 * 1000, async () => {
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const response = await fetchJson<OpenAiChatResponse>(
      new URL("https://api.openai.com/v1/chat/completions"),
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model,
          messages: buildAiMessages(request.tool, request.ad, request.context),
          temperature: 0.4,
          max_tokens: 1400,
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "ad_marketing_analysis",
              strict: true,
              schema: AI_ANALYSIS_SCHEMA
            }
          }
        })
      },
      2
    );

    if (response.error?.message) {
      throw new ApiServiceError(response.error.message, 502);
    }

    const content = response.choices?.[0]?.message?.content;
    if (!content) {
      throw new ApiServiceError("OpenAI returned an empty response.", 502);
    }

    try {
      return JSON.parse(content) as AiAnalysis;
    } catch {
      throw new ApiServiceError("OpenAI returned invalid JSON.", 502);
    }
  });
}
