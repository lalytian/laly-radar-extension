import { getCached, setCached } from '../lib/cache';
import { normalizeSiteKey } from '../lib/favorites';
import { safeUrl } from '../lib/format';
import type { CardBadge, Lang, RadarCard } from '../types/radar';

export const GO_BASE_URL = 'https://lalyvip.com/go';
export const GO_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes (within 15-30m spec)
export const GO_BOARD_PAGE_SIZE = 96;
export const GO_SEARCH_CACHE_TTL_MS = 60 * 1000; // 60 seconds in-memory cache
export const GO_SEARCH_LIMIT = 50;

export interface GoGroupMeta {
  name: string;
  count: number;
}

export interface GoCategoryMeta {
  name: string;
  count: number;
  groups?: GoGroupMeta[];
}

export interface GoBoardMeta {
  slug: string;
  name: string;
  emoji?: string;
  count: number;
  has_two_tier?: boolean;
  categories?: GoCategoryMeta[];
  groups?: GoGroupMeta[];
}

export interface GoMetaPayload {
  boards: GoBoardMeta[];
  stats?: {
    active_total?: number;
    [key: string]: unknown;
  };
}

export interface GoMetaResult {
  boards: GoBoardMeta[];
  activeTotal: number;
  fetchedAt: number;
}

export interface GoSiteItem {
  id: number;
  board_slug: string;
  category_name?: string;
  group_name?: string;
  name: string;
  url: string;
  url_norm?: string;
  desc?: string;
  health_status?: string;
  pinned?: number | boolean;
  clicks?: number;
  icon_url?: string;
}

export interface GoBoardPayload {
  slug: string;
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
  items: GoSiteItem[];
}

export interface GoBoardResult {
  slug: string;
  category: string;
  group: string;
  querySignature: string;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  cards: RadarCard[];
  fetchedAt: number;
}

export interface GoSearchPayload {
  q: string;
  board?: string | null;
  count: number;
  items: GoSiteItem[];
}

export interface GoSearchResult {
  q: string;
  board: string;
  count: number;
  cards: RadarCard[];
  fromCache: boolean;
  fetchedAt: number;
}

export interface MergedNavSearchResult {
  goCards: RadarCard[];
  fuliCards: RadarCard[];
  allCards: RadarCard[];
  totalCount: number;
}

export class GoSearchRateLimitError extends Error {
  readonly status: number;
  readonly retryAfterSec: number;

