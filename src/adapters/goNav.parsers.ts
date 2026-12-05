import { normalizeSiteKey } from '../lib/favorites';
import { safeUrl } from '../lib/format';
import type { CardBadge, Lang, RadarCard } from '../types/radar';

export const GO_BASE_URL = 'https://lalyvip.com/go';
export const NAV_CATALOG_V2_URL = 'https://lalyvip.com/deal/api/nav/catalog';
export const GO_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes (within 15-30m spec)
export const GO_BOARD_PAGE_SIZE = 48;
export const GO_SEARCH_CACHE_TTL_MS = 60 * 1000; // 60 seconds in-memory cache
export const GO_SEARCH_LIMIT = 50;

export type GoNavSort = 'clicks' | 'az' | 'newest';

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
  board_slug?: string;
  nav_board?: string;
  nav_board_label?: string;
  nav_group?: string;
  category_name?: string;
  group_name?: string;
  name?: string;
  canonical_domain?: string;
  url?: string;
  url_norm?: string;
  desc?: string;
  description?: string;
  health_status?: string;
  pinned?: number | boolean;
  clicks?: number;
  nav_clicks?: number;
  icon_url?: string;
  logo_url?: string;
}

export interface GoBoardPayload {
  slug: string;
  sort?: GoNavSort;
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
  sort: GoNavSort;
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

export function parseRetryAfterSeconds(res: Response, fallbackSec = 2): number {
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
  group = 'all',
  sort: GoNavSort = 'clicks'
): string {
  return `${slug.trim() || 'all'}|${category || 'all'}|${group || 'all'}|${sort}`;
}

export function normalizeGoSiteCard(item: GoSiteItem, lang: Lang = 'zh'): RadarCard {
  const boardSlug = String(item.board_slug || item.nav_board || 'general').trim() || 'general';
  const title =
    String(item.name || item.canonical_domain || '').trim() ||
    (lang === 'zh' ? '未命名站点' : 'Untitled Site');
  const rawDesc = String(item.desc ?? item.description ?? '').trim();
  const desc = rawDesc && !rawDesc.includes('(unvalued)') ? rawDesc : '';
  const groupLabel =
    item.nav_group?.trim() ||
    item.group_name?.trim() ||
    item.category_name?.trim() ||
    item.nav_board_label?.trim() ||
    boardSlug;
  const catLabel = item.category_name?.trim() || item.nav_board_label?.trim() || '';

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
  if (item.health_status === 'alive') {
    badges.push({ text: lang === 'zh' ? '存活' : 'Alive', tone: 'blue' });
  }

  const tags = [item.nav_group, item.group_name, item.category_name]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);
  const clicks = Number(item.clicks ?? item.nav_clicks ?? 0);
  const rawUrl = item.url || (item.canonical_domain ? `https://${item.canonical_domain}` : '');
  const cleanUrl = safeUrl(rawUrl);

  return {
    id: `go:${item.id}`,
    title,
    badges,
    summary: desc || undefined,
    metaLine: clicks > 0 ? `${lang === 'zh' ? '热度 ' : 'Clicks '}${clicks}` : undefined,
    url: cleanUrl,
    iconUrl: resolveGoIconUrl(item.icon_url || item.logo_url),
    pinned: Boolean(item.pinned),
    clicks,
    categoryName: groupLabel,
    navSiteId: item.id,
    favKey: normalizeSiteKey(cleanUrl, item.id),
    filterKeys: {
      category: boardSlug,
      boards: [boardSlug],
      kind: 'go',
      tags,
    },
    searchText: [
      title,
      desc,
      cleanUrl,
      item.url_norm,
      boardSlug,
      item.nav_board_label,
      item.nav_group,
      item.category_name,
      item.group_name,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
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
