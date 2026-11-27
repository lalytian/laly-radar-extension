import { BLOG_CACHE_TTL_MS, getCached, setCached } from '../lib/cache';
import { formatRelativeTime, normalizeSearch } from '../lib/format';
import { t } from '../lib/i18n';
import type { BlogSortMode, CardBadge, FilterChip, Lang, RadarCard } from '../types/radar';

export const BLOG_ORIGIN = 'https://halo.lalyvip.com';
export const HALO_POSTS_API = `${BLOG_ORIGIN}/apis/api.content.halo.run/v1alpha1/posts`;
const BLOG_CACHE_KEY = 'cache:blog:posts:v1';

export type BlogSubTab = 'all' | 'originals' | 'guides';

interface HaloNamedTerm {
  metadata?: { name?: string };
  spec?: { displayName?: string; slug?: string };
}

interface RawHaloPost {
  metadata: {
    name: string;
    creationTimestamp?: string;
  };
  spec: {
    title: string;
    slug?: string;
    pinned?: boolean;
    publishTime?: string;
  };
  status?: {
    permalink?: string;
    excerpt?: string;
  };
  owner?: {
    displayName?: string;
  };
  stats?: {
    visit?: number;
  };
  categories?: HaloNamedTerm[];
  tags?: HaloNamedTerm[];
}

interface HaloPostsPageResponse {
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  items?: RawHaloPost[];
}

export interface BlogResult {
  cards: RadarCard[];
  categoryChips: FilterChip[];
  tagChips: FilterChip[];
  originalsCount: number;
  guidesCount: number;
  totalCount: number;
  fetchedAt: number;
  fromCache: boolean;
}

function slimPost(raw: RawHaloPost): RawHaloPost {
  return {
    metadata: {
      name: String(raw.metadata?.name ?? ''),
      creationTimestamp: raw.metadata?.creationTimestamp,
    },
    spec: {
      title: String(raw.spec?.title ?? ''),
      slug: raw.spec?.slug,
      pinned: Boolean(raw.spec?.pinned),
      publishTime: raw.spec?.publishTime,
    },
    status: {
      permalink: raw.status?.permalink,
      excerpt: raw.status?.excerpt,
    },
    owner: {
      displayName: raw.owner?.displayName,
    },
    stats: {
      visit: Number(raw.stats?.visit ?? 0),
    },
    categories: (raw.categories ?? []).map((c) => ({
      metadata: { name: c.metadata?.name },
      spec: { displayName: c.spec?.displayName, slug: c.spec?.slug },
    })),
    tags: (raw.tags ?? []).map((tg) => ({
      metadata: { name: tg.metadata?.name },
      spec: { displayName: tg.spec?.displayName, slug: tg.spec?.slug },
    })),
  };
}

function resolvePostUrl(permalink?: string): string {
  const raw = String(permalink ?? '').trim();
  if (!raw) return `${BLOG_ORIGIN}/`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.startsWith('/') ? `${BLOG_ORIGIN}${raw}` : `${BLOG_ORIGIN}/${raw}`;
}

