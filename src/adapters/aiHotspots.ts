import { storageGet, storageSet } from '../lib/cache';
import { safeUrl } from '../lib/format';
import type { Lang } from '../types/radar';
import { DEALS_BACKOFF_UNTIL_KEY, parseRetryAfterMs } from './deals';

export const AI_HOTSPOTS_PLUGIN_URL = 'https://lalyvip.com/deal/api/plugin/ai-hotspots';
export const AI_HOTSPOTS_DETAIL_BASE_URL = 'https://lalyvip.com/deal/api/ai-hotspots';
export const AI_HOTSPOTS_WEB_URL = 'https://lalyvip.com/deal/';
export const AI_HOTSPOTS_CACHE_TTL_MS = 5 * 60 * 1000;
export const AI_HOTSPOTS_DETAIL_CACHE_TTL_MS = 2 * 60 * 1000;
export const AI_HOTSPOTS_CACHE_PREFIX = 'cache:v1:ai_hotspots';

export type AiHotspotsHours = 24 | 48 | 72 | 168;
export type AiHotspotStatus =
  | 'active_claim'
  | 'quota_reset'
  | 'nerf_warning'
  | 'expired_risk'
  | string;

export interface AiHotspotSample {
  signal_id: number | string;
  platform: string;
  tier?: string;
  title: string;
  url: string;
  created_at?: string;
}

export interface AiHotspotItem {
  id: number;
  key: string;
  entity: string;
  bucket: string;
  status: AiHotspotStatus;
  statusLabel: string;
  score: number;
  headline: string;
  claimGuide: string;
  verdict: string;
  platforms: number;
  platformCounts: Record<string, number>;
  mentions: number;
  recent2h: number;
  primaryUrl: string;
  samples: AiHotspotSample[];
  lastSignalAt?: string;
  updatedAt?: string;
  searchText: string;
}

export interface AiHotspotsResult {
  items: AiHotspotItem[];
  total: number;
  badgeCount: number;
  limit: number;
  hours: AiHotspotsHours;
  includeDead: boolean;
  etag: string | null;
  updatedAt?: string;
  fetchedAt: number;
  from304: boolean;
  querySignature: string;
}

export interface AiHotspotDetail {
  id: number;
  clusterKey: string;
  entityName: string;
  liveStatus: AiHotspotStatus;
  hotScore: number;
  headline: string;
  claimGuide: string;
  verdict: string;
  distinctPlatforms: number;
  platformCounts: Record<string, number>;
  mentionCount: number;
  recent2hCount: number;
  expiredVotes: number;
  firstSeenAt?: string;
  lastSignalAt?: string;
  updatedAt?: string;
  members: AiHotspotSample[];
  fetchedAt: number;
}

interface StoredAiHotspotsCache {
  data: AiHotspotsResult;
  etag: string | null;
  fetchedAt: number;
}

interface RawPluginHotspotSample {
  signal_id?: number | string;
  platform?: string;
  tier?: string;
  title?: string;
  url?: string;
  created_at?: string;
}

interface RawPluginHotspotItem {
  id?: number | string;
  key?: string;
  entity?: string;
  bucket?: string;
  status?: string;
  status_label?: string;
  score?: number | string;
  headline?: string;
  claim_guide?: string;
  verdict?: string;
  platforms?: number | string;
  platform_counts?: Record<string, number>;
  mentions?: number | string;
  recent_2h?: number | string;
  primary_url?: string;
  samples?: RawPluginHotspotSample[];
  last_signal_at?: string;
  updated_at?: string;
}

interface RawPluginHotspotsPayload {
  ok?: boolean;
  schema_version?: string;
  updated_at?: string;
  etag?: string;
  badge_count?: number;
  total?: number;
  limit?: number;
  include_dead?: boolean;
  items?: RawPluginHotspotItem[];
}

interface RawHotspotDetailItem {
  id?: number | string;
  cluster_key?: string;
  key?: string;
  entity_name?: string;
  entity?: string;
  live_status?: string;
  status?: string;
  hot_score?: number | string;
  score?: number | string;
  headline_zh?: string;
  headline?: string;
  how_to_claim_zh?: string;
  claim_guide?: string;
  community_verdict_zh?: string;
  verdict?: string;
  distinct_platforms?: number | string;
  platforms?: number | string;
  platform_counts?: Record<string, number>;
  mention_count?: number | string;
  mentions?: number | string;
  recent_2h_count?: number | string;
  recent_2h?: number | string;
  expired_votes?: number | string;
  first_seen_at?: string;
  last_signal_at?: string;
  updated_at?: string;
  members?: RawPluginHotspotSample[];
  samples?: RawPluginHotspotSample[];
}

