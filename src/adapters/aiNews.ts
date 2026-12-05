import {
  ACCOUNT_FOLLOWS_BASE,
  fetchAllFollows,
  loadLocalFollowsByType,
  saveLocalFollowsByType,
  toggleUnifiedFollow,
} from '../lib/follows';
import { safeUrl } from '../lib/format';

export const AI_NEWS_EVENTS_API = 'https://lalyvip.com/deal/api/ai-news/events';
export const AI_NEWS_FEED_API = 'https://lalyvip.com/deal/api/ai-news/feed';
export const AI_NEWS_PORTAL_URL = 'https://lalyvip.com/#ai_news';
export const ACCOUNT_EVENT_FOLLOWS_API = ACCOUNT_FOLLOWS_BASE;
export const LOCAL_EVENT_FOLLOWS_KEY = 'laly_radar_event_follows_v1';

export interface AiNewsMilestone {
  time: string;
  stage?: string;
  summary: string;
}

export interface AiNewsEvent {
  id: string;
  rank?: number;
  catLabel: string;
  title: string;
  aiSummary?: string;
  latestProgress?: string;
  heat: number;
  heatDelta24h?: number;
  sourceCount: number;
  updatedAt?: string;
  url?: string;
  milestones: AiNewsMilestone[];
}

export interface AiNewsSignal {
  id: string;
  catLabel: string;
  title: string;
  summary?: string;
  aiScore: number;
  sourceName: string;
  url?: string;
  publishedAt?: string;
}

const CHANNEL_LABELS: Record<string, string> = {
  first_hand: '一手官宣',
  model: '模型发布',
  product: '产品动态',
  opensource: '开源生态',
  pricing: '价格变动',
  industry: '行业动态',
};

const eventsEtagCache = new Map<string, { etag: string; items: AiNewsEvent[] }>();

function unwrapData<T extends object>(raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {} as T;
  const obj = raw as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    return obj.data as T;
  }
  return obj as T;
}

export function parseAiNewsEvent(raw: unknown, idx = 0): AiNewsEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const eventKey = typeof r.event_key === 'string' ? r.event_key.trim() : '';
  const id = eventKey || String(r.id ?? r.event_id ?? idx).trim();
  const title = String(r.title ?? '').trim();
  if (!id || !title) return null;

  const rawMilestones = r.milestones ?? r.timeline ?? [];
  const milestones: AiNewsMilestone[] = Array.isArray(rawMilestones)
    ? rawMilestones
        .map((m): AiNewsMilestone | null => {
          if (!m || typeof m !== 'object') return null;
          const mo = m as Record<string, unknown>;
          const summary = String(mo.summary ?? mo.title ?? mo.text ?? '').trim();
          if (!summary) return null;
          return {
            time: String(mo.time ?? mo.created_at ?? mo.ts ?? '').trim(),
            stage: typeof mo.stage === 'string' ? mo.stage.trim() : undefined,
            summary,
          };
        })
        .filter((x): x is AiNewsMilestone => x !== null)
        .slice(0, 8)
    : [];

  const heatNum = Number(r.heat ?? r.heat_score ?? r.score ?? 0);
  const deltaNum = Number(r.heatDelta24h ?? r.heat_delta_24h ?? r.delta_24h ?? NaN);
  const sourceNum = Number(
    r.sourceCount ?? r.source_count ?? r.sources_count ?? r.platforms ?? 0
  );
  const rankRaw = r.rank !== undefined ? Number(r.rank) : NaN;
  const urlStr = safeUrl(String(r.url ?? r.primary_url ?? ''));
  const rawSummary =
    r.aiSummary ?? r.ai_summary ?? r.summary_zh ?? r.summary ?? r.impact_analysis_zh;

  return {
    id,
    rank: Number.isFinite(rankRaw) ? rankRaw : undefined,
    catLabel: String(r.catLabel ?? r.cat_label ?? r.category ?? 'AI 热点').trim(),
    title,
    aiSummary:
      typeof rawSummary === 'string' ? rawSummary.trim() || undefined : undefined,
    latestProgress:
      typeof (r.latestProgress ?? r.latest_progress) === 'string'
        ? String(r.latestProgress ?? r.latest_progress).trim() || undefined
        : undefined,
    heat: Number.isFinite(heatNum) ? Math.round(heatNum) : 0,
    heatDelta24h: Number.isFinite(deltaNum) ? Math.round(deltaNum) : undefined,
    sourceCount: Number.isFinite(sourceNum) ? Math.max(0, Math.floor(sourceNum)) : 0,
    updatedAt:
      typeof (r.updatedAt ?? r.updated_at) === 'string'
        ? String(r.updatedAt ?? r.updated_at).trim()
        : undefined,
    url: urlStr || undefined,
    milestones,
  };
}

