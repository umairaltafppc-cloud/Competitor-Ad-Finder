# Competitor Ad Finder

A Next.js application for searching competitor ads across Meta Ad Library and Google Ads
Transparency Center, comparing creatives, and running structured OpenAI marketing analysis.

## Integrations

- Meta Ad Library API via `META_ACCESS_TOKEN`
- Google Ads Transparency Center provider via `GOOGLE_API_KEY`
  - The implementation targets SearchApi's Google Ads Transparency Center API by default because
    Google does not expose an official general-purpose Ads Transparency Center REST API.
  - Override `GOOGLE_ADS_TRANSPARENCY_ENDPOINT` if you proxy the same API shape internally.
- OpenAI structured JSON analysis via `OPENAI_API_KEY`

Copy `.env.example` to `.env.local` and set server-side keys before running.

```bash
npm install
npm run dev
```

## API routes

- `GET /api/ads/search` - unified Meta + Google search with pagination, filters, caching,
  retries, and graceful source-level failures.
- `POST /api/ai/tool` - structured AI tools for ad scoring, hooks, headline/CTA rewrites,
  similar ad generation, competitor strategy, and marketing-angle summaries.
