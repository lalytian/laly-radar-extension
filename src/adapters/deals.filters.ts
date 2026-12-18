import { translateDealCategory } from '../lib/i18n';
import type { DealSortMode, FilterChip, Lang, PaginationMeta, RadarCard } from '../types/radar';

export type DealsSubTab =
  | 'clues'
  | 'games'
  | 'tools'
  | 'ai_hotspots'
  | 'ai_daily'
  | 'raw'
  | 'must_grab';
export type DealsFetchableSubTab = 'clues' | 'games' | 'tools' | 'must_grab';
export type DealsPagedSubTab = 'clues' | 'games' | 'tools';
export type DealQuickMode = 'all' | 'freebie' | 'social' | 'has_code';

export function isDealsPagedSubTab(sub: string): sub is DealsPagedSubTab {
  return sub === 'clues' || sub === 'games' || sub === 'tools';
}

export const DEALS_DEFAULT_MIN_SCORE = 4;
export const DEALS_CACHE_KEY_PREFIX = 'cache:v7:deals';
export const DEALS_BACKOFF_UNTIL_KEY = 'laly_deals_backoff_until_v1';
export const RADAR_COUNTS_URL = 'https://lalyvip.com/deal/api/v2/radar/counts';
export const DEALS_V2_API_URL = 'https://lalyvip.com/deal/api/v2/deals';
export const RADAR_COUNTS_CACHE_KEY = 'cache:v1:deals:counts';
export const DEALS_PAGE_SIZE = 50;

export const GAMES_SUBCAT_KEYS = ['freebie', 'pc_deal', 'console'] as const;
export const TOOLS_SUBCAT_KEYS = ['software', 'opensource', 'dev'] as const;
export const CLUES_CATEGORY_GROUPS: ReadonlyArray<{
  key: string;
  members: readonly string[];
}> = [
  { key: 'ai_credit', members: ['ai_credit'] },
  { key: 'ebook', members: ['ebook'] },
  { key: 'vps_cloud', members: ['vps', 'cloud'] },
  { key: 'domain_net', members: ['domain', 'proxy', 'sms'] },
  { key: 'media_edu', members: ['media', 'edu'] },
];

export interface RadarCounts {
  mustgrab: number;
  hotspots: number;
  games: number;
  tools: number;
  clues: number;
  clues_full?: number;
  vendor?: number;
  raw: number;
  fetchedAt: number;
}

export interface RawDeal {
  id: number | string;
  title?: string;
  title_zh?: string;
  title_en?: string;
  display_title?: string;
  summary?: string;
  summary_zh?: string;
  summary_en?: string;
  benefit_summary?: string;
  display_summary?: string;
  vendor?: string;
  vendor_or_subject?: string;
  credit?: string;
  expires_at?: string | null;
  link?: string;
  target_url?: string;
  source_url?: string;
  category?: string;
  channel_category?: string;
  radar_pool?: string;
  radar_subcat?: string;
  benefit_type?: string;
  score?: number;
  rank_score?: number;
  risk?: string;
  warnings?: string[] | string | null;
  freebie?: boolean | number;
  status?: string;
  created_at?: string;
  updated_at?: string | null;
  published_at?: string | null;
  ai_note?: string;
  benefit_quote?: string;
  display_badge?: string;
  source_name?: string;
  platform?: string;
  source_platform?: string;
}

