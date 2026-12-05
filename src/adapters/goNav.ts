import { getCached, setCached } from '../lib/cache';
import type { Lang, RadarCard } from '../types/radar';
import {
  GO_BOARD_PAGE_SIZE,
  GO_CACHE_TTL_MS,
  GO_SEARCH_CACHE_TTL_MS,
  GO_SEARCH_LIMIT,
  GoSearchRateLimitError,
  NAV_CATALOG_V2_URL,
  buildGoBoardSignature,
  normalizeGoSiteCard,
  parseRetryAfterSeconds,
  type GoBoardPayload,
  type GoBoardResult,
  type GoMetaPayload,
  type GoMetaResult,
  type GoNavSort,
  type GoSearchPayload,
  type GoSearchResult,
  type GoSiteItem,
} from './goNav.parsers';

export * from './goNav.parsers';

export async function fetchGoMeta(
  opts: { forceRefresh?: boolean } = {}
): Promise<GoMetaResult> {
  const cacheKey = 'cache:v2:go:meta';
  let payload: GoMetaPayload | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<GoMetaPayload>(cacheKey, GO_CACHE_TTL_MS);
    if (cached && !cached.expired) {
      payload = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!payload) {
    const res = await fetch(`${NAV_CATALOG_V2_URL}?page=1&page_size=1`, {
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
      ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
    });
    if (res.status === 429) {
      throw new GoSearchRateLimitError(429, parseRetryAfterSeconds(res));
    }
    if (!res.ok) {
      throw new Error(`全量导航元数据接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as {
      boards?: import('./goNav.parsers').GoBoardMeta[];
      stats?: { active_total?: number };
      data?: { categories?: Array<{ key: string; label?: string; count: number }> };
      meta?: {
        total?: number;
        facets?: { boards?: Array<{ key: string; label?: string; count: number }> };
      };
    };
    const v2Boards = raw.meta?.facets?.boards ?? raw.data?.categories;
    if (Array.isArray(raw.boards)) {
      payload = { boards: raw.boards, stats: raw.stats };
    } else if (Array.isArray(v2Boards)) {
      payload = {
        boards: v2Boards
          .filter((b) => Boolean(b.key) && Number(b.count ?? 0) > 0)
          .map((b) => ({
            slug: b.key,
            name: b.label || b.key,
            count: Number(b.count ?? 0),
          })),
        stats: { active_total: Number(raw.meta?.total ?? 0) || undefined },
      };
    } else {
      payload = { boards: [] };
    }
    fetchedAt = await setCached(cacheKey, payload);
  }

  const boards = payload.boards ?? [];
  const activeTotal =
    typeof payload.stats?.active_total === 'number'
      ? payload.stats.active_total
      : boards.reduce((sum, b) => sum + (b.count || 0), 0);

  return {
    boards,
    activeTotal,
    fetchedAt,
  };
}

export async function fetchGoBoard(
  slug: string,
  opts: {
    category?: string;
    group?: string;
    sort?: GoNavSort;
    page?: number;
    limit?: number;
    forceRefresh?: boolean;
    lang?: Lang;
  } = {}
): Promise<GoBoardResult> {
  const cleanSlug = String(slug || '').trim() || 'all';
  const category = opts.category && opts.category !== 'all' ? opts.category.trim() : '';
  const group = opts.group && opts.group !== 'all' ? opts.group.trim() : '';
  const sort: GoNavSort = opts.sort ?? 'clicks';
  const page = opts.page && opts.page > 0 ? Math.floor(opts.page) : 1;
  const limit = opts.limit && opts.limit > 0 ? Math.floor(opts.limit) : GO_BOARD_PAGE_SIZE;
  const lang: Lang = opts.lang ?? 'zh';
  const querySignature = buildGoBoardSignature(cleanSlug, category || 'all', group || 'all', sort);
  const cacheKey = `cache:v2:go:board:${cleanSlug}:${category || '*'}:${group || '*'}:${sort}`;

  let payload: GoBoardPayload | null = null;
  let fetchedAt = Date.now();

  if (page === 1 && !opts.forceRefresh) {
    const cached = await getCached<GoBoardPayload>(cacheKey, GO_CACHE_TTL_MS);
    if (cached && !cached.expired) {
      payload = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!payload) {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(limit),
      sort,
    });
    if (cleanSlug && cleanSlug !== 'all') params.set('cat', cleanSlug);
    if (category) params.set('category', category);
    if (group) params.set('group', group);

    const res = await fetch(`${NAV_CATALOG_V2_URL}?${params.toString()}`, {
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
      ...(opts.forceRefresh || page > 1 ? { cache: 'no-store' as const } : {}),
    });
    if (res.status === 429) {
      throw new GoSearchRateLimitError(429, parseRetryAfterSeconds(res));
    }
    if (!res.ok) {
      throw new Error(`全量导航板块接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as {
      slug?: string;
      page?: number;
      limit?: number;
      total?: number;
      has_more?: boolean;
      items?: GoSiteItem[];
      data?: { items?: GoSiteItem[] };
      meta?: { page?: number; page_size?: number; total?: number; total_pages?: number };
    };
    const rawItems = Array.isArray(raw.items)
      ? raw.items
      : Array.isArray(raw.data?.items)
        ? raw.data!.items!
        : [];
    const curPage = Number(raw.page ?? raw.meta?.page ?? page) || page;
    const total = Number(raw.total ?? raw.meta?.total ?? rawItems.length) || rawItems.length;
    const totalPages = Number(raw.meta?.total_pages ?? 1) || 1;
    const hasMore =
      typeof raw.has_more === 'boolean' ? raw.has_more : curPage < totalPages;

    payload = {
      slug: raw.slug || cleanSlug,
      sort,
      page: curPage,
      limit: Number(raw.limit ?? raw.meta?.page_size ?? limit) || limit,
      total,
      has_more: hasMore,
      items: rawItems,
    };
    if (page === 1) {
      fetchedAt = await setCached(cacheKey, payload);
    }
  }

  const seenIds = new Set<number>();
  const cards: RadarCard[] = [];
  for (const item of payload.items) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    cards.push(normalizeGoSiteCard(item, lang));
  }

  return {
    slug: cleanSlug,
    category,
    group,
    sort,
    querySignature,
    page: payload.page,
    limit: payload.limit,
    total: payload.total,
    hasMore: payload.has_more,
    cards,
    fetchedAt,
  };
}

export async function fetchMoreGoBoard(
  current: GoBoardResult,
  opts: { lang?: Lang } = {}
): Promise<GoBoardResult> {
  if (!current.hasMore) return current;
  const next = await fetchGoBoard(current.slug, {
    category: current.category,
    group: current.group,
    sort: current.sort,
    page: current.page + 1,
    limit: current.limit,
    forceRefresh: true,
    lang: opts.lang ?? 'zh',
  });
  const seen = new Set(current.cards.map((c) => c.id));
  const merged = [...current.cards];
  for (const card of next.cards) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      merged.push(card);
    }
  }
  return {
    ...next,
    cards: merged,
    fetchedAt: next.fetchedAt,
  };
}

