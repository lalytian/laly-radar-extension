import {
  DEALS_CACHE_TTL_MS,
  getCached,
  setCached,
  storageGet,
  storageRemove,
  storageSet,
} from '../lib/cache';
import { normalizePaginationMeta } from '../lib/pagination';
import type { DealSortMode, Lang } from '../types/radar';
import {
  DEALS_BACKOFF_UNTIL_KEY,
  DEALS_CACHE_KEY_PREFIX,
  DEALS_PAGE_SIZE,
  RADAR_COUNTS_CACHE_KEY,
  RADAR_COUNTS_URL,
  buildCategoryChips,
  buildDealsPageUrl,
  buildDealsQuerySignature,
  isDealsPagedSubTab,
  type DealQuickMode,
  type DealsFetchableSubTab,
  type DealsResult,
  type FetchDealsOptions,
  type RadarCounts,
  type SlimDealsPayload,
} from './deals.filters';
import { normalizeDealCard, slimDealsResponse } from './deals.parsers';

export * from './deals.filters';
export { isTelegramDeal } from './deals.parsers';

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

export async function fetchRadarCounts(
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<RadarCounts> {
  const lang: Lang = opts.lang ?? 'zh';
  const cached = await getCached<RadarCounts>(RADAR_COUNTS_CACHE_KEY, DEALS_CACHE_TTL_MS);
  if (!opts.forceRefresh && cached && !cached.expired) {
    return { ...cached.data, fetchedAt: cached.fetchedAt };
  }
  await assertNotRateLimited(lang);
  const url = opts.forceRefresh ? `${RADAR_COUNTS_URL}?_t=${Date.now()}` : RADAR_COUNTS_URL;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (res.status === 429) {
    await handleRateLimitResponse(res, lang);
  }
  if (!res.ok) {
    throw new Error(`雷达计数接口返回 ${res.status}`);
  }
  const raw = (await res.json()) as {
    ok?: boolean;
    data?: Partial<RadarCounts>;
  } & Partial<RadarCounts>;
  const data = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  const normalized: RadarCounts = {
    mustgrab: typeof data?.mustgrab === 'number' ? data.mustgrab : 0,
    hotspots: typeof data?.hotspots === 'number' ? data.hotspots : 0,
    games: typeof data?.games === 'number' ? data.games : 0,
    tools: typeof data?.tools === 'number' ? data.tools : 0,
    clues: typeof data?.clues === 'number' ? data.clues : 0,
    clues_full: typeof data?.clues_full === 'number' ? data.clues_full : undefined,
    vendor: typeof data?.vendor === 'number' ? data.vendor : undefined,
    raw: typeof data?.raw === 'number' ? data.raw : 0,
    fetchedAt: Date.now(),
  };
  normalized.fetchedAt = await setCached(RADAR_COUNTS_CACHE_KEY, normalized);
  return normalized;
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
  const isPagedPool = isDealsPagedSubTab(subTab);
  const isDefaultCacheable =
    subTab === 'must_grab' ||
    (isPagedPool &&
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
  const includeTotals =
    opts.includeTotals !== undefined
      ? opts.includeTotals
      : !(
          isPagedPool &&
          (page >= 2 || (!opts.forceRefresh && Boolean(fallbackChips && fallbackChips.length > 0)))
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
    lang,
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
    const headers: Record<string, string> = {};
    if (isDefaultCacheable && cached?.data?.etag && !opts.forceRefresh) {
      headers['If-None-Match'] = cached.data.etag;
    }
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
    });
    if (res.status === 429) {
      await handleRateLimitResponse(res, lang);
    }
    if (res.status === 304 && cached?.data) {
      payload = cached.data;
      fetchedAt = await setCached(cacheKey, cached.data);
    } else {
      if (!res.ok) {
        throw new Error(`福利雷达接口返回 ${res.status}`);
      }
      const raw = await res.json();
      payload = slimDealsResponse(raw);
      const nextEtag = res.headers?.get?.('etag')?.trim() || undefined;
      if (nextEtag) {
        payload.etag = nextEtag;
      }
      const needsTotalsFallback =
        subTab === 'games' || subTab === 'tools'
          ? !payload.totals?.by_subcat || Object.keys(payload.totals.by_subcat).length === 0
          : !payload.totals?.by_category || Object.keys(payload.totals.by_category).length === 0;
      if (isDefaultCacheable && needsTotalsFallback && cached?.data?.totals) {
        payload = {
          ...payload,
          totals: {
            all: payload.totals?.all ?? cached.data.totals.all,
            by_category: payload.totals?.by_category ?? cached.data.totals.by_category ?? {},
            by_pool: payload.totals?.by_pool ?? cached.data.totals.by_pool,
            by_subcat: payload.totals?.by_subcat ?? cached.data.totals.by_subcat,
          },
        };
      }
      if (isDefaultCacheable) {
        fetchedAt = await setCached(cacheKey, payload);
      }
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

  const isFilteredPaged =
    isPagedPool &&
    (cleanCategory !== 'all' || Boolean(cleanQuery) || quickMode !== 'all');
  const matchedTotal = isPagedPool
    ? Math.max(payload.total ?? 0, freshCards.length)
    : freshCards.length;
  const poolTotalFromTotals =
    payload.totals?.by_pool && typeof payload.totals.by_pool[subTab] === 'number'
      ? payload.totals.by_pool[subTab]
      : payload.totals?.all ?? 0;
  const totalCount = isPagedPool
    ? Math.max(
        poolTotalFromTotals,
        !isFilteredPaged ? (payload.total ?? 0) : 0,
        fallbackTotalCount,
        freshCards.length
      )
    : freshCards.length;

  let mergedCards = freshCards;
  let nextOffset = offset + freshCards.length;
  if (
    isPagedPool &&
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
    isPagedPool &&
    (mergedCards.length > freshCards.length
      ? mergedCards.length < matchedTotal
      : Boolean(payload.has_more) || offset + freshCards.length < matchedTotal);

  const resolvedMatchedTotal =
    page > 1 ? matchedTotal : Math.max(matchedTotal, mergedCards.length);
  const pagination = normalizePaginationMeta({
    pagination: payload.pagination,
    page: payload.page,
    page_size: payload.page_size,
    total: isPagedPool ? resolvedMatchedTotal : freshCards.length,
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
    byPool: payload.totals?.by_pool ?? undefined,
    bySubcat: payload.totals?.by_subcat ?? undefined,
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
  const poolTotalFromTotals =
    pagePayload.totals?.by_pool && typeof pagePayload.totals.by_pool[subTab] === 'number'
      ? pagePayload.totals.by_pool[subTab]
      : pagePayload.totals?.all ?? 0;
  const totalCount = Math.max(
    poolTotalFromTotals,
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
    byPool: pagePayload.totals?.by_pool ?? prev.byPool,
    bySubcat: pagePayload.totals?.by_subcat ?? prev.bySubcat,
    rawPoolHits: pagePayload.raw_pool_hits ?? prev.rawPoolHits,
    rawPoolTotal: pagePayload.raw_pool_total ?? prev.rawPoolTotal,
  };
}