export interface SlimDealsPayload {
  deals: RawDeal[];
  etag?: string;
  totals?: {
    all?: number;
    by_category?: Record<string, number>;
    by_pool?: Record<string, number>;
    by_subcat?: Record<string, number> | null;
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
  byPool?: Record<string, number>;
  bySubcat?: Record<string, number>;
  rawPoolHits?: number;
  rawPoolTotal?: number;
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

export function matchesDealFilter(
  card: RadarCard,
  subTab: string,
  selectedKey: string
): boolean {
  if (!selectedKey || selectedKey === 'all') return true;
  if (subTab === 'games' || subTab === 'tools') {
    return (
      card.filterKeys.subcat === selectedKey || card.filterKeys.category === selectedKey
    );
  }
  if (subTab === 'clues') {
    const group = CLUES_CATEGORY_GROUPS.find((g) => g.key === selectedKey);
    if (group) {
      return group.members.includes(card.filterKeys.category ?? '');
    }
    if (selectedKey.includes(',')) {
      const parts = selectedKey
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return parts.includes(card.filterKeys.category ?? '');
    }
  }
  return card.filterKeys.category === selectedKey;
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

export function buildCategoryChips(
  payload: SlimDealsPayload,
  cards: RadarCard[],
  lang: Lang,
  subTab: DealsFetchableSubTab,
  fallbackChips?: FilterChip[]
): FilterChip[] {
  if (subTab === 'games' || subTab === 'tools') {
    const keys = subTab === 'games' ? GAMES_SUBCAT_KEYS : TOOLS_SUBCAT_KEYS;
    const bySubcat = payload.totals?.by_subcat;
    if (bySubcat && Object.keys(bySubcat).length > 0) {
      return keys.map((key) => ({
        key,
        label: translateDealCategory(key, lang),
        count: typeof bySubcat[key] === 'number' ? bySubcat[key] : 0,
      }));
    }
    if (fallbackChips && fallbackChips.length > 0) {
      return fallbackChips;
    }
    const cardCounts: Record<string, number> = {};
    for (const c of cards) {
      const k = c.filterKeys.subcat || c.filterKeys.category || 'other';
      cardCounts[k] = (cardCounts[k] ?? 0) + 1;
    }
    return keys.map((key) => ({
      key,
      label: translateDealCategory(key, lang),
      count: cardCounts[key] ?? 0,
    }));
  }

  const counts: Record<string, number> = {};
  const byCat = payload.totals?.by_category;
  const isCluesLike = subTab === 'clues';

  if (isCluesLike && byCat && Object.keys(byCat).length > 0) {
    const groupedChips: FilterChip[] = [];
    for (const group of CLUES_CATEGORY_GROUPS) {
      let sum = 0;
      for (const m of group.members) {
        const val = byCat[m];
        if (typeof val === 'number' && val > 0) sum += val;
      }
      if (sum > 0) {
        groupedChips.push({
          key: group.key,
          label: translateDealCategory(group.key, lang),
          count: sum,
        });
      }
    }
    if (groupedChips.length > 0) {
      return groupedChips;
    }
    for (const [k, v] of Object.entries(byCat)) {
      if (typeof v === 'number' && v > 0) counts[k] = v;
    }
  } else if (isCluesLike && fallbackChips && fallbackChips.length > 0) {
    return fallbackChips;
  } else if (cards.length > 0) {
    if (isCluesLike) {
      const groupedChips: FilterChip[] = [];
      for (const group of CLUES_CATEGORY_GROUPS) {
        const sum = cards.filter((c) =>
          group.members.includes(c.filterKeys.category ?? '')
        ).length;
        if (sum > 0) {
          groupedChips.push({
            key: group.key,
            label: translateDealCategory(group.key, lang),
            count: sum,
          });
        }
      }
      if (groupedChips.length > 0) {
        return groupedChips;
      }
    }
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
  if (sort === 'score') return 'rank';
  if (sort === 'server') return '';
  return 'latest';
}

export function buildDealsPageUrl(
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
    lang?: Lang;
  }
): string {
  const lang = opts.lang ?? 'zh';
  if (subTab === 'must_grab') {
    return `${DEALS_V2_API_URL}?pool=mustgrab&fields=compact&lang=${lang}${opts.cacheBust}`;
  }
  const pageSize = Math.max(1, Math.floor(opts.pageSize ?? opts.limit));
  const page = Math.max(
    1,
    Math.floor(opts.page ?? Math.floor(opts.offset / pageSize) + 1)
  );
  const effOffset =
    typeof opts.page === 'number' ? (page - 1) * pageSize : Math.max(0, Math.floor(opts.offset));
  const parts: string[] = [`pool=${encodeURIComponent(subTab)}`];
  const serverSort = mapSortToServerParam(opts.sort);
  if (serverSort) {
    parts.push(`sort=${encodeURIComponent(serverSort)}`);
  }
  const minScore = opts.minScore ?? DEALS_DEFAULT_MIN_SCORE;
  if (typeof minScore === 'number' && minScore > 0) {
    parts.push(`min_score=${minScore}`);
  }
  if (subTab === 'clues') {
    if (opts.quickMode === 'freebie') {
      parts.push('freebie=1');
    } else if (opts.quickMode === 'social') {
      parts.push('direction=social');
    } else if (opts.quickMode === 'has_code') {
      parts.push('has_code=true');
    }
  }
  if (opts.category && opts.category !== 'all') {
    if (subTab === 'games' || subTab === 'tools') {
      parts.push(`subcat=${encodeURIComponent(opts.category)}`);
    } else {
      parts.push(`category=${encodeURIComponent(opts.category)}`);
    }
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
  } else if (subTab === 'games' || subTab === 'tools') {
    parts.push('include_totals=1');
  }
  parts.push('fields=compact');
  parts.push(`lang=${lang}`);
  return `${DEALS_V2_API_URL}?${parts.join('&')}${opts.cacheBust}`;
}
