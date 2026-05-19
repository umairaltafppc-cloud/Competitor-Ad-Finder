export class ApiServiceError extends Error {
  constructor(
    message: string,
    public readonly status = 500,
    public readonly retryAfter?: number
  ) {
    super(message);
  }
}

export async function fetchJson<T>(
  url: URL,
  init: RequestInit = {},
  attempts = 2
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          accept: "application/json",
          ...(init.headers || {})
        },
        cache: "no-store"
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      const retryAfter = Number(response.headers.get("retry-after") || 0) || undefined;
      const body = await safeText(response);
      const message = extractMessage(body) || `Upstream API returned ${response.status}.`;

      if (response.status === 429 || response.status >= 500) {
        lastError = new ApiServiceError(message, response.status, retryAfter);
        if (attempt < attempts) {
          await sleep(retryAfter ? retryAfter * 1000 : 350 * (attempt + 1));
          continue;
        }
      }

      throw new ApiServiceError(message, response.status, retryAfter);
    } catch (error) {
      lastError = error;
      if (attempt < attempts && !(error instanceof ApiServiceError && error.status < 500)) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      break;
    }
  }

  if (lastError instanceof ApiServiceError) throw lastError;
  throw new ApiServiceError("Unable to reach upstream API.", 502);
}

function extractMessage(body: string): string | undefined {
  try {
    const json = JSON.parse(body) as {
      error?: string | { message?: string };
      message?: string;
    };
    if (typeof json.error === "string") return json.error;
    if (json.error?.message) return json.error.message;
    if (json.message) return json.message;
  } catch {
    return body.slice(0, 180);
  }
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