const goSearchMemCache = new Map<string, { payload: GoSearchPayload; fetchedAt: number }>();
let goSearchCooldownUntil = 0;

export function clearGoSearchCache(): void {
  goSearchMemCache.clear();
}

export function resetGoNavCachesForTest(): void {
  goSearchMemCache.clear();
  goSearchCooldownUntil = 0;
}

export async function searchGoNav(
  query: string,
  opts: {
    board?: string;
    limit?: number;
    signal?: AbortSignal;
    lang?: Lang;
    bypassCache?: boolean;
  } = {}
): Promise<GoSearchResult> {
  const q = String(query ?? '').trim();
  const board = opts.board && opts.board !== 'all' ? opts.board.trim() : '';
  const limit = opts.limit && opts.limit > 0 ? Math.floor(opts.limit) : GO_SEARCH_LIMIT;
  const lang: Lang = opts.lang ?? 'zh';

  if (!q) {
    return { q: '', board, count: 0, cards: [], fromCache: false, fetchedAt: Date.now() };
  }

  const memKey = `${q.toLowerCase()}|${board}|${limit}`;
  if (!opts.bypassCache) {
    const hit = goSearchMemCache.get(memKey);
    if (hit && Date.now() - hit.fetchedAt < GO_SEARCH_CACHE_TTL_MS) {
      return {
        q: hit.payload.q || q,
        board,
        count: hit.payload.count,
        cards: hit.payload.items.map((item) => normalizeGoSiteCard(item, lang)),
        fromCache: true,
        fetchedAt: hit.fetchedAt,
      };
    }
  }

  if (Date.now() < goSearchCooldownUntil) {
    const remainSec = Math.max(1, Math.ceil((goSearchCooldownUntil - Date.now()) / 1000));
    throw new GoSearchRateLimitError(429, remainSec);
  }

  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort(opts.signal?.reason);
  };
  if (opts.signal) {
    if (opts.signal.aborted) {
      controller.abort(opts.signal.reason);
    } else {
      opts.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutId = globalThis.setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, 12000);

  try {
    const params = new URLSearchParams({
      q,
      page: '1',
      page_size: String(limit),
    });
    if (board) params.set('cat', board);

    const res = await fetch(`${NAV_CATALOG_V2_URL}?${params.toString()}`, {
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.status === 429) {
      const retryAfter = parseRetryAfterSeconds(res);
      goSearchCooldownUntil = Date.now() + retryAfter * 1000;
      throw new GoSearchRateLimitError(429, retryAfter);
    }
    if (!res.ok) {
      throw new Error(`全量导航检索返回 ${res.status}`);
    }

    const raw = (await res.json()) as {
      q?: string;
      board?: string;
      count?: number;
      items?: GoSiteItem[];
      data?: { items?: GoSiteItem[] };
      meta?: { total?: number };
    };
    const items = Array.isArray(raw.items)
      ? raw.items
      : Array.isArray(raw.data?.items)
        ? raw.data!.items!
        : [];
    const payload: GoSearchPayload = {
      q: raw.q || q,
      board: raw.board ?? board,
      count: Number(raw.count ?? raw.meta?.total ?? items.length) || items.length,
      items,
    };
    const fetchedAt = Date.now();
    if (goSearchMemCache.size >= 60) {
      const oldestKey = goSearchMemCache.keys().next().value;
      if (oldestKey !== undefined) {
        goSearchMemCache.delete(oldestKey);
      }
    }
    goSearchMemCache.set(memKey, { payload, fetchedAt });

    return {
      q: payload.q,
      board,
      count: payload.count,
      cards: items.map((item) => normalizeGoSiteCard(item, lang)),
      fromCache: false,
      fetchedAt,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}
