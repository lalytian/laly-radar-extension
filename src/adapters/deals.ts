import {
  DEALS_CACHE_TTL_MS,
  getCached,
  setCached,
  storageGet,
  storageRemove,
  storageSet,
} from '../lib/cache';
import { safeUrl } from '../lib/format';
import { pickLangText, translateDealCategory } from '../lib/i18n';
import { normalizePaginationMeta } from '../lib/pagination';
import type {
  CardBadge,
  DealSortMode,
  DetailBlock,
  FilterChip,
  Lang,
  PaginationMeta,
  RadarCard,
} from '../types/radar';

export type DealsSubTab = 'clues' | 'ai_hotspots' | 'raw' | 'must_grab';
export type DealsFetchableSubTab = 'clues' | 'must_grab';
export type DealQuickMode = 'all' | 'freebie' | 'social' | 'has_code';

export const DEALS_DEFAULT_MIN_SCORE = 4;
export const DEALS_CACHE_KEY_PREFIX = 'cache:v6:deals';
export const DEALS_BACKOFF_UNTIL_KEY = 'laly_deals_backoff_until_v1';

let dealsBackoffUntil = 0;

export function parseRetryAfterMs(raw: string | null, maxWaitMs = 120_000): number {
  const s = String(raw ?? '').trim();
  if (!s) return 2000;
  const secs = Number(s);
  if (Number.isFinite(secs) && secs >= 0) {
    return Math.max(2000, Math.min(maxWaitMs, Math.ceil(secs * 1000)));
  }
  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    return Math.max(2000, Math.min(maxWaitMs, ts - Date.now()));
  }
  return 2000;
}

export async function resetDealsBackoffForTest(): Promise<void> {
  dealsBackoffUntil = 0;
  await storageRemove(DEALS_BACKOFF_UNTIL_KEY);
}

async function assertNotRateLimited(lang: Lang): Promise<void> {
  const stored = await storageGet<number>(DEALS_BACKOFF_UNTIL_KEY);
  const until = Math.max(dealsBackoffUntil, typeof stored === 'number' ? stored : 0);
  const remainingMs = until - Date.now();
  if (remainingMs > 0) {
    dealsBackoffUntil = until;
    const waitSec = Math.max(1, Math.ceil(remainingMs / 1000));
    throw new Error(
      lang === 'zh'
        ? `请求过于频繁，请 ${waitSec} 秒后重试`
        : `Rate limited; please retry in ${waitSec}s`
    );
  }
}

async function handleRateLimitResponse(res: Response, lang: Lang): Promise<never> {
  const waitMs = parseRetryAfterMs(res.headers?.get?.('Retry-After') ?? null);
  const until = Date.now() + waitMs;
  dealsBackoffUntil = Math.max(dealsBackoffUntil, until);
  await storageSet(DEALS_BACKOFF_UNTIL_KEY, dealsBackoffUntil);
  const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
  throw new Error(
    lang === 'zh'
      ? `请求过于频繁（HTTP 429），请 ${waitSec} 秒后重试`
      : `Rate limited (HTTP 429); retry in ${waitSec}s`
  );
}

interface RawDeal {
  id: number | string;
  title?: string;
  title_zh?: string;
  title_en?: string;
  summary?: string;
  summary_zh?: string;
  summary_en?: string;
  vendor?: string;
  credit?: string;
  expires_at?: string | null;
  link?: string;
  category?: string;
  score?: number;
  risk?: string;
  warnings?: string[] | string | null;
  freebie?: boolean | number;
  status?: string;
  created_at?: string;
  published_at?: string | null;
  ai_note?: string;
  source_name?: string;
  platform?: string;
}

interface SlimDealsPayload {
  deals: RawDeal[];
  totals?: {
    all?: number;
    by_category?: Record<string, number>;
    by_vendor?: Record<string, number>;
    by_source?: Record<string, number>;
  };
  must_grab?: boolean;
  total?: number;
  limit?: number;
  offset?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
  has_prev?: boolean;
  has_more?: boolean;
  pagination?: PaginationMeta;
  raw_pool_hits?: number;
  raw_pool_total?: number;
}