interface RawHotspotDetailPayload {
  ok?: boolean;
  item?: RawHotspotDetailItem;
}

export type AiHotspotTone = 'accent' | 'blue' | 'warn' | 'red' | 'muted';

const detailMemCache = new Map<number, AiHotspotDetail>();

export function clearAiHotspotsMemCache(): void {
  detailMemCache.clear();
}

export function getAiHotspotStatusMeta(
  status: string,
  serverLabel: string | undefined,
  lang: Lang
): { label: string; tone: AiHotspotTone } {
  const s = String(status ?? '').trim().toLowerCase();
  const cleanServer = String(serverLabel ?? '').trim();
  if (s === 'active_claim' || s === 'active') {
    return {
      label: lang === 'zh' ? cleanServer || '可上车' : 'Active',
      tone: 'accent',
    };
  }
  if (s === 'quota_reset' || s === 'reset') {
    return {
      label: lang === 'zh' ? cleanServer || '额度重置' : 'Quota Reset',
      tone: 'blue',
    };
  }
  if (
    s === 'shrinking' ||
    s === 'nerf_warning' ||
    s === 'shrink_warning' ||
    s === 'downgrade_risk' ||
    s === 'limit_nerf'
  ) {
    return {
      label: lang === 'zh' ? cleanServer || '缩水预警' : 'Nerf Alert',
      tone: 'warn',
    };
  }
  if (s === 'expired_risk' || s === 'dead' || s === 'expired') {
    return {
      label: lang === 'zh' ? cleanServer || '已黄风险' : 'Expired Risk',
      tone: 'red',
    };
  }
  return {
    label: cleanServer || status || (lang === 'zh' ? '动态' : 'Signal'),
    tone: 'muted',
  };
}

export function buildAiHotspotsQuerySignature(opts: {
  hours?: AiHotspotsHours;
  includeDead?: boolean;
  limit?: number;
  entity?: string;
}): string {
  const hours = opts.hours ?? 48;
  const limit = Math.max(1, Math.min(30, opts.limit ?? 30));
  const dead = opts.includeDead ? '1' : '0';
  const entity = String(opts.entity ?? '').trim();
  return `${hours}|${limit}|${dead}|${entity}`;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePlatformCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(k ?? '').trim();
    const num = Number(v);
    if (key && Number.isFinite(num) && num > 0) {
      out[key] = num;
    }
  }
  return out;
}

function normalizeSample(raw: RawPluginHotspotSample, idx: number): AiHotspotSample {
  return {
    signal_id: raw.signal_id ?? `s-${idx}`,
    platform: String(raw.platform ?? '').trim() || 'web',
    tier: typeof raw.tier === 'string' && raw.tier.trim() ? raw.tier.trim() : undefined,
    title: String(raw.title ?? '').trim() || '(Untitled)',
    url: safeUrl(raw.url),
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
  };
}