export function parseAiNewsSignal(raw: unknown, idx = 0): AiNewsSignal | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? r.signal_id ?? r.signal_key ?? idx).trim();
  const titleZh = typeof r.title_zh === 'string' ? r.title_zh.trim() : '';
  const title = titleZh || String(r.title ?? '').trim();
  if (!id || !title) return null;

  const scoreRaw = Number(r.aiScore ?? r.ai_score ?? r.score ?? 0);
  const urlStr = safeUrl(String(r.url ?? ''));
  const rawSummary = r.summary_zh ?? r.summary ?? r.ai_summary;
  const channelKey = typeof r.channel === 'string' ? r.channel.trim().toLowerCase() : '';
  const catLabel = String(
    r.catLabel ??
      r.cat_label ??
      r.category ??
      (CHANNEL_LABELS[channelKey] || channelKey || '信号')
  ).trim();
  const rawSourceKey =
    typeof r.source_key === 'string' ? r.source_key.trim().replace(/^t\d+:/, '') : '';
  const sourceName =
    String(
      r.sourceName ??
        r.source_name ??
        r.source ??
        r.canonical_domain ??
        (rawSourceKey || 'Source')
    ).trim() || 'Source';

  return {
    id,
    catLabel,
    title,
    summary:
      typeof rawSummary === 'string' ? rawSummary.trim() || undefined : undefined,
    aiScore: Number.isFinite(scoreRaw) ? Math.round(scoreRaw) : 0,
    sourceName,
    url: urlStr || undefined,
    publishedAt:
      typeof (r.publishedAt ?? r.published_at ?? r.created_at) === 'string'
        ? String(r.publishedAt ?? r.published_at ?? r.created_at).trim()
        : undefined,
  };
}

export async function fetchAiNewsEvents(opts: {
  window?: '24h' | '48h' | '7d';
  limit?: number;
  force?: boolean;
} = {}): Promise<{
  items: AiNewsEvent[];
  pending: boolean;
  from304?: boolean;
  error?: string;
}> {
  const windowParam = opts.window ?? '48h';
  const limit = opts.limit ?? 20;
  const reqUrl = `${AI_NEWS_EVENTS_API}?window=${encodeURIComponent(windowParam)}&limit=${limit}`;
  const cached = eventsEtagCache.get(reqUrl);

  try {
    const res = await fetch(reqUrl, {
      headers: {
        Accept: 'application/json',
        ...(!opts.force && cached?.etag ? { 'If-None-Match': cached.etag } : {}),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 304 && cached) {
      return { items: cached.items, pending: false, from304: true };
    }
    if (res.status === 404 || res.status === 501) {
      return { items: [], pending: true };
    }
    if (!res.ok) {
      return { items: [], pending: false, error: `HTTP ${res.status}` };
    }

    const json = unwrapData<{ items?: unknown[]; events?: unknown[] }>(await res.json());
    const rawList = Array.isArray(json.items)
      ? json.items
      : Array.isArray(json.events)
        ? json.events
        : [];
    const items = rawList
      .map((row, idx) => parseAiNewsEvent(row, idx))
      .filter((x): x is AiNewsEvent => x !== null);
    const etag = res.headers?.get?.('etag')?.trim() ?? '';
    if (etag) {
      eventsEtagCache.set(reqUrl, { etag, items });
    }
    return { items, pending: false };
  } catch (err) {
    return {
      items: cached?.items ?? [],
      pending: false,
      error: err instanceof Error ? err.message : 'Request failed',
    };
  }
}

export async function fetchAiNewsFeed(opts: {
  cat?: string;
  q?: string;
  page?: number;
  pageSize?: number;
} = {}): Promise<{
  items: AiNewsSignal[];
  total: number;
  pending: boolean;
  error?: string;
}> {
  const params = new URLSearchParams();
  params.set('cat', opts.cat ?? 'all');
  params.set('min_score', '60');
  if (opts.q?.trim()) params.set('q', opts.q.trim());
  params.set('page', String(opts.page ?? 1));
  params.set('page_size', String(opts.pageSize ?? 20));
  const reqUrl = `${AI_NEWS_FEED_API}?${params.toString()}`;

  try {
    const res = await fetch(reqUrl, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404 || res.status === 501) {
      return { items: [], total: 0, pending: true };
    }
    if (!res.ok) {
      return { items: [], total: 0, pending: false, error: `HTTP ${res.status}` };
    }
    const rawJson = (await res.json()) as unknown;
    const topMeta =
      rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
        ? ((rawJson as Record<string, unknown>).meta as Record<string, unknown> | undefined)
        : undefined;
    const json = unwrapData<{ items?: unknown[]; signals?: unknown[]; total?: number }>(
      rawJson
    );
    const rawList = Array.isArray(json.items)
      ? json.items
      : Array.isArray(json.signals)
        ? json.signals
        : [];
    const items = rawList
      .map((row, idx) => parseAiNewsSignal(row, idx))
      .filter((x): x is AiNewsSignal => x !== null);
    const total =
      typeof json.total === 'number'
        ? json.total
        : typeof topMeta?.total === 'number'
          ? topMeta.total
          : items.length;
    return { items, total, pending: false };
  } catch (err) {
    return {
      items: [],
      total: 0,
      pending: false,
      error: err instanceof Error ? err.message : 'Request failed',
    };
  }
}

export async function loadLocalEventFollows(): Promise<string[]> {
  return loadLocalFollowsByType('ai_news_event');
}

export async function saveLocalEventFollows(ids: string[]): Promise<string[]> {
  return saveLocalFollowsByType('ai_news_event', ids);
}

export async function fetchEventFollows(
  accessToken?: string
): Promise<{ ids: string[]; cloudAvailable: boolean }> {
  const res = await fetchAllFollows(accessToken);
  return { ids: res.ai_news_events, cloudAvailable: res.cloudAvailable };
}

export async function toggleEventFollow(
  eventId: string,
  currentlyFollowing: boolean,
  accessToken?: string
): Promise<{ ids: string[]; following: boolean; syncedCloud: boolean }> {
  const res = await toggleUnifiedFollow('ai_news_event', eventId, currentlyFollowing, accessToken);
  return { ids: res.keys, following: res.following, syncedCloud: res.syncedCloud };
}
