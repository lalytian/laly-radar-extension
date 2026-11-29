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

export type NavSubTab = 'tree' | 'go' | 'all' | 'favs';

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

export async function fetchNavBootstrap(
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<NavResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const url = 'https://lalyvip.com/fuli/api/bootstrap';
  const cacheKey = 'cache:v2:fuli:bootstrap';

  let payload: NavBootstrapPayload | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<NavBootstrapPayload>(cacheKey);
    if (cached && !cached.expired) {
      payload = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!payload) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
    });
    if (!res.ok) {
      throw new Error(`导航目录接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as NavBootstrapPayload;
    payload = {
      categories: Array.isArray(raw.categories) ? raw.categories : [],
      sites: Array.isArray(raw.sites) ? raw.sites : [],
      top_tags: Array.isArray(raw.top_tags) ? raw.top_tags : [],
      stats: raw.stats,
    };
    fetchedAt = await setCached(cacheKey, payload);
  }

  const categories = [...payload.categories]
    .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
    .map((c) => {
      const explicit = lang === 'en' ? c.name_en : c.name_zh;
      const fallback = translateFuliCategory(c.slug, c.name, lang);
      return {
        ...c,
        name: (explicit && explicit.trim()) || fallback,
      };
    });

  const catMap = new Map<number, string>();
  categories.forEach((c) => catMap.set(c.id, c.name));

  const cards = payload.sites.map((s) => normalizeSiteCard(s, catMap, lang));

  const treeGroups: NavTreeGroup[] = categories.map((category) => ({
    category,
    cards: cards.filter((c) => c.categoryId === category.id),
  }));

  const allCards = [...cards].sort((a, b) => (b.clicks ?? 0) - (a.clicks ?? 0));

  const topTagChips: FilterChip[] = payload.top_tags.map((t) => ({
    key: t.tag,
    label: translateFuliTag(t.tag, lang),
    count: t.count,
  }));

  return {
    treeGroups,
    allCards,
    topTagChips,
    totalSites: cards.length,
    fetchedAt,
  };
}