export const DEALS_PAGE_SIZE = 50;

export interface DealsResult {
  cards: RadarCard[];
  categoryChips: FilterChip[];
  totalCount: number;
  matchedTotal: number;
  hasMore: boolean;
  nextOffset: number;
  pagination: PaginationMeta;
  querySignature: string;
  fetchedAt: number;
  mustGrab: boolean;
  subTab?: DealsFetchableSubTab;
  rawPoolHits?: number;
  rawPoolTotal?: number;
}

export function buildDealsQuerySignature(
  opts: {
    sort?: DealSortMode;
    category?: string;
    query?: string;
    quickMode?: DealQuickMode;
    page?: number;
    pageSize?: number;
  } = {}
): string {
  const sort = opts.sort ?? 'newest';
  const cat = opts.category && opts.category !== 'all' ? opts.category.trim() : 'all';
  const q = (opts.query ?? '').trim().toLowerCase();
  const quick = opts.quickMode ?? 'all';
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.max(1, Math.floor(opts.pageSize ?? DEALS_PAGE_SIZE));
  const base = quick === 'all' ? `${sort}|${cat}|${q}` : `${sort}|${cat}|${q}|${quick}`;
  if (page <= 1 && pageSize === DEALS_PAGE_SIZE) {
    return base;
  }
  return `${base}|p${page}:s${pageSize}`;
}

function trimCacheText(val?: string | null, maxLen = 600): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}

function slimDealsResponse(json: SlimDealsPayload): SlimDealsPayload {
  const rawDeals = Array.isArray(json.deals) ? json.deals : [];
  return {
    must_grab: Boolean(json.must_grab),
    total: typeof json.total === 'number' ? json.total : undefined,
    limit: typeof json.limit === 'number' ? json.limit : undefined,
    offset: typeof json.offset === 'number' ? json.offset : undefined,
    page: typeof json.page === 'number' ? json.page : undefined,
    page_size: typeof json.page_size === 'number' ? json.page_size : undefined,
    total_pages: typeof json.total_pages === 'number' ? json.total_pages : undefined,
    has_prev: typeof json.has_prev === 'boolean' ? json.has_prev : undefined,
    has_more: Boolean(json.has_more),
    pagination: json.pagination,
    raw_pool_hits: typeof json.raw_pool_hits === 'number' ? json.raw_pool_hits : undefined,
    raw_pool_total: typeof json.raw_pool_total === 'number' ? json.raw_pool_total : undefined,
    totals: {
      all: json.totals?.all,
      by_category: json.totals?.by_category ?? {},
    },
    deals: rawDeals.map((d) => {
      const title = trimCacheText(d.title, 260);
      const titleZhRaw = trimCacheText(d.title_zh, 260);
      const summary = trimCacheText(d.summary, 600);
      const summaryZhRaw = trimCacheText(d.summary_zh, 600);
      return {
        id: d.id,
        title,
        title_zh: titleZhRaw && titleZhRaw !== title ? titleZhRaw : undefined,
        title_en: trimCacheText(d.title_en, 260),
        summary,
        summary_zh: summaryZhRaw && summaryZhRaw !== summary ? summaryZhRaw : undefined,
        summary_en: trimCacheText(d.summary_en, 600),
        vendor: d.vendor,
        credit: d.credit,
        expires_at: d.expires_at,
        link: d.link,
        category: d.category,
        score: d.score,
        risk: d.risk,
        warnings: d.warnings,
        freebie: d.freebie,
        status: d.status,
        created_at: d.created_at,
        published_at: d.published_at,
        ai_note: trimCacheText(d.ai_note, 600),
        source_name: d.source_name,
        platform: d.platform,
      };
    }),
  };
}

