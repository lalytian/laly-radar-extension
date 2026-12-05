import { fetchAllCatalogPages, type CatalogFacetOption } from './catalogPagination';
import { getCached, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import { normalizeSiteKey } from '../lib/favorites';
import {
  formatFuliDescription,
  pickLangText,
  translateFuliCategory,
  translateFuliTag,
} from '../lib/i18n';
import type { CardBadge, FilterChip, Lang, RadarCard } from '../types/radar';

export type NavSubTab = 'tree' | 'go' | 'favs';

export interface NavCategory {
  id: number;
  slug: string;
  name: string;
  name_zh?: string;
  name_en?: string;
  icon?: string;
  description?: string;
  sort_order: number;
  visible?: number | boolean;
}

export interface NavSiteRaw {
  id: number;
  category_id: number;
  title: string;
  title_zh?: string;
  title_en?: string;
  url: string;
  description?: string;
  description_zh?: string;
  description_en?: string;
  tags?: string | string[];
  icon_url?: string;
  pinned?: number | boolean;
  sort_order?: number;
  clicks?: number;
  health_status?: string;
  category_name?: string;
}

export interface NavFuliV2Raw {
  id: number;
  name?: string;
  canonical_domain?: string;
  url?: string;
  nav_board?: string;
  nav_board_label?: string;
  nav_group?: string;
  health_status?: string;
  nav_clicks?: number;
  logo_url?: string;
  description?: string;
  tags?: string[] | string;
}

export interface NavBootstrapPayload {
  categories: NavCategory[];
  sites: NavSiteRaw[];
  top_tags: Array<{ tag: string; count: number }>;
  stats?: {
    total_sites?: number;
    alive_sites?: number;
    retired_sites?: number;
  };
}

export interface NavTreeGroup {
  category: NavCategory;
  cards: RadarCard[];
}

export interface NavResult {
  treeGroups: NavTreeGroup[];
  allCards: RadarCard[];
  topTagChips: FilterChip[];
  totalSites: number;
  fetchedAt: number;
}

function parseTags(raw: NavSiteRaw['tags']): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t || '').trim()).filter(Boolean);
  }
  return String(raw ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

function resolveIconUrl(iconUrl?: string): string | undefined {
  const raw = String(iconUrl ?? '').trim();
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/')) return `https://lalyvip.com${raw}`;
  return `https://lalyvip.com/fuli/${raw}`;
}

function normalizeSiteCard(
  site: NavSiteRaw,
  catMap: Map<number, string>,
  lang: Lang
): RadarCard {
  const rawRecord = site as unknown as Record<string, unknown>;
  const tags = parseTags(site.tags);
  const catName = catMap.get(site.category_id) || site.category_name || (lang === 'zh' ? '其他' : 'Other');
  const title = pickLangText(rawRecord, 'title', lang) || (lang === 'zh' ? '未命名站点' : 'Untitled Site');
  const rawDesc = pickLangText(rawRecord, 'description', lang);
  const cleanDesc = formatFuliDescription(rawDesc, lang);

  const badges: CardBadge[] = [{ text: catName, tone: 'accent' }];
  if (site.pinned) badges.push({ text: lang === 'zh' ? '置顶' : 'Pinned', tone: 'warn' });
  if (site.health_status === 'alive') {
    badges.push({ text: lang === 'zh' ? '存活' : 'Alive', tone: 'blue' });
  }

  const translatedTags = tags.map((t) => translateFuliTag(t, lang));
  translatedTags.slice(0, 3).forEach((label) => {
    badges.push({ text: label, tone: 'muted' });
  });

  return {
    id: `nav:${site.id}`,
    title,
    badges,
    summary: cleanDesc || undefined,
    metaLine:
      typeof site.clicks === 'number' && site.clicks > 0
        ? `${lang === 'zh' ? '热度 ' : 'Clicks '}${site.clicks}`
        : undefined,
    url: safeUrl(site.url),
    iconUrl: resolveIconUrl(site.icon_url),
    clicks: site.clicks ?? 0,
    categoryId: site.category_id,
    categoryName: catName,
    navSiteId: site.id,
    favKey: normalizeSiteKey(site.url, site.id),
    filterKeys: {
      category: String(site.category_id),
      tags,
    },
    searchText: [title, site.title, cleanDesc, rawDesc, site.url, catName, ...tags, ...translatedTags]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}

const FULI_BOARD_EN_LABELS: Record<string, string> = {
  ai: 'AI & Models',
  cloud: 'Cloud & VPS',
  domain_ops: 'Domains & Ops',
  design: 'Design & Creative',
  dev: 'Dev & Productivity',
  proxy_vpn: 'Proxies & VPN',
  privacy: 'Privacy & Fingerprint',
  mail_sms: 'Email & SMS',
  payment: 'Cards & Payment',
  browser: 'Browsers & Addons',
  fp: 'Fingerprint',
  ip: 'IP Check',
};

function sanitizeNavV2Tags(raw: NavFuliV2Raw): string[] {
  const arr = Array.isArray(raw.tags)
    ? raw.tags
    : String(raw.tags ?? '')
        .split(',')
        .map((x) => x.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  const cleanName = String(raw.name ?? '').trim().toLowerCase();
  if (raw.nav_group && !raw.nav_group.trim().startsWith('{')) {
    const g = raw.nav_group.trim();
    seen.add(g);
    out.push(g);
  }
  for (const t of arr) {
    const clean = String(t ?? '').trim();
    if (!clean || clean.startsWith('{') || clean.startsWith('[')) continue;
    if (clean.length > 24 || clean.toLowerCase() === cleanName) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function buildNavResultFromV2(
  items: NavFuliV2Raw[],
  boardsFacet: CatalogFacetOption[],
  lang: Lang,
  fetchedAt: number
): NavResult {
  const boardIdMap = new Map<string, number>();
  const categories: NavCategory[] = [];
  const pushBoard = (slug: string, rawLabel: string) => {
    if (!slug || boardIdMap.has(slug)) return;
    const id = categories.length + 1;
    boardIdMap.set(slug, id);
    const label =
      lang === 'en'
        ? FULI_BOARD_EN_LABELS[slug] || translateFuliCategory(slug, rawLabel, 'en')
        : rawLabel || translateFuliCategory(slug, slug, 'zh');
    categories.push({
      id,
      slug,
      name: label,
      sort_order: id,
    });
  };

  for (const b of boardsFacet) {
    pushBoard(b.key, b.label || b.key);
  }
  for (const item of items) {
    const slug = String(item.nav_board || 'general').trim() || 'general';
    if (!boardIdMap.has(slug)) {
      pushBoard(slug, item.nav_board_label || slug);
    }
  }

  const catNameMap = new Map<number, string>(categories.map((c) => [c.id, c.name]));
  const tagCounts = new Map<string, number>();
  const rawSites: NavSiteRaw[] = items.map((item) => {
    const slug = String(item.nav_board || 'general').trim() || 'general';
    const categoryId = boardIdMap.get(slug) ?? 1;
    const cleanTags = sanitizeNavV2Tags(item);
    for (const tag of cleanTags.slice(0, 3)) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
    return {
      id: Number(item.id),
      category_id: categoryId,
      title: String(item.name || item.canonical_domain || `Site #${item.id}`),
      url: String(item.url || (item.canonical_domain ? `https://${item.canonical_domain}` : '')),
      description: String(item.description || ''),
      tags: cleanTags,
      icon_url: item.logo_url,
      clicks: Number(item.nav_clicks ?? 0),
      health_status: item.health_status,
      category_name: catNameMap.get(categoryId),
    };
  });

  const cards = rawSites.map((s) => normalizeSiteCard(s, catNameMap, lang));
  const treeGroups: NavTreeGroup[] = categories
    .map((category) => ({
      category,
      cards: cards.filter((c) => c.categoryId === category.id),
    }))
    .filter((g) => g.cards.length > 0);

  const allCards = [...cards].sort((a, b) => (b.clicks ?? 0) - (a.clicks ?? 0));
  const topTagChips: FilterChip[] = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([tag, count]) => ({
      key: tag,
      label: translateFuliTag(tag, lang),
      count,
    }));

  return {
    treeGroups,
    allCards,
    topTagChips,
    totalSites: cards.length,
    fetchedAt,
  };
}

const NAV_FULI_KEPT_KEYS: ReadonlyArray<keyof NavFuliV2Raw> = [
  'id',
  'name',
  'canonical_domain',
  'url',
  'nav_board',
  'nav_board_label',
  'nav_group',
  'health_status',
  'nav_clicks',
  'logo_url',
  'description',
  'tags',
];

function slimNavFuliItem(item: NavFuliV2Raw): NavFuliV2Raw {
  const out = {} as NavFuliV2Raw;
  for (const key of NAV_FULI_KEPT_KEYS) {
    if (item[key] !== undefined) {
      (out as unknown as Record<string, unknown>)[key] = item[key];
    }
  }
  return out;
}

export async function fetchNavBootstrap(
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<NavResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const v2CacheKey = `cache:v4:nav:fuli:${lang}`;

  let v2Bundle: { items: NavFuliV2Raw[]; boards: CatalogFacetOption[] } | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cachedV2 = await getCached<{ items: NavFuliV2Raw[]; boards: CatalogFacetOption[] }>(
      v2CacheKey
    );
    if (cachedV2 && !cachedV2.expired && Array.isArray(cachedV2.data?.items)) {
      v2Bundle = cachedV2.data;
      fetchedAt = cachedV2.fetchedAt;
    }
  }

  if (!v2Bundle) {
    const res = await fetchAllCatalogPages<NavFuliV2Raw>(
      'https://lalyvip.com/deal/api/nav/fuli',
      {
        pageSize: 1000,
        maxPages: 15,
        fields: 'compact',
        lang,
        forceRefresh: opts.forceRefresh,
      }
    );
    const boards = (
      Array.isArray(res.facets.boards)
        ? (res.facets.boards as CatalogFacetOption[])
        : res.categories
    ).map((b) => ({ id: b.id, key: b.key, label: b.label, count: b.count }));
    v2Bundle = { items: res.items.map(slimNavFuliItem), boards };
    fetchedAt = await setCached(v2CacheKey, v2Bundle);
  }

  return buildNavResultFromV2(v2Bundle.items, v2Bundle.boards, lang, fetchedAt);
}