function normalizePluginItem(raw: RawPluginHotspotItem, idx: number): AiHotspotItem {
  const id = Math.trunc(toFiniteNumber(raw.id, idx + 1));
  const platformCounts = normalizePlatformCounts(raw.platform_counts);
  const samples = Array.isArray(raw.samples)
    ? raw.samples.map((s, sIdx) => normalizeSample(s, sIdx))
    : [];
  const entity = String(raw.entity ?? '').trim() || 'AI';
  const status = String(raw.status ?? 'active_claim').trim() || 'active_claim';
  const statusLabel = String(raw.status_label ?? '').trim();
  const headline = String(raw.headline ?? '').trim();
  const claimGuide = String(raw.claim_guide ?? '').trim();
  const verdict = String(raw.verdict ?? '').trim();
  const primaryUrl = safeUrl(raw.primary_url) || samples.find((s) => s.url)?.url || '';

  const searchText = [
    entity,
    status,
    statusLabel,
    headline,
    claimGuide,
    verdict,
    ...Object.keys(platformCounts),
    ...samples.map((s) => s.title),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return {
    id,
    key: String(raw.key ?? `aihot:${id}`),
    entity,
    bucket: String(raw.bucket ?? '').trim(),
    status,
    statusLabel,
    score: toFiniteNumber(raw.score, 0),
    headline,
    claimGuide,
    verdict,
    platforms: Math.max(0, Math.trunc(toFiniteNumber(raw.platforms, Object.keys(platformCounts).length))),
    platformCounts,
    mentions: Math.max(0, Math.trunc(toFiniteNumber(raw.mentions, samples.length))),
    recent2h: Math.max(0, Math.trunc(toFiniteNumber(raw.recent_2h, 0))),
    primaryUrl,
    samples,
    lastSignalAt: typeof raw.last_signal_at === 'string' ? raw.last_signal_at : undefined,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    searchText,
  };
}

function combineSignalWithTimeout(ms: number, outerSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(ms);
  const anyFn = (AbortSignal as unknown as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  if (outerSignal && typeof anyFn === 'function') {
    return anyFn([outerSignal, timeoutSignal]);
  }
  return outerSignal ?? timeoutSignal;
}

async function assertHotspotsNotRateLimited(lang: Lang): Promise<void> {
  const storedUntil = await storageGet<number>(DEALS_BACKOFF_UNTIL_KEY);
  const until = typeof storedUntil === 'number' ? storedUntil : 0;
  const remainingMs = until - Date.now();
  if (remainingMs > 0) {
    const waitSec = Math.max(1, Math.ceil(remainingMs / 1000));
    throw new Error(
      lang === 'zh'
        ? `请求过于频繁，请 ${waitSec} 秒后重试`
        : `Rate limited; please retry in ${waitSec}s`
    );
  }
}

async function handleHotspotsRateLimit(res: Response, lang: Lang): Promise<never> {
  const waitMs = parseRetryAfterMs(res.headers?.get?.('Retry-After') ?? null);
  await storageSet(DEALS_BACKOFF_UNTIL_KEY, Date.now() + waitMs);
  const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
  throw new Error(
    lang === 'zh'
      ? `请求过于频繁（HTTP 429），请 ${waitSec} 秒后重试`
      : `Rate limited (HTTP 429); retry in ${waitSec}s`
  );
}

export async function fetchAiHotspots(opts: {
  limit?: number;
  hours?: AiHotspotsHours;
  entity?: string;
  includeDead?: boolean;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  lang?: Lang;
} = {}): Promise<AiHotspotsResult> {
  const limit = Math.max(1, Math.min(30, Math.trunc(opts.limit ?? 30)));
  const hours: AiHotspotsHours = opts.hours ?? 48;
  const includeDead = Boolean(opts.includeDead);
  const entity = String(opts.entity ?? '').trim();
  const lang: Lang = opts.lang ?? 'zh';
  const querySignature = buildAiHotspotsQuerySignature({ limit, hours, includeDead, entity });
  const cacheKey = `${AI_HOTSPOTS_CACHE_PREFIX}:${hours}:${limit}:${includeDead ? 'dead' : 'live'}:${entity || 'all'}`;

  const cached = await storageGet<StoredAiHotspotsCache>(cacheKey);
  if (
    !opts.forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAt < AI_HOTSPOTS_CACHE_TTL_MS
  ) {
    return {
      ...cached.data,
      from304: false,
    };
  }

  await assertHotspotsNotRateLimited(lang);

  const params = new URLSearchParams({
    limit: String(limit),
    hours: String(hours),
  });
  if (includeDead) {
    params.set('include_dead', '1');
  }
  if (entity) {
    params.set('entity', entity);
  }
  const url = `${AI_HOTSPOTS_PLUGIN_URL}?${params.toString()}`;

  const headers: Record<string, string> = {};
  if (cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }

  let res = await fetch(url, {
    cache: 'no-store',
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    signal: combineSignalWithTimeout(12000, opts.signal),
  });

  if (res.status === 429) {
    await handleHotspotsRateLimit(res, lang);
  }

  if (res.status === 304) {
    if (cached) {
      const refreshedAt = Date.now();
      const updatedResult: AiHotspotsResult = {
        ...cached.data,
        fetchedAt: refreshedAt,
        from304: true,
      };
      await storageSet<StoredAiHotspotsCache>(cacheKey, {
        data: updatedResult,
        etag: cached.etag,
        fetchedAt: refreshedAt,
      });
      return updatedResult;
    }
    res = await fetch(url, {
      cache: 'no-store',
      signal: combineSignalWithTimeout(12000, opts.signal),
    });
    if (res.status === 429) {
      await handleHotspotsRateLimit(res, lang);
    }
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const rawJson = (await res.json()) as RawPluginHotspotsPayload & {
    data?: RawPluginHotspotsPayload;
  };
  const json: RawPluginHotspotsPayload =
    rawJson?.data && typeof rawJson.data === 'object' && !Array.isArray(rawJson.data)
      ? rawJson.data
      : rawJson;
  const rawItems = Array.isArray(json.items) ? json.items : [];
  const items = rawItems.map((it, idx) => normalizePluginItem(it, idx));
  const headerEtag = res.headers?.get?.('etag')?.trim() || '';
  const bodyEtag = typeof json.etag === 'string' ? json.etag.trim() : '';
  const etag = headerEtag || bodyEtag || null;
  const fetchedAt = Date.now();

  const result: AiHotspotsResult = {
    items,
    total: Math.max(items.length, Math.trunc(toFiniteNumber(json.total, items.length))),
    badgeCount: Math.max(0, Math.trunc(toFiniteNumber(json.badge_count, items.length))),
    limit,
    hours,
    includeDead: typeof json.include_dead === 'boolean' ? json.include_dead : includeDead,
    etag,
    updatedAt: typeof json.updated_at === 'string' ? json.updated_at : undefined,
    fetchedAt,
    from304: false,
    querySignature,
  };

  await storageSet<StoredAiHotspotsCache>(cacheKey, {
    data: result,
    etag,
    fetchedAt,
  });

  return result;
}

export async function fetchAiHotspotDetail(
  clusterId: number,
  opts: { forceRefresh?: boolean; signal?: AbortSignal; lang?: Lang } = {}
): Promise<AiHotspotDetail> {
  const id = Math.trunc(clusterId);
  const lang: Lang = opts.lang ?? 'zh';
  const mem = detailMemCache.get(id);
  if (
    !opts.forceRefresh &&
    mem &&
    Date.now() - mem.fetchedAt < AI_HOTSPOTS_DETAIL_CACHE_TTL_MS
  ) {
    return mem;
  }

  await assertHotspotsNotRateLimited(lang);

  const res = await fetch(`${AI_HOTSPOTS_DETAIL_BASE_URL}/${id}`, {
    cache: 'no-store',
    signal: combineSignalWithTimeout(10000, opts.signal),
  });

  if (res.status === 429) {
    await handleHotspotsRateLimit(res, lang);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const payload = (await res.json()) as RawHotspotDetailPayload & {
    data?: RawHotspotDetailPayload & RawHotspotDetailItem;
  };
  const container =
    payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? payload.data
      : payload;
  const raw = container.item ?? (container as unknown as RawHotspotDetailItem);
  const membersRaw = Array.isArray(raw.members)
    ? raw.members
    : Array.isArray(raw.samples)
      ? raw.samples
      : [];
  const members = membersRaw.map((m, idx) => normalizeSample(m, idx));
  const platformCounts = normalizePlatformCounts(raw.platform_counts);

  const detail: AiHotspotDetail = {
    id: Math.trunc(toFiniteNumber(raw.id, id)),
    clusterKey: String(raw.cluster_key ?? raw.key ?? `aihot:${id}`),
    entityName: String(raw.entity_name ?? raw.entity ?? '').trim() || 'AI',
    liveStatus: String(raw.live_status ?? raw.status ?? 'active_claim').trim(),
    hotScore: toFiniteNumber(raw.hot_score ?? raw.score, 0),
    headline: String(raw.headline_zh ?? raw.headline ?? '').trim(),
    claimGuide: String(raw.how_to_claim_zh ?? raw.claim_guide ?? '').trim(),
    verdict: String(raw.community_verdict_zh ?? raw.verdict ?? '').trim(),
    distinctPlatforms: Math.max(
      0,
      Math.trunc(toFiniteNumber(raw.distinct_platforms ?? raw.platforms, Object.keys(platformCounts).length))
    ),
    platformCounts,
    mentionCount: Math.max(
      0,
      Math.trunc(toFiniteNumber(raw.mention_count ?? raw.mentions, members.length))
    ),
    recent2hCount: Math.max(
      0,
      Math.trunc(toFiniteNumber(raw.recent_2h_count ?? raw.recent_2h, 0))
    ),
    expiredVotes: Math.max(0, Math.trunc(toFiniteNumber(raw.expired_votes, 0))),
    firstSeenAt: typeof raw.first_seen_at === 'string' ? raw.first_seen_at : undefined,
    lastSignalAt: typeof raw.last_signal_at === 'string' ? raw.last_signal_at : undefined,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    members,
    fetchedAt: Date.now(),
  };

  detailMemCache.set(id, detail);
  return detail;
}