function normalizeWarnings(warnings: RawDeal['warnings']): string {
  if (Array.isArray(warnings)) {
    return warnings.map((w) => String(w || '').trim()).filter(Boolean).join(' · ');
  }
  return String(warnings ?? '').trim();
}

export function isTelegramDeal(
  d: Pick<RawDeal, 'platform' | 'source_name' | 'link'>
): boolean {
  const plat = String(d.platform ?? '').trim().toLowerCase();
  if (plat === 'tg' || plat === 'telegram') return true;
  const src = String(d.source_name ?? '').trim().toLowerCase();
  if (src.startsWith('tg_') || src === 'telegram') return true;
  const link = String(d.link ?? '').trim().toLowerCase();
  return /^https?:\/\/(t\.me|telegram\.me)\//i.test(link);
}

function normalizeDealCard(d: RawDeal, subTab: DealsFetchableSubTab, lang: Lang): RadarCard {
  const rawRecord = d as unknown as Record<string, unknown>;
  const title =
    pickLangText(rawRecord, 'title', lang) || (lang === 'zh' ? '未命名线索' : 'Untitled Deal');
  const summary = pickLangText(rawRecord, 'summary', lang);
  const vendor = (d.vendor || '').trim();
  const category = (d.category || 'other').trim();
  const categoryLabel = translateDealCategory(category, lang);

  const isTg = isTelegramDeal(d);
  const badges: CardBadge[] = [{ text: categoryLabel, tone: 'accent' }];
  if (d.freebie) {
    badges.push({ text: lang === 'zh' ? '白嫖/免费' : 'Freebie', tone: 'blue' });
  }
  if (isTg) {
    badges.push({
      text: lang === 'zh' ? 'TG社媒·需核验' : 'TG Social · Verify',
      tone: 'warn',
    });
  }
  const normRisk = (d.risk || '').trim().toLowerCase();
  if (
    normRisk &&
    normRisk !== 'ok' &&
    normRisk !== 'low' &&
    normRisk !== 'none' &&
    !(isTg && normRisk === 'caution')
  ) {
    const riskText =
      normRisk === 'caution'
        ? lang === 'zh'
          ? '风险:需核验'
          : 'Risk:Caution'
        : normRisk === 'scam'
          ? lang === 'zh'
            ? '风险:高危'
            : 'Risk:Scam'
          : normRisk === 'expired'
            ? lang === 'zh'
              ? '已过期'
              : 'Expired'
            : lang === 'zh'
              ? `风险:${d.risk}`
              : `Risk:${d.risk}`;
    badges.push({
      text: riskText,
      tone: 'warn',
    });
  }

  const detailBlocks: DetailBlock[] = [];
  if (d.ai_note) {
    detailBlocks.push({
      label: lang === 'zh' ? 'AI 研判' : 'AI Note',
      text: String(d.ai_note).trim(),
    });
  }
  if (d.source_name || d.platform) {
    detailBlocks.push({
      label: lang === 'zh' ? '来源渠道' : 'Source',
      text: [d.platform, d.source_name].filter(Boolean).join(' · '),
    });
  }
  const timestamp = d.published_at || d.created_at || undefined;
  if (timestamp) {
    detailBlocks.push({
      label: lang === 'zh' ? '发布时间' : 'Published',
      text: String(timestamp).slice(0, 16).replace('T', ' '),
    });
  }

  const rawWarning = normalizeWarnings(d.warnings);
  const warningText = isTg
    ? rawWarning
      ? lang === 'zh'
        ? `TG社媒搬运 · ${rawWarning}`
        : `Telegram source · ${rawWarning}`
      : lang === 'zh'
        ? '来源为 Telegram 社媒频道搬运，请自行核验活动真伪与链接安全性。'
        : 'Sourced from a Telegram social channel. Please verify authenticity and link safety before proceeding.'
    : rawWarning;
  const metaLine = d.credit
    ? `${lang === 'zh' ? '额度：' : 'Credit: '}${String(d.credit).trim()}`
    : '';
  const searchText = [
    title,
    d.title,
    d.title_zh,
    d.title_en,
    vendor,
    summary,
    d.credit,
    categoryLabel,
    warningText,
    isTg ? 'telegram tg 社媒风险' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const safeDealId =
    String(d.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9:._/-]/g, '-')
      .slice(0, 140) || 'item';

  return {
    id: `deal:${subTab}:${d.id}`,
    claimKey: `deal:${safeDealId}`,
    favKey: `deal:${safeDealId}`,
    claimSourceTab: 'deals',
    title,
    vendor: vendor || undefined,
    badges,
    summary: summary || undefined,
    metaLine: metaLine || undefined,
    warningText: warningText || undefined,
    detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
    url: safeUrl(d.link),
    createdAt: timestamp,
    expiresAt: d.expires_at ?? undefined,
    score: typeof d.score === 'number' ? d.score : undefined,
    filterKeys: {
      category,
    },
    searchText,
  };
}