  constructor(status: number, retryAfterSec: number, message?: string) {
    super(message ?? `全量索引请求限流 (${status})，请 ${retryAfterSec} 秒后重试`);
    this.name = 'GoSearchRateLimitError';
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

function parseRetryAfterSeconds(res: Response, fallbackSec = 2): number {
  const raw = res.headers?.get?.('Retry-After');
  if (!raw) return fallbackSec;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return Math.min(60, Math.max(1, Math.ceil(num)));
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.min(60, Math.max(1, Math.ceil((dateMs - Date.now()) / 1000)));
  }
  return fallbackSec;
}

/**
 * Resolve laly-go icon_url relative to https://lalyvip.com/go so `/assets/icons/...`
 * maps to `https://lalyvip.com/go/assets/icons/...` (never root `/assets/icons/...`).
 */
export function resolveGoIconUrl(iconUrl?: string): string | undefined {
  const raw = String(iconUrl ?? '').trim();
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/go/')) return `https://lalyvip.com${raw}`;
  if (raw.startsWith('/')) return `${GO_BASE_URL}${raw}`;
  return `${GO_BASE_URL}/${raw}`;
}

export function normalizeUrlForDedup(url?: string): string {
  const raw = String(url ?? '').trim().toLowerCase();
  if (!raw) return '';
  return raw
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

/**
 * Split query on whitespace and CJK/ASCII boundaries so glued phrases
 * like `付费vpn` match `['付费', 'vpn']` consistently with `付费 vpn`.
 */
export function tokenizeNavQuery(query: string): string[] {
  const clean = String(query ?? '').trim().toLowerCase();
  if (!clean) return [];
  const spaced = clean
    .replace(/([\u4e00-\u9fff])([a-z0-9])/gi, '$1 $2')
    .replace(/([a-z0-9])([\u4e00-\u9fff])/gi, '$1 $2');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of spaced.split(/[\s,，、/|]+/)) {
    const tok = part.trim();
    if (tok && !seen.has(tok)) {
      seen.add(tok);
      out.push(tok);
    }
  }
  return out;
}

export function matchesNavTokens(searchText: string, query: string): boolean {
  const tokens = tokenizeNavQuery(query);
  if (tokens.length === 0) return true;
  const hay = searchText.toLowerCase();
  return tokens.every((tok) => hay.includes(tok));
}

export function buildGoBoardSignature(
  slug: string,
  category = 'all',
  group = 'all'
): string {
  return `${slug}|${category || 'all'}|${group || 'all'}`;
}

function normalizeGoSiteCard(item: GoSiteItem, lang: Lang): RadarCard {
  const title = item.name?.trim() || (lang === 'zh' ? '未命名站点' : 'Untitled Site');
  const desc = item.desc?.trim() || '';
  const groupLabel = item.group_name?.trim() || item.category_name?.trim() || item.board_slug;
  const catLabel = item.category_name?.trim() || '';

  const badges: CardBadge[] = [];
  if (groupLabel) {
    badges.push({ text: groupLabel, tone: 'accent' });
  }
  if (catLabel && catLabel !== groupLabel) {
    badges.push({ text: catLabel, tone: 'muted' });
  }
  if (item.pinned) {
    badges.push({ text: lang === 'zh' ? '置顶' : 'Pinned', tone: 'warn' });
  }

  const tags = [item.group_name, item.category_name]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);