function normalizeBlogPosts(posts: RawHaloPost[], lang: Lang): Omit<BlogResult, 'fetchedAt' | 'fromCache'> {
  const catCounts = new Map<string, { label: string; count: number }>();
  const tagCounts = new Map<string, { label: string; count: number }>();
  let originalsCount = 0;
  let guidesCount = 0;

  const cards: RadarCard[] = posts.map((post) => {
    const postId = post.metadata?.name || post.spec?.slug || String(Math.random());
    const title = String(post.spec?.title ?? '').trim() || '(Untitled)';
    const createdAt = post.spec?.publishTime || post.metadata?.creationTimestamp;
    const pinned = Boolean(post.spec?.pinned);
    const views = Number(post.stats?.visit ?? 0);
    const authorName = String(post.owner?.displayName ?? '').trim();
    const summary = String(post.status?.excerpt ?? '').trim() || undefined;
    const url = resolvePostUrl(post.status?.permalink);

    const catKeys: string[] = [];
    const catNames: string[] = [];
    for (const c of post.categories ?? []) {
      const key = String(c.metadata?.name || c.spec?.slug || '').trim();
      const label = String(c.spec?.displayName || key).trim();
      if (!key) continue;
      catKeys.push(key);
      catNames.push(label);
      const prev = catCounts.get(key);
      if (prev) prev.count += 1;
      else catCounts.set(key, { label, count: 1 });
    }

    const tagKeys: string[] = [];
    const tagNames: string[] = [];
    let isGuide = false;
    for (const tg of post.tags ?? []) {
      const key = String(tg.metadata?.name || tg.spec?.slug || '').trim();
      const slug = String(tg.spec?.slug || '').trim();
      const label = String(tg.spec?.displayName || key).trim();
      if (key === 'tag-flywheel-guide' || slug === 'flywheel-guide') {
        isGuide = true;
      }
      if (!key) continue;
      tagKeys.push(key);
      tagNames.push(label);
      const prev = tagCounts.get(key);
      if (prev) prev.count += 1;
      else tagCounts.set(key, { label, count: 1 });
    }

    if (isGuide) guidesCount += 1;
    else originalsCount += 1;

    const badges: CardBadge[] = [];
    if (pinned) {
      badges.push({ text: t(lang, 'blogPinned'), tone: 'warn' });
    }
    for (const cname of catNames) {
      badges.push({ text: cname, tone: 'accent' });
    }
    for (const tname of tagNames.slice(0, 2)) {
      badges.push({ text: tname, tone: 'blue' });
    }

    const rel = formatRelativeTime(createdAt, lang);
    const metaLine = [
      rel,
      authorName,
      views > 0 ? `${views} ${t(lang, 'blogViewsUnit')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const safeBlogId =
      postId
        .trim()
        .replace(/[^a-zA-Z0-9:._/-]/g, '-')
        .slice(0, 140) || 'post';

    return {
      id: `blog:${postId}`,
      favKey: `post:blog:${safeBlogId}`,
      title,
      url,
      createdAt,
      pinned,
      views,
      badges,
      summary,
      metaLine: metaLine || undefined,
      filterKeys: {
        category: catKeys[0] || 'uncategorized',
        boards: catKeys,
        tags: tagKeys,
        kind: isGuide ? 'guides' : 'originals',
      },
      searchText: normalizeSearch(
        [title, summary ?? '', ...catNames, ...tagNames, post.spec?.slug ?? '', authorName].join(' ')
      ),
    };
  });

  const categoryChips: FilterChip[] = Array.from(catCounts.entries())
    .map(([key, info]) => ({ key, label: info.label, count: info.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const tagChips: FilterChip[] = Array.from(tagCounts.entries())
    .map(([key, info]) => ({ key, label: info.label, count: info.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 15);

  return {
    cards,
    categoryChips,
    tagChips,
    originalsCount,
    guidesCount,
    totalCount: cards.length,
  };
}

export function sortBlogCards(cards: RadarCard[], mode: BlogSortMode): RadarCard[] {
  const copy = [...cards];
  const tsOf = (c: RadarCard): number => {
    const tVal = Date.parse(c.createdAt ?? '');
    return Number.isNaN(tVal) ? 0 : tVal;
  };
  if (mode === 'views') {
    copy.sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || tsOf(b) - tsOf(a));
    return copy;
  }
  if (mode === 'pinned') {
    copy.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || tsOf(b) - tsOf(a));
    return copy;
  }
  copy.sort((a, b) => tsOf(b) - tsOf(a));
  return copy;
}

export async function fetchBlogPosts(
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<BlogResult> {
  const { forceRefresh = false, lang = 'zh' } = opts;

  if (!forceRefresh) {
    const cached = await getCached<RawHaloPost[]>(BLOG_CACHE_KEY, BLOG_CACHE_TTL_MS);
    if (cached && !cached.expired && Array.isArray(cached.data)) {
      return {
        ...normalizeBlogPosts(cached.data, lang),
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      };
    }
  }

  try {
    const collected: RawHaloPost[] = [];
    for (let page = 1; page <= 3; page += 1) {
      const resp = await fetch(`${HALO_POSTS_API}?page=${page}&size=200`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
        ...(forceRefresh ? { cache: 'no-store' as const } : {}),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} from ${HALO_POSTS_API}`);
      }
      const payload = (await resp.json()) as HaloPostsPageResponse;
      const items = Array.isArray(payload.items) ? payload.items.map(slimPost) : [];
      collected.push(...items);
      if (
        !payload.hasNext ||
        (typeof payload.totalPages === 'number' && page >= payload.totalPages) ||
        items.length === 0
      ) {
        break;
      }
    }

    const fetchedAt = await setCached(BLOG_CACHE_KEY, collected);
    return {
      ...normalizeBlogPosts(collected, lang),
      fetchedAt,
      fromCache: false,
    };
  } catch (err) {
    const stale = await getCached<RawHaloPost[]>(BLOG_CACHE_KEY, Number.MAX_SAFE_INTEGER);
    if (stale && Array.isArray(stale.data) && stale.data.length > 0) {
      return {
        ...normalizeBlogPosts(stale.data, lang),
        fetchedAt: stale.fetchedAt,
        fromCache: true,
      };
    }
    throw err;
  }
}