function buildCategoryChips(
  payload: SlimDealsPayload,
  cards: RadarCard[],
  lang: Lang,
  subTab: DealsFetchableSubTab,
  fallbackChips?: FilterChip[]
): FilterChip[] {
  const counts: Record<string, number> = {};
  const byCat = payload.totals?.by_category;
  const isCluesLike = subTab === 'clues';

  if (isCluesLike && byCat && Object.keys(byCat).length > 0) {
    for (const [k, v] of Object.entries(byCat)) {
      if (typeof v === 'number' && v > 0) counts[k] = v;
    }
  } else if (isCluesLike && fallbackChips && fallbackChips.length > 0) {
    return fallbackChips;
  } else if (cards.length > 0) {
    for (const c of cards) {
      const k = c.filterKeys.category || 'other';
      counts[k] = (counts[k] ?? 0) + 1;
    }
  } else if (byCat) {
    for (const [k, v] of Object.entries(byCat)) {
      if (typeof v === 'number' && v > 0) counts[k] = v;
    }
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key,
      label: translateDealCategory(key, lang),
      count,
    }));
}

function parseTs(iso?: string): number {
  if (!iso) return -1;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? -1 : ts;
}

export function sortDealCards(cards: RadarCard[], sortMode: DealSortMode): RadarCard[] {
  if (sortMode === 'server') {
    return cards;
  }
  const copy = [...cards];
  if (sortMode === 'newest') {
    return copy.sort((a, b) => {
      const ta = parseTs(a.createdAt);
      const tb = parseTs(b.createdAt);
      if (ta !== tb) return tb - ta;
      return (b.score ?? 0) - (a.score ?? 0);
    });
  }
  if (sortMode === 'score') {
    return copy.sort((a, b) => {
      const sa = a.score ?? -1;
      const sb = b.score ?? -1;
      if (sa !== sb) return sb - sa;
      return parseTs(b.createdAt) - parseTs(a.createdAt);
    });
  }
  // expires: active expiring soonest -> no expiry -> already expired
  const now = Date.now();
  const rankExpiry = (card: RadarCard): [number, number] => {
    const exp = parseTs(card.expiresAt);
    if (exp === -1) return [1, -parseTs(card.createdAt)];
    if (exp < now) return [2, -exp];
    return [0, exp];
  };
  return copy.sort((a, b) => {
    const [ga, va] = rankExpiry(a);
    const [gb, vb] = rankExpiry(b);
    if (ga !== gb) return ga - gb;
    return va - vb;
  });
}

function mapSortToServerParam(sort: DealSortMode): string {
  if (sort === 'score') return 'score';
  if (sort === 'server') return '';
  return 'newest';
}

