"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AiAnalysis, AiTool, SearchSource, UnifiedAd, UnifiedSearchResponse } from "@/lib/types";

const AI_TOOLS: Array<{ id: AiTool; label: string }> = [
  { id: "score_ad", label: "AI Score" },
  { id: "generate_similar_ad", label: "Generate Similar Ad" },
  { id: "improve_headline", label: "Improve Headline" },
  { id: "rewrite_cta", label: "Rewrite CTA" },
  { id: "generate_10_hooks", label: "Generate 10 Hooks" },
  { id: "analyze_competitor_strategy", label: "Analyze Strategy" },
  { id: "summarize_marketing_angle", label: "Summarize Angle" }
];

interface AnalysisState {
  loading?: boolean;
  error?: string;
  tool?: AiTool;
  data?: AiAnalysis;
}

export function AdIntelligenceApp() {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<SearchSource>("all");
  const [platform, setPlatform] = useState("all");
  const [adFormat, setAdFormat] = useState("all");
  const [region, setRegion] = useState("US");
  const [activeOnly, setActiveOnly] = useState(false);
  const [response, setResponse] = useState<UnifiedSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [analysisById, setAnalysisById] = useState<Record<string, AnalysisState>>({});
  const [hasSearched, setHasSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const items = response?.items || [];
  const selectedAds = useMemo(
    () => compareIds.map((id) => items.find((item) => item.id === id)).filter(Boolean) as UnifiedAd[],
    [compareIds, items]
  );

  const runSearch = useCallback(
    async (append = false) => {
      if (query.trim().length < 2) return;
      setLoading(true);
      setError("");
      setHasSearched(true);

      const params = new URLSearchParams({
        query: query.trim(),
        source,
        platform,
        adFormat,
        region: region.trim() || "US",
        activeOnly: String(activeOnly),
        limit: "18",
        includeDetails: "true"
      });

      if (append && response?.nextPageTokens.meta) {
        params.set("metaPageToken", response.nextPageTokens.meta);
      }
      if (append && response?.nextPageTokens.google) {
        params.set("googlePageToken", response.nextPageTokens.google);
      }

      try {
        const res = await fetch(`/api/ads/search?${params.toString()}`);
        const body = (await res.json()) as UnifiedSearchResponse & { error?: string; details?: string[] };
        if (!res.ok) {
          throw new Error(body.details?.join(" ") || body.error || "Search failed.");
        }
        setResponse((previous) =>
          append && previous
            ? {
                ...body,
                items: [...previous.items, ...body.items],
                warnings: Array.from(new Set([...previous.warnings, ...body.warnings]))
              }
            : body
        );
      } catch (searchError) {
        setError(searchError instanceof Error ? searchError.message : "Search failed.");
      } finally {
        setLoading(false);
      }
    },
    [activeOnly, adFormat, platform, query, region, response, source]
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) return;
    debounceRef.current = setTimeout(() => {
      runSearch(false);
    }, 550);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [activeOnly, adFormat, platform, query, region, source, runSearch]);

  async function runAiTool(ad: UnifiedAd, tool: AiTool) {
    setAnalysisById((current) => ({
      ...current,
      [ad.id]: { loading: true, tool }
    }));

    try {
      const res = await fetch("/api/ai/tool", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tool, ad })
      });
      const body = (await res.json()) as { analysis?: AiAnalysis; error?: string };
      if (!res.ok || !body.analysis) {
        throw new Error(body.error || "AI analysis failed.");
      }
      setAnalysisById((current) => ({
        ...current,
        [ad.id]: { loading: false, tool, data: body.analysis }
      }));
    } catch (aiError) {
      setAnalysisById((current) => ({
        ...current,
        [ad.id]: {
          loading: false,
          tool,
          error: aiError instanceof Error ? aiError.message : "AI analysis failed."
        }
      }));
    }
  }

  function toggleCompare(ad: UnifiedAd) {
    setCompareIds((current) => {
      if (current.includes(ad.id)) return current.filter((id) => id !== ad.id);
      return [...current.slice(-1), ad.id];
    });
  }

  const canPaginate = Boolean(response?.nextPageTokens.meta || response?.nextPageTokens.google);

  return (
    <main className="app-shell">
      <section className="hero">
        <div className="eyebrow">Competitor intelligence</div>
        <h1>Search live ad libraries and turn competitor ads into strategy.</h1>
        <p>
          Pull server-side Meta Ad Library and Google Ads Transparency Center data, filter by platform,
          compare creatives, and use structured OpenAI analysis for hooks, CTAs, angles, and scoring.
        </p>
      </section>

      <section className="search-panel" aria-label="Ad search filters">
        <div className="search-grid">
          <label className="field">
            Keyword, brand, or domain
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. tesla, nike.com, skincare offer"
            />
          </label>
          <label className="field">
            Source
            <select value={source} onChange={(event) => setSource(event.target.value as SearchSource)}>
              <option value="all">Meta + Google</option>
              <option value="meta">Meta only</option>
              <option value="google">Google only</option>
            </select>
          </label>
          <label className="field">
            Google platform
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="all">All</option>
              <option value="google_search">Search</option>
              <option value="youtube">YouTube</option>
              <option value="google_shopping">Shopping</option>
              <option value="google_maps">Maps</option>
              <option value="google_play">Play</option>
            </select>
          </label>
          <label className="field">
            Format
            <select value={adFormat} onChange={(event) => setAdFormat(event.target.value)}>
              <option value="all">All</option>
              <option value="text">Text</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
          </label>
          <label className="field">
            Region
            <input value={region} onChange={(event) => setRegion(event.target.value.toUpperCase())} maxLength={12} />
          </label>
          <label className="field">
            Status
            <select value={activeOnly ? "active" : "all"} onChange={(event) => setActiveOnly(event.target.value === "active")}>
              <option value="all">All ads</option>
              <option value="active">Active only</option>
            </select>
          </label>
          <button className="button" disabled={loading || query.trim().length < 2} onClick={() => runSearch(false)}>
            {loading ? "Searching..." : "Search"}
          </button>
        </div>

        {error ? <div className="warning">{error}</div> : null}
        {response?.warnings.length ? (
          <div className="warning-list">
            {response.warnings.map((warning) => (
              <div className="warning" key={warning}>
                {warning}
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <div className="toolbar">
        <span>
          {items.length ? `${items.length} ads loaded` : hasSearched && !loading ? "No ads matched this search" : "Start typing to search"}
        </span>
        <button className="button secondary" disabled={!canPaginate || loading} onClick={() => runSearch(true)}>
          Load next page
        </button>
      </div>

      {selectedAds.length === 2 ? <ComparePanel ads={selectedAds} /> : null}

      {loading && !items.length ? (
        <div className="ad-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <div className="skeleton" key={index} />
          ))}
        </div>
      ) : null}

      {!loading && hasSearched && !items.length ? (
        <div className="empty-state">
          <h2>No ads found</h2>
          <p>Try a more specific brand/domain, broaden the source filter, or switch the region.</p>
        </div>
      ) : null}

      <section className="ad-grid">
        {items.map((ad) => (
          <AdCard
            ad={ad}
            key={ad.id}
            selected={compareIds.includes(ad.id)}
            analysis={analysisById[ad.id]}
            onCompare={() => toggleCompare(ad)}
            onRunTool={(tool) => runAiTool(ad, tool)}
          />
        ))}
      </section>
    </main>
  );
}

function AdCard({
  ad,
  selected,
  analysis,
  onCompare,
  onRunTool
}: {
  ad: UnifiedAd;
  selected: boolean;
  analysis?: AnalysisState;
  onCompare: () => void;
  onRunTool: (tool: AiTool) => void;
}) {
  const text = ad.body || ad.descriptions[0] || "Creative text was not returned by the transparency source.";
  const headline = ad.headline || ad.headlines[0] || ad.advertiserName;

  return (
    <article className="ad-card">
      <div className="creative-strip">
        {ad.creativeImages.slice(0, 2).map((image) => (
          <img src={image} alt={`${ad.advertiserName} ad creative`} key={image} loading="lazy" referrerPolicy="no-referrer" />
        ))}
        {!ad.creativeImages.length ? (
          <div className="creative-placeholder">
            {ad.creativeVideos[0] ? "Video creative available" : ad.snapshotUrl ? "Open source snapshot for creative" : "No image preview"}
          </div>
        ) : null}
      </div>

      <div className="ad-content">
        <div className="card-topline">
          <div className="badge-row">
            <span className={`badge ${ad.source}`}>{ad.source === "meta" ? "Meta" : "Google"}</span>
            <span className={`pill ${ad.active ? "active" : "inactive"}`}>{ad.statusLabel}</span>
          </div>
          <label className="pill">
            <input type="checkbox" checked={selected} onChange={onCompare} /> Compare
          </label>
        </div>

        <div>
          <div className="eyebrow">{ad.advertiserName}</div>
          <h2>{headline}</h2>
        </div>

        <p className="ad-copy">{text}</p>

        {ad.cta ? <div className="pill-row"><span className="pill">CTA: {ad.cta}</span></div> : null}

        <div className="pill-row">
          {ad.platforms.slice(0, 5).map((platform) => (
            <span className="pill" key={platform}>
              {platform}
            </span>
          ))}
          {ad.format ? <span className="pill">{ad.format}</span> : null}
        </div>

        <div className="meta-list">
          {ad.advertiserDomain ? <span>Domain: {ad.advertiserDomain}</span> : null}
          {ad.startDate ? <span>Started: {formatDate(ad.startDate)}</span> : null}
          {ad.endDate ? <span>Last seen: {formatDate(ad.endDate)}</span> : null}
          {ad.durationText ? <span>{ad.durationText}</span> : null}
          {ad.regions.length ? <span>Regions: {ad.regions.slice(0, 4).join(", ")}</span> : null}
        </div>

        <div className="card-actions">
          {ad.snapshotUrl ? (
            <a className="tool-button" href={ad.snapshotUrl} target="_blank" rel="noreferrer">
              View source
            </a>
          ) : null}
          {AI_TOOLS.map((tool) => (
            <button className="tool-button" key={tool.id} onClick={() => onRunTool(tool.id)} disabled={analysis?.loading}>
              {tool.label}
            </button>
          ))}
        </div>

        {analysis ? <AnalysisCard state={analysis} /> : null}
      </div>
    </article>
  );
}

function AnalysisCard({ state }: { state: AnalysisState }) {
  if (state.loading) {
    return <div className="analysis-card">Running structured AI analysis...</div>;
  }

  if (state.error) {
    return <div className="analysis-card warning">{state.error}</div>;
  }

  if (!state.data) return null;
  const analysis = state.data;

  return (
    <div className="analysis-card">
      <div className="eyebrow">{state.tool?.replaceAll("_", " ")}</div>
      <p className="ad-copy">{analysis.summary}</p>
      <div className="score-grid">
        <Score label="Urgency" value={analysis.urgencyScore} />
        <Score label="CTA" value={analysis.ctaScore} />
        <Score label="Conversion" value={analysis.conversionScore} />
      </div>
      <div className="pill-row">
        <span className="pill">Funnel: {analysis.funnelStage}</span>
        <span className="pill">Audience: {analysis.audienceSophistication}</span>
        <span className="pill">Angle: {analysis.adAngleClassification}</span>
      </div>
      {analysis.emotionalTriggers.length ? <BulletList title="Emotional triggers" items={analysis.emotionalTriggers} /> : null}
      {analysis.hooks?.length ? <BulletList title="Hooks" items={analysis.hooks} /> : null}
      {analysis.rewrittenHeadline ? <p className="ad-copy"><strong>Headline:</strong> {analysis.rewrittenHeadline}</p> : null}
      {analysis.rewrittenCta ? <p className="ad-copy"><strong>CTA:</strong> {analysis.rewrittenCta}</p> : null}
      {analysis.generatedAd ? (
        <div className="compare-mini">
          <strong>{analysis.generatedAd.headline}</strong>
          <p>{analysis.generatedAd.body}</p>
          <span className="pill">CTA: {analysis.generatedAd.cta}</span>
        </div>
      ) : null}
      {analysis.competitorStrategy ? <p className="ad-copy">{analysis.competitorStrategy}</p> : null}
      {analysis.marketingAngle ? <p className="ad-copy">{analysis.marketingAngle}</p> : null}
      <BulletList title="Recommendations" items={analysis.recommendations} />
    </div>
  );
}

function Score({ label, value }: { label: string; value: number }) {
  return (
    <div className="score">
      <span>{label}</span>
      <strong>{Math.round(value)}</strong>
    </div>
  );
}

function BulletList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <strong>{title}</strong>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function ComparePanel({ ads }: { ads: UnifiedAd[] }) {
  return (
    <section className="compare-panel">
      <div className="eyebrow">Side-by-side comparison</div>
      <h2>{ads[0].advertiserName} vs {ads[1].advertiserName}</h2>
      <div className="compare-grid">
        {ads.map((ad) => (
          <div className="compare-mini" key={ad.id}>
            <span className={`badge ${ad.source}`}>{ad.source}</span>
            <h3>{ad.headline || ad.headlines[0] || "Untitled ad"}</h3>
            <p>{ad.body || ad.descriptions[0] || "No copy available."}</p>
            <div className="meta-list">
              <span>CTA: {ad.cta || "Not provided"}</span>
              <span>Status: {ad.statusLabel}</span>
              <span>Platforms: {ad.platforms.join(", ")}</span>
              <span>Angle signals: {ad.format || "Mixed creative"}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function formatDate(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
