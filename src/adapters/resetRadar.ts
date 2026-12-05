import { getCached, RESET_CACHE_TTL_MS, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import type { BadgeTone, CardBadge, DetailBlock, FilterChip, Lang, RadarCard } from '../types/radar';

export type ResetKind = 'teaser' | 'reset' | 'card';
export type ResetStatus = 'pending' | 'reported' | 'landed' | 'expired';
export type ResetSubTab = 'all' | ResetKind | 'sources';

export interface ResetRelatedLink {
  label?: string;
  url?: string;
}

export interface ResetEntryRaw {
  id: string;
  origin?: string;
  kind?: string;
  status?: string;
  product?: string;
  productName?: string;
  vendorLabel?: string;
  title?: string;
  summary?: string;
  quote?: string;
  speaker?: string;
  sourceLabel?: string;
  sourceName?: string;
  plans?: string;
  timeWindow?: string;
  expiresAt?: string;
  url?: string;
  platform?: string;
  score?: number;
  dateDot?: string;
  timestampMs?: number;
  publishedCst?: string;
  firstSeenAt?: string;
  mergedCount?: number;
  relatedLinks?: ResetRelatedLink[];
  kindLabel?: string;
  statusLabel?: string;
}

export interface ResetSourceInfo {
  id: string;
  name: string;
  tier?: string;
  tierLabel?: string;
  adapter?: string;
  url?: string;
  products: string[];
  status?: string;
  statusLabel?: string;
  count: number;
  elapsedMs?: number;
  note?: string;
}

export interface ResetProductInfo {
  key: string;
  name: string;
  vendorLabel?: string;
  officialUrl?: string;
  count: number;
}

interface ResetPayload {
  generatedAt?: string;
  generatedCst?: string;
  stats?: {
    total?: number;
    sourcesTotal?: number;
    sourcesLive?: number;
  };
  products?: ResetProductInfo[];
  sources?: ResetSourceInfo[];
  entries?: ResetEntryRaw[];
}

export interface ResetEventVoteSummary {
  myVote: 'yes' | 'no' | null;
  yesCount: number;
  noCount: number;
}

export interface ResetRadarResult {
  cards: RadarCard[];
  productChips: FilterChip[];
  statusChips: FilterChip[];
  kindCounts: { all: number; teaser: number; reset: number; card: number };
  sources: ResetSourceInfo[];
  sourcesLive: number;
  sourcesTotal: number;
  generatedCst: string;
  totalCount: number;
  fetchedAt: number;
  voteMap?: Record<string, ResetEventVoteSummary>;
}

const RESET_EVENTS_URL = 'https://lalyvip.com/deal/api/resets/events?limit=200';
const RESET_SOURCES_URL = 'https://lalyvip.com/deal/api/resets/sources';
const RESET_PLATFORMS_URL = 'https://lalyvip.com/deal/api/resets/platforms';
const RESET_CACHE_KEY = 'cache:v2:reset:entries';

const KIND_LABELS: Record<Lang, Record<ResetKind, { text: string; tone: BadgeTone }>> = {
  zh: {
    teaser: { text: '预告', tone: 'blue' },
    reset: { text: '已重置', tone: 'accent' },
    card: { text: '重置卡', tone: 'purple' },
  },
  en: {
    teaser: { text: 'Teaser', tone: 'blue' },
    reset: { text: 'Reset', tone: 'accent' },
    card: { text: 'Card', tone: 'purple' },
  },
};

const STATUS_LABELS: Record<Lang, Record<ResetStatus, { text: string; tone: BadgeTone }>> = {
  zh: {
    pending: { text: '预告中', tone: 'warn' },
    reported: { text: '据反馈', tone: 'blue' },
    landed: { text: '已落地', tone: 'accent' },
    expired: { text: '已过期', tone: 'muted' },
  },
  en: {
    pending: { text: 'Pending', tone: 'warn' },
    reported: { text: 'Reported', tone: 'blue' },
    landed: { text: 'Landed', tone: 'accent' },
    expired: { text: 'Expired', tone: 'muted' },
  },
};

const STATUS_ORDER: ResetStatus[] = ['pending', 'reported', 'landed', 'expired'];

function normalizeResetKind(raw?: string): ResetKind {
  if (raw === 'reset' || raw === 'card' || raw === 'teaser') return raw;
  return 'teaser';
}

function normalizeResetStatus(raw?: string): ResetStatus {
  if (raw === 'pending' || raw === 'reported' || raw === 'landed' || raw === 'expired') return raw;
  if (raw === 'restored' || raw === 'active') return 'landed';
  return 'reported';
}

interface RawV2Event {
  event_key?: string;
  id?: string | number;
  product_key?: string;
  product?: string;
  product_name?: string;
  kind?: string;
  status?: string;
  title?: string;
  summary?: string;
  occurred_at?: string;
  invalid_at?: string | null;
  official_url?: string | null;
  plans?: string;
  time_window?: string;
  mention_count?: number;
  merged_count?: number;
  sources?: Array<{
    source?: string;
    distinct_platforms?: number;
    mention_count?: number;
    platform_counts?: Record<string, number>;
  }>;
  yes_count?: number;
  no_count?: number;
  my_vote?: 'yes' | 'no' | null;
  evidence?: {
    hot_score?: number;
    how_to_claim_zh?: string;
    community_verdict_zh?: string;
  };
}

interface RawV2Platform {
  product_key?: string;
  key?: string;
  name?: string;
  product_name?: string;
  vendor_label?: string;
  official_url?: string;
  plans?: string;
  applicable_plans?: string;
  window_rule?: string;
  window?: string;
}

interface RawV2Source {
  source_key?: string;
  id?: string;
  source_name?: string;
  name?: string;
  category?: string;
  status?: string;
  health?: string;
  last_sync_at?: string | null;
  fetched_count_24h?: number;
  count?: number;
  products?: string[];
}

function formatCstShort(iso?: string): string | undefined {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16).replace('T', ' ');
  const cst = new Date(ms + 8 * 3600_000);
  const y = cst.getUTCFullYear();
  const m = String(cst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(cst.getUTCDate()).padStart(2, '0');
  const hh = String(cst.getUTCHours()).padStart(2, '0');
  const mm = String(cst.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

async function fetchJsonSafe(url: string, accessToken?: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`重置雷达接口返回 ${res.status}`);
  }
  const ct = (res.headers?.get?.('content-type') ?? '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error('重置雷达接口返回了网页 HTML 而非 JSON');
  }
  return res.json();
}

function unwrapItemsList<T>(raw: unknown): T[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const data = obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
    ? (obj.data as Record<string, unknown>)
    : obj;
  if (Array.isArray(data.items)) return data.items as T[];
  if (Array.isArray(data.entries)) return data.entries as T[];
  return [];
}

function normalizeResetCard(entry: ResetEntryRaw, lang: Lang): RadarCard {
  const kind = normalizeResetKind(entry.kind);
  const status = normalizeResetStatus(entry.status);
  const kindMeta = KIND_LABELS[lang][kind];
  const statusMeta = STATUS_LABELS[lang][status];

  const badges: CardBadge[] = [
    { text: kindMeta.text, tone: kindMeta.tone },
    { text: statusMeta.text, tone: statusMeta.tone },
  ];
  if (entry.productName) {
    badges.push({ text: entry.productName, tone: 'muted' });
  }
  if (typeof entry.mergedCount === 'number' && entry.mergedCount > 1) {
    badges.push({
      text: lang === 'zh' ? `合并 ${entry.mergedCount} 源` : `${entry.mergedCount} sources`,
      tone: 'muted',
    });
  }

  const title = (entry.title || entry.productName || 'AI Reset').trim();
  const rawSummary = (entry.summary || '').trim();
  const summary = rawSummary && rawSummary !== title ? rawSummary : undefined;

  const metaLine = [
    entry.plans ? `${lang === 'zh' ? '范围: ' : 'Plans: '}${entry.plans}` : '',
    entry.publishedCst || entry.dateDot || '',
    entry.speaker || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const detailBlocks: DetailBlock[] = [];
  if (entry.quote && entry.quote.trim() && entry.quote.trim() !== rawSummary) {
    detailBlocks.push({
      label: lang === 'zh' ? '原文摘要' : 'Excerpt',
      text: entry.quote.trim(),
    });
  }
  if (entry.timeWindow && entry.timeWindow !== '未给明确时间窗') {
    detailBlocks.push({
      label: lang === 'zh' ? '时间窗' : 'Window',
      text: entry.timeWindow,
    });
  }
  if (entry.sourceLabel || entry.sourceName) {
    detailBlocks.push({
      label: lang === 'zh' ? '追踪信源' : 'Source',
      text: entry.sourceLabel || entry.sourceName || '',
    });
  }
  if (Array.isArray(entry.relatedLinks) && entry.relatedLinks.length > 1) {
    detailBlocks.push({
      label: lang === 'zh' ? '相关引用' : 'References',
      text: entry.relatedLinks
        .map((l) => [l.label, l.url].filter(Boolean).join(': '))
        .filter(Boolean)
        .join('；'),
    });
  }

  const createdAt =
    typeof entry.timestampMs === 'number' && entry.timestampMs > 0
      ? new Date(entry.timestampMs).toISOString()
      : entry.firstSeenAt;

  const vendor = entry.vendorLabel || entry.productName;
  const searchText = [
    title,
    vendor,
    entry.productName,
    entry.product,
    rawSummary,
    entry.quote,
    entry.speaker,
    entry.plans,
    entry.sourceLabel,
    entry.sourceName,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const safeResetId =
    String(entry.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9:._/-]/g, '-')
      .slice(0, 140) || 'item';

  return {
    id: `reset:${entry.id}`,
    favKey: `deal:reset:${safeResetId}`,
    title,
    vendor: vendor || undefined,
    badges,
    summary,
    metaLine: metaLine || undefined,
    detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
    url: safeUrl(entry.url),
    createdAt,
    expiresAt: entry.expiresAt || undefined,
    expired: status === 'expired',
    score: typeof entry.score === 'number' ? entry.score : undefined,
    filterKeys: {
      kind,
      status,
      category: entry.product || 'other',
    },
    searchText,
  };
}

export async function fetchResetRadar(
  opts: { forceRefresh?: boolean; lang?: Lang; accessToken?: string } = {}
): Promise<ResetRadarResult> {
  const lang: Lang = opts.lang ?? 'zh';
  let payload: (ResetPayload & { voteMap?: Record<string, ResetEventVoteSummary> }) | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<
      ResetPayload & { voteMap?: Record<string, ResetEventVoteSummary> }
    >(RESET_CACHE_KEY, RESET_CACHE_TTL_MS);
    if (cached && !cached.expired) {
      payload = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!payload) {
    const [eventsRes, sourcesRes, platformsRes] = await Promise.allSettled([
      fetchJsonSafe(RESET_EVENTS_URL, opts.accessToken),
      fetchJsonSafe(RESET_SOURCES_URL),
      fetchJsonSafe(RESET_PLATFORMS_URL),
    ]);
    if (eventsRes.status === 'rejected') {
      throw eventsRes.reason instanceof Error
        ? eventsRes.reason
        : new Error('重置雷达事件接口请求失败');
    }

    const platformList =
      platformsRes.status === 'fulfilled'
        ? unwrapItemsList<RawV2Platform>(platformsRes.value)
        : [];
    const platformMap = new Map<string, RawV2Platform>();
    const normalizedProducts: ResetProductInfo[] = [];
    for (const p of platformList) {
      const key = String(p.product_key ?? p.key ?? '').trim();
      const name = String(p.name ?? p.product_name ?? key).trim();
      if (!key || !name) continue;
      platformMap.set(key.toLowerCase(), p);
      normalizedProducts.push({
        key,
        name,
        vendorLabel: p.vendor_label,
        officialUrl: p.official_url,
        count: 0,
      });
    }

    const rawEvents = unwrapItemsList<RawV2Event>(eventsRes.value);
    const voteMap: Record<string, ResetEventVoteSummary> = {};
    for (const ev of rawEvents) {
      const id = String(ev.event_key ?? ev.id ?? '').trim();
      if (!id) continue;
      if (
        ev.my_vote === 'yes' ||
        ev.my_vote === 'no' ||
        typeof ev.yes_count === 'number' ||
        typeof ev.no_count === 'number'
      ) {
        voteMap[`reset:${id}`] = {
          myVote: ev.my_vote === 'yes' || ev.my_vote === 'no' ? ev.my_vote : null,
          yesCount: typeof ev.yes_count === 'number' ? ev.yes_count : 0,
          noCount: typeof ev.no_count === 'number' ? ev.no_count : 0,
        };
      }
    }
    const normalizedEntries: ResetEntryRaw[] = rawEvents
      .map((ev): ResetEntryRaw | null => {
        const id = String(ev.event_key ?? ev.id ?? '').trim();
        if (!id) return null;
        const productKey = String(ev.product_key ?? ev.product ?? 'other').trim() || 'other';
        const plat = platformMap.get(productKey.toLowerCase());
        const platformHosts = ev.sources?.[0]?.platform_counts
          ? Object.keys(ev.sources[0].platform_counts).slice(0, 4).join(' · ')
          : '';
        const occurredAt = typeof ev.occurred_at === 'string' ? ev.occurred_at : undefined;
        const tsMs = occurredAt ? Date.parse(occurredAt) : NaN;
        const mentionCount =
          typeof ev.mention_count === 'number'
            ? ev.mention_count
            : typeof ev.merged_count === 'number'
              ? ev.merged_count
              : undefined;

        return {
          id,
          kind: ev.kind,
          status: ev.status,
          product: productKey,
          productName:
            (typeof ev.product_name === 'string' && ev.product_name.trim()) ||
            (typeof plat?.name === 'string' && plat.name.trim()) ||
            productKey,
          vendorLabel: plat?.vendor_label || ev.product_name || undefined,
          title: ev.title,
          summary: ev.summary || ev.evidence?.community_verdict_zh || undefined,
          quote: ev.evidence?.how_to_claim_zh || undefined,
          sourceLabel: platformHosts || undefined,
          plans: ev.plans || plat?.applicable_plans || plat?.plans || undefined,
          timeWindow: ev.time_window || plat?.window_rule || plat?.window || undefined,
          expiresAt: typeof ev.invalid_at === 'string' ? ev.invalid_at : undefined,
          url: ev.official_url || plat?.official_url || 'https://lalyvip.com/reset/',
          score: typeof ev.evidence?.hot_score === 'number' ? ev.evidence.hot_score : undefined,
          timestampMs: Number.isFinite(tsMs) ? tsMs : undefined,
          publishedCst: formatCstShort(occurredAt),
          firstSeenAt: occurredAt,
          mergedCount: mentionCount,
        };
      })
      .filter((x): x is ResetEntryRaw => x !== null);

    const rawSources =
      sourcesRes.status === 'fulfilled'
        ? unwrapItemsList<RawV2Source>(sourcesRes.value)
        : [];
    const normalizedSources: ResetSourceInfo[] = rawSources.map((s) => {
      const id = String(s.source_key ?? s.id ?? '').trim();
      const name = String(s.source_name ?? s.name ?? id).trim() || id;
      const isOk = s.health === 'healthy' || s.status === 'active' || s.status === 'ok';
      return {
        id,
        name,
        tier: s.category,
        tierLabel: s.category || 'reset',
        products: Array.isArray(s.products) ? s.products : [],
        status: isOk ? 'ok' : String(s.status || 'warn'),
        statusLabel: s.health === 'healthy' ? '正常' : String(s.status || ''),
        count: Number(s.fetched_count_24h ?? s.count ?? 0) || 0,
        note: s.last_sync_at ? formatCstShort(s.last_sync_at) : undefined,
      };
    });

    payload = {
      generatedAt: new Date().toISOString(),
      generatedCst: formatCstShort(new Date().toISOString()),
      stats: {
        total: normalizedEntries.length,
        sourcesTotal: normalizedSources.length,
        sourcesLive: normalizedSources.filter((s) => s.status === 'ok').length,
      },
      products: normalizedProducts,
      sources: normalizedSources,
      entries: normalizedEntries,
      voteMap,
    };
    fetchedAt = await setCached(RESET_CACHE_KEY, payload);
  }

  const rawEntries = Array.isArray(payload.entries) ? payload.entries : [];
  const cards = rawEntries.map((e) => normalizeResetCard(e, lang));

  const kindCounts = {
    all: cards.length,
    teaser: cards.filter((c) => c.filterKeys.kind === 'teaser').length,
    reset: cards.filter((c) => c.filterKeys.kind === 'reset').length,
    card: cards.filter((c) => c.filterKeys.kind === 'card').length,
  };

  const productCountMap = new Map<string, number>();
  const productLabelMap = new Map<string, string>();
  for (let i = 0; i < cards.length; i += 1) {
    const c = cards[i];
    const k = c.filterKeys.category || 'other';
    productCountMap.set(k, (productCountMap.get(k) ?? 0) + 1);
    const label = rawEntries[i]?.productName?.trim();
    if (label && !productLabelMap.has(k)) {
      productLabelMap.set(k, label);
    }
  }

  const rawProducts = Array.isArray(payload.products) ? payload.products : [];
  const productChipsByKey = new Map<string, FilterChip>();
  for (const p of rawProducts) {
    const count = productCountMap.get(p.key) ?? p.count ?? 0;
    if (count > 0) {
      productChipsByKey.set(p.key, {
        key: p.key,
        label: p.name,
        count,
      });
    }
  }
  for (const [key, count] of productCountMap.entries()) {
    if (!productChipsByKey.has(key) && count > 0) {
      productChipsByKey.set(key, {
        key,
        label: productLabelMap.get(key) ?? key,
        count,
      });
    }
  }
  const productChips: FilterChip[] = Array.from(productChipsByKey.values()).sort(
    (a, b) => b.count - a.count
  );

  const statusCountMap = new Map<string, number>();
  for (const c of cards) {
    const st = c.filterKeys.status || 'reported';
    statusCountMap.set(st, (statusCountMap.get(st) ?? 0) + 1);
  }
  const statusChips: FilterChip[] = STATUS_ORDER.filter((st) => (statusCountMap.get(st) ?? 0) > 0).map(
    (st) => ({
      key: st,
      label: STATUS_LABELS[lang][st].text,
      count: statusCountMap.get(st) ?? 0,
      tone: STATUS_LABELS[lang][st].tone,
    })
  );

  const sources = Array.isArray(payload.sources) ? payload.sources : [];
  const sourcesLive =
    payload.stats?.sourcesLive ?? sources.filter((s) => s.status === 'ok').length;
  const sourcesTotal = payload.stats?.sourcesTotal ?? sources.length;

  return {
    cards,
    productChips,
    statusChips,
    kindCounts,
    sources,
    sourcesLive,
    sourcesTotal,
    generatedCst: String(payload.generatedCst || ''),
    totalCount: cards.length,
    fetchedAt,
    voteMap: payload.voteMap,
  };
}