function buildDealsPageUrl(
  subTab: DealsFetchableSubTab,
  opts: {
    offset: number;
    limit: number;
    page?: number;
    pageSize?: number;
    sort: DealSortMode;
    category: string;
    query: string;
    quickMode?: DealQuickMode;
    minScore?: number;
    includeTotals: boolean;
    cacheBust: string;
  }
): string {
  if (subTab === 'must_grab') {
    return `https://lalyvip.com/deal/api/deals?must_grab=1${opts.cacheBust}`;
  }
  const pageSize = Math.max(1, Math.floor(opts.pageSize ?? opts.limit));
  const page = Math.max(
    1,
    Math.floor(opts.page ?? Math.floor(opts.offset / pageSize) + 1)
  );
  const effOffset =
    typeof opts.page === 'number' ? (page - 1) * pageSize : Math.max(0, Math.floor(opts.offset));
  const parts: string[] = [];
  const serverSort = mapSortToServerParam(opts.sort);
  if (serverSort) {
    parts.push(`sort=${encodeURIComponent(serverSort)}`);
  }
  const minScore = opts.minScore ?? DEALS_DEFAULT_MIN_SCORE;
  if (typeof minScore === 'number' && minScore > 0) {
    parts.push(`min_score=${minScore}`);
  }
  if (opts.quickMode === 'freebie') {
    parts.push('freebie=1');
  } else if (opts.quickMode === 'social') {
    parts.push('direction=social');
  } else if (opts.quickMode === 'has_code') {
    parts.push('has_code=true');
  }
  if (opts.category && opts.category !== 'all') {
    parts.push(`category=${encodeURIComponent(opts.category)}`);
  }
  if (opts.query) {
    parts.push(`q=${encodeURIComponent(opts.query)}`);
  }
  parts.push(`page=${page}`);
  parts.push(`page_size=${pageSize}`);
  parts.push(`limit=${pageSize}`);
  parts.push(`offset=${effOffset}`);
  if (!opts.includeTotals || page >= 2 || effOffset > 0) {
    parts.push('include_totals=0');
  }
  return `https://lalyvip.com/deal/api/deals?${parts.join('&')}${opts.cacheBust}`;
}

export interface FetchDealsOptions {
  forceRefresh?: boolean;
  lang?: Lang;
  sort?: DealSortMode;
  category?: string;
  query?: string;
  quickMode?: DealQuickMode;
  minScore?: number;
  page?: number;
  pageSize?: number;
  limit?: number;
  includeTotals?: boolean;
  existingChips?: FilterChip[];
  existingTotalCount?: number;
  preserveExisting?: DealsResult | null;
}

