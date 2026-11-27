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
}

const RESET_ENTRIES_URL = 'https://lalyvip.com/reset/data/entries.json';
const RESET_CACHE_KEY = 'cache:v1:reset:entries';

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
  return 'reported';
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
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<ResetRadarResult> {
  const lang: Lang = opts.lang ?? 'zh';
  let payload: ResetPayload | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<ResetPayload>(RESET_CACHE_KEY, RESET_CACHE_TTL_MS);
    if (cached && !cached.expired) {
      payload = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!payload) {
    const res = await fetch(RESET_ENTRIES_URL, {
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`重置雷达接口返回 ${res.status}`);
    }
    payload = (await res.json()) as ResetPayload;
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
  for (const c of cards) {
    const k = c.filterKeys.category || 'other';
    productCountMap.set(k, (productCountMap.get(k) ?? 0) + 1);
  }

  const rawProducts = Array.isArray(payload.products) ? payload.products : [];
  const productChips: FilterChip[] =
    rawProducts.length > 0
      ? rawProducts
          .map((p) => ({
            key: p.key,
            label: p.name,
            count: productCountMap.get(p.key) ?? p.count ?? 0,
          }))
          .filter((c) => c.count > 0)
          .sort((a, b) => b.count - a.count)
      : Array.from(productCountMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([key, count]) => ({ key, label: key, count }));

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
  };
}