  return {
    id: `go:${item.id}`,
    title,
    badges,
    summary: desc || undefined,
    metaLine:
      typeof item.clicks === 'number' && item.clicks > 0
        ? `${lang === 'zh' ? '热度 ' : 'Clicks '}${item.clicks}`
        : undefined,
    url: safeUrl(item.url),
    iconUrl: resolveGoIconUrl(item.icon_url),
    pinned: Boolean(item.pinned),
    clicks: item.clicks ?? 0,
    categoryName: groupLabel,
    favKey: normalizeSiteKey(item.url, item.id),
    filterKeys: {
      category: item.board_slug,
      boards: [item.board_slug],
      kind: 'go',
      tags,
    },
    searchText: [
      title,
      desc,
      item.url,
      item.url_norm,
      item.board_slug,
      item.category_name,
      item.group_name,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}

export async function fetchGoMeta(
  opts: { forceRefresh?: boolean } = {}
): Promise<GoMetaResult> {
  const cacheKey = 'cache:v1:go:meta';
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
    const res = await fetch(`${GO_BASE_URL}/api/meta`, {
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
    const raw = (await res.json()) as GoMetaPayload;
    payload = {
      boards: Array.isArray(raw.boards) ? raw.boards : [],
      stats: raw.stats,
    };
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
    page?: number;
    limit?: number;
    forceRefresh?: boolean;
    lang?: Lang;
  } = {}
): Promise<GoBoardResult> {
  const cleanSlug = String(slug || '').trim() || 'ai';
  const category = opts.category && opts.category !== 'all' ? opts.category.trim() : '';
  const group = opts.group && opts.group !== 'all' ? opts.group.trim() : '';
  const page = opts.page && opts.page > 0 ? Math.floor(opts.page) : 1;
  const limit = opts.limit && opts.limit > 0 ? Math.floor(opts.limit) : GO_BOARD_PAGE_SIZE;
  const lang: Lang = opts.lang ?? 'zh';
  const querySignature = buildGoBoardSignature(cleanSlug, category || 'all', group || 'all');
  const cacheKey = `cache:v1:go:board:${cleanSlug}:${category || '*'}:${group || '*'}`;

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
      limit: String(limit),
    });
    if (category) params.set('category', category);
    if (group) params.set('group', group);

    const res = await fetch(
      `${GO_BASE_URL}/api/boards/${encodeURIComponent(cleanSlug)}?${params.toString()}`,
      {
        credentials: 'omit',
        signal: AbortSignal.timeout(15000),
        ...(opts.forceRefresh || page > 1 ? { cache: 'no-store' as const } : {}),
      }
    );
    if (res.status === 429) {
      throw new GoSearchRateLimitError(429, parseRetryAfterSeconds(res));
    }
    if (!res.ok) {
      throw new Error(`全量导航板块接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as GoBoardPayload;
    payload = {
      slug: raw.slug || cleanSlug,
      page: typeof raw.page === 'number' ? raw.page : page,
      limit: typeof raw.limit === 'number' ? raw.limit : limit,
      total: typeof raw.total === 'number' ? raw.total : Array.isArray(raw.items) ? raw.items.length : 0,
      has_more: Boolean(raw.has_more),
      items: Array.isArray(raw.items) ? raw.items : [],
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
      limit: String(limit),
    });
    if (board) params.set('board', board);

    const res = await fetch(`${GO_BASE_URL}/api/search?${params.toString()}`, {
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

    const raw = (await res.json()) as GoSearchPayload;
    const items = Array.isArray(raw.items) ? raw.items : [];
    const payload: GoSearchPayload = {
      q: raw.q || q,
      board: raw.board ?? board,
      count: typeof raw.count === 'number' ? raw.count : items.length,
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

function withSourceBadge(card: RadarCard, label: string, tone: 'accent' | 'blue'): RadarCard {
  const existing = card.badges.filter((b) => b.text !== label);
  return {
    ...card,
    badges: [{ text: label, tone }, ...existing],
  };
}

/**
 * Merge local Fuli matches and remote /go/api/search hits, deduplicating by
 * normalized URL (strip https?://, www., trailing /) while keeping the Fuli
 * record or whichever entry has the richer description.
 */
export function mergeNavSearchResults(
  fuliCards: RadarCard[],
  goCards: RadarCard[],
  lang: Lang = 'zh'
): MergedNavSearchResult {
  const goLabel = lang === 'zh' ? '全量' : 'Full';
  const fuliLabel = lang === 'zh' ? '福利' : 'Fuli';

  const fuliByUrl = new Map<string, RadarCard>();
  const fuliOrder: RadarCard[] = [];
  for (const card of fuliCards) {
    const key = normalizeUrlForDedup(card.url) || card.id;
    if (fuliByUrl.has(key)) continue;
    const tagged = withSourceBadge(card, fuliLabel, 'accent');
    fuliByUrl.set(key, tagged);
    fuliOrder.push(tagged);
  }

  const seenGoUrls = new Set<string>();
  const dropFromFuli = new Set<string>();
  const goResult: RadarCard[] = [];

  for (const card of goCards) {
    const key = normalizeUrlForDedup(card.url) || card.id;
    if (seenGoUrls.has(key)) continue;
    seenGoUrls.add(key);

    const taggedGo = withSourceBadge(card, goLabel, 'blue');
    const fuliMatch = fuliByUrl.get(key);
    if (!fuliMatch) {
      goResult.push(taggedGo);
      continue;
    }

    const fuliLen = (fuliMatch.summary ?? '').trim().length;
    const goLen = (taggedGo.summary ?? '').trim().length;

    // Prefer existing Fuli match unless Fuli has no summary or Go description is clearly fuller
    if (fuliLen > 0 && goLen < fuliLen + 8) {
      if (!fuliMatch.iconUrl && taggedGo.iconUrl) {
        fuliMatch.iconUrl = taggedGo.iconUrl;
      }
      continue;
    }

    dropFromFuli.add(key);
    goResult.push(taggedGo);
  }

  const fuliResult = fuliOrder.filter(
    (card) => !dropFromFuli.has(normalizeUrlForDedup(card.url) || card.id)
  );
  const allCards = [...goResult, ...fuliResult];

  return {
    goCards: goResult,
    fuliCards: fuliResult,
    allCards,
    totalCount: allCards.length,
  };
}