export async function fetchDeals(
  subTab: DealsFetchableSubTab,
  opts: FetchDealsOptions = {}
): Promise<DealsResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const sort: DealSortMode = opts.sort ?? 'newest';
  const cleanCategory =
    opts.category && opts.category !== 'all' ? opts.category.trim() : 'all';
  const cleanQuery = (opts.query ?? '').trim();
  const quickMode: DealQuickMode = subTab === 'clues' ? (opts.quickMode ?? 'all') : 'all';
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(
    2000,
    Math.max(1, Math.floor(opts.pageSize ?? opts.limit ?? DEALS_PAGE_SIZE))
  );
  const offset = (page - 1) * pageSize;
  const querySignature = buildDealsQuerySignature({
    sort,
    category: cleanCategory,
    query: cleanQuery,
    quickMode,
    page,
    pageSize,
  });
  const isDefaultCacheable =
    subTab === 'must_grab' ||
    (subTab === 'clues' &&
      page === 1 &&
      pageSize === DEALS_PAGE_SIZE &&
      sort === 'newest' &&
      cleanCategory === 'all' &&
      !cleanQuery &&
      quickMode === 'all');

  const fallbackChips =
    opts.existingChips && opts.existingChips.length > 0
      ? opts.existingChips
      : opts.preserveExisting?.categoryChips;
  const fallbackTotalCount = Math.max(
    opts.existingTotalCount ?? 0,
    opts.preserveExisting?.totalCount ?? 0
  );
  const isCluesLike = subTab === 'clues';
  const includeTotals =
    opts.includeTotals !== undefined
      ? opts.includeTotals
      : !(
          isCluesLike &&
          ((page >= 2) || (!opts.forceRefresh && Boolean(fallbackChips && fallbackChips.length > 0)))
        );

  const cacheKey = `${DEALS_CACHE_KEY_PREFIX}:${subTab}`;
  const cacheBust = opts.forceRefresh ? `&_t=${Date.now()}` : '';
  const url = buildDealsPageUrl(subTab, {
    offset,
    limit: pageSize,
    page,
    pageSize,
    sort,
    category: cleanCategory,
    query: cleanQuery,
    quickMode,
    minScore: opts.minScore,
    includeTotals,
    cacheBust,
  });

  const cached = isDefaultCacheable
    ? await getCached<SlimDealsPayload>(cacheKey, DEALS_CACHE_TTL_MS)
    : null;

  let payload: SlimDealsPayload | null = null;
  let fetchedAt = Date.now();

  if (isDefaultCacheable && !opts.forceRefresh && cached && !cached.expired) {
    payload = cached.data;
    fetchedAt = cached.fetchedAt;
  }

  if (!payload) {
    await assertNotRateLimited(lang);
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });
    if (res.status === 429) {
      await handleRateLimitResponse(res, lang);
    }
    if (!res.ok) {
      throw new Error(`福利雷达接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as SlimDealsPayload;
    payload = slimDealsResponse(raw);
    if (
      isDefaultCacheable &&
      (!payload.totals?.by_category || Object.keys(payload.totals.by_category).length === 0) &&
      cached?.data?.totals
    ) {
      payload = {
        ...payload,
        totals: {
          all: payload.totals?.all ?? cached.data.totals.all,
          by_category: cached.data.totals.by_category ?? {},
        },
      };
    }
    if (isDefaultCacheable) {
      fetchedAt = await setCached(cacheKey, payload);
    }
  }

  const freshCards = payload.deals.map((d) => normalizeDealCard(d, subTab, lang));
  const categoryChips = buildCategoryChips(
    payload,
    freshCards,
    lang,
    subTab,
    fallbackChips
  );

  const isFilteredClues =
    isCluesLike &&
    (cleanCategory !== 'all' || Boolean(cleanQuery) || quickMode !== 'all');
  const matchedTotal = isCluesLike
    ? Math.max(payload.total ?? 0, freshCards.length)
    : freshCards.length;
  const totalCount = isCluesLike
    ? Math.max(
        payload.totals?.all ?? 0,
        !isFilteredClues ? (payload.total ?? 0) : 0,
        fallbackTotalCount,
        freshCards.length
      )
    : freshCards.length;

  let mergedCards = freshCards;
  let nextOffset = offset + freshCards.length;
  if (
    isCluesLike &&
    page === 1 &&
    opts.preserveExisting &&
    opts.preserveExisting.querySignature === querySignature &&
    opts.preserveExisting.cards.length > freshCards.length
  ) {
    const seenIds = new Set(freshCards.map((c) => c.id));
    mergedCards = [
      ...freshCards,
      ...opts.preserveExisting.cards.filter((c) => !seenIds.has(c.id)),
    ].slice(0, 500);
    nextOffset = Math.max(opts.preserveExisting.nextOffset, mergedCards.length);
  }

  const hasMore =
    isCluesLike &&
    (mergedCards.length > freshCards.length
      ? mergedCards.length < matchedTotal
      : Boolean(payload.has_more) || offset + freshCards.length < matchedTotal);

  const resolvedMatchedTotal =
    page > 1 ? matchedTotal : Math.max(matchedTotal, mergedCards.length);
  const pagination = normalizePaginationMeta({
    pagination: payload.pagination,
    page: payload.page,
    page_size: payload.page_size,
    total: isCluesLike ? resolvedMatchedTotal : freshCards.length,
    total_pages: payload.total_pages,
    limit: payload.limit,
    offset: payload.offset ?? offset,
    has_prev: payload.has_prev ?? page > 1,
    has_more: hasMore,
    requestedPage: page,
    requestedPageSize: pageSize,
    itemCount: freshCards.length,
  });

  return {
    cards: mergedCards,
    categoryChips,
    totalCount,
    matchedTotal: resolvedMatchedTotal,
    hasMore: pagination.has_more,
    nextOffset,
    pagination,
    querySignature,
    fetchedAt,
    mustGrab: Boolean(payload.must_grab) || subTab === 'must_grab',
    subTab,
    rawPoolHits: payload.raw_pool_hits,
    rawPoolTotal: payload.raw_pool_total,
  };
}

export async function fetchMoreDeals(
  prev: DealsResult,
  opts: Omit<FetchDealsOptions, 'forceRefresh' | 'preserveExisting'> & {
    subTab?: DealsFetchableSubTab;
  } = {}
): Promise<DealsResult> {
  const subTab: DealsFetchableSubTab = opts.subTab ?? prev.subTab ?? 'clues';
  const lang: Lang = opts.lang ?? 'zh';
  const sort: DealSortMode = opts.sort ?? 'newest';
  const cleanCategory =
    opts.category && opts.category !== 'all' ? opts.category.trim() : 'all';
  const cleanQuery = (opts.query ?? '').trim();
  const quickMode: DealQuickMode = subTab === 'clues' ? (opts.quickMode ?? 'all') : 'all';
  const limit = opts.limit ?? DEALS_PAGE_SIZE;

  await assertNotRateLimited(lang);

  const url = buildDealsPageUrl(subTab, {
    offset: prev.nextOffset,
    limit,
    sort,
    category: cleanCategory,
    query: cleanQuery,
    quickMode,
    minScore: opts.minScore,
    includeTotals: false,
    cacheBust: '',
  });

  const res = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (res.status === 429) {
    await handleRateLimitResponse(res, lang);
  }
  if (!res.ok) {
    throw new Error(`福利雷达接口返回 ${res.status}`);
  }
  const raw = (await res.json()) as SlimDealsPayload;
  const pagePayload = slimDealsResponse(raw);
  const fetchedAt = Date.now();
  const pageCards = pagePayload.deals.map((d) => normalizeDealCard(d, subTab, lang));

  const seenIds = new Set(prev.cards.map((c) => c.id));
  const appended = pageCards.filter((c) => !seenIds.has(c.id));
  const mergedCards = [...prev.cards, ...appended];
  const nextOffset = prev.nextOffset + pageCards.length;

  const isFiltered =
    cleanCategory !== 'all' || Boolean(cleanQuery) || quickMode !== 'all';
  const matchedTotal = Math.max(
    pagePayload.total ?? prev.matchedTotal,
    mergedCards.length
  );
  const totalCount = Math.max(
    pagePayload.totals?.all ?? 0,
    !isFiltered ? (pagePayload.total ?? 0) : 0,
    prev.totalCount,
    mergedCards.length
  );
  const hasMore =
    pageCards.length > 0 &&
    (Boolean(pagePayload.has_more) || mergedCards.length < matchedTotal);

  const pagination = normalizePaginationMeta({
    pagination: pagePayload.pagination,
    page: Math.max(1, Math.floor(prev.nextOffset / limit) + 1),
    page_size: limit,
    total: matchedTotal,
    limit,
    offset: prev.nextOffset,
    has_prev: prev.nextOffset > 0,
    has_more: hasMore,
    requestedPage: Math.max(1, Math.floor(prev.nextOffset / limit) + 1),
    requestedPageSize: limit,
    itemCount: pageCards.length,
  });

  return {
    cards: mergedCards,
    categoryChips: buildCategoryChips(
      pagePayload,
      mergedCards,
      lang,
      subTab,
      prev.categoryChips
    ),
    totalCount,
    matchedTotal,
    hasMore,
    nextOffset,
    pagination,
    querySignature: prev.querySignature,
    fetchedAt,
    mustGrab: false,
    subTab,
    rawPoolHits: pagePayload.raw_pool_hits ?? prev.rawPoolHits,
    rawPoolTotal: pagePayload.raw_pool_total ?? prev.rawPoolTotal,
  };
}
