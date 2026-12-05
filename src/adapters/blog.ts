import { BLOG_CACHE_TTL_MS, getCached, setCached, storageGet, storageSet } from '../lib/cache';
import { formatRelativeTime, normalizeSearch } from '../lib/format';
import { t } from '../lib/i18n';
import type {
  ApiEnvelope,
  BlogFeedItemV2,
  BlogFeedResponseV2,
  BlogFeedTermV2,
} from '../types/contracts';
import type { BlogSortMode, CardBadge, FilterChip, Lang, RadarCard } from '../types/radar';

export const BLOG_ORIGIN = 'https://halo.lalyvip.com';
export const DEAL_BLOG_FEED_API = 'https://lalyvip.com/deal/api/blog/feed';
export const HALO_POSTS_API = `${BLOG_ORIGIN}/apis/api.content.halo.run/v1alpha1/posts`;
const BLOG_CACHE_KEY = 'cache:blog:posts:v1';
const BLOG_FEED_ETAG_KEY = 'cache:blog:feed:etag:v1';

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

type CachedBlogEntry = RawHaloPost | BlogFeedItemV2;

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

function isRawHaloPost(raw: CachedBlogEntry): raw is RawHaloPost {
  const obj = raw as unknown as Record<string, unknown>;
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      ((obj.metadata && typeof obj.metadata === 'object') ||
        (obj.spec && typeof obj.spec === 'object'))
  );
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

function slimTerm(term: string | BlogFeedTermV2): string | BlogFeedTermV2 {
  if (typeof term === 'string') return term.trim();
  return {
    ...(term.id ? { id: String(term.id) } : {}),
    ...(term.slug ? { slug: String(term.slug) } : {}),
    ...(term.name ? { name: String(term.name) } : {}),
    ...(term.displayName ? { displayName: String(term.displayName) } : {}),
    ...(term.metadata?.name ? { metadata: { name: String(term.metadata.name) } } : {}),
    ...(term.spec
      ? {
          spec: {
            displayName: term.spec.displayName ? String(term.spec.displayName) : undefined,
            slug: term.spec.slug ? String(term.spec.slug) : undefined,
          },
        }
      : {}),
  };
}

function slimBlogEntry(raw: CachedBlogEntry): CachedBlogEntry {
  if (isRawHaloPost(raw)) {
    return slimPost(raw);
  }
  return {
    ...(raw.id !== undefined ? { id: String(raw.id) } : {}),
    ...(raw.post_id !== undefined ? { post_id: String(raw.post_id) } : {}),
    ...(raw.slug ? { slug: String(raw.slug) } : {}),
    title: String(raw.title ?? ''),
    ...(raw.summary ? { summary: String(raw.summary) } : {}),
    ...(raw.excerpt ? { excerpt: String(raw.excerpt) } : {}),
    ...(raw.url ? { url: String(raw.url) } : {}),
    ...(raw.permalink ? { permalink: String(raw.permalink) } : {}),
    ...(raw.published_at ? { published_at: String(raw.published_at) } : {}),
    ...(raw.publishedAt ? { publishedAt: String(raw.publishedAt) } : {}),
    ...(raw.publishTime ? { publishTime: String(raw.publishTime) } : {}),
    ...(raw.created_at ? { created_at: String(raw.created_at) } : {}),
    ...(raw.author ? { author: String(raw.author) } : {}),
    ...(raw.author_name ? { author_name: String(raw.author_name) } : {}),
    views: Number(raw.views ?? raw.visit ?? 0),
    pinned: Boolean(raw.pinned),
    ...(typeof raw.is_guide === 'boolean' ? { is_guide: raw.is_guide } : {}),
    categories: Array.isArray(raw.categories) ? raw.categories.map(slimTerm) : [],
    tags: Array.isArray(raw.tags) ? raw.tags.map(slimTerm) : [],
  };
}

function resolvePostUrl(permalink?: string): string {
  const raw = String(permalink ?? '').trim();
  if (!raw) return `${BLOG_ORIGIN}/`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.startsWith('/') ? `${BLOG_ORIGIN}${raw}` : `${BLOG_ORIGIN}/${raw}`;
}

function parseNamedTerm(term: string | HaloNamedTerm | BlogFeedTermV2): {
  key: string;
  slug: string;
  label: string;
} | null {
  if (typeof term === 'string') {
    const clean = term.trim();
    return clean ? { key: clean, slug: clean, label: clean } : null;
  }
  if (!term || typeof term !== 'object') return null;
  const tObj = term as BlogFeedTermV2;
  const slug = String(tObj.spec?.slug ?? tObj.slug ?? '').trim();
  const key = String(tObj.metadata?.name ?? tObj.id ?? slug ?? tObj.name ?? tObj.displayName ?? '').trim();
  const label = String(tObj.spec?.displayName ?? tObj.displayName ?? tObj.name ?? key).trim();
  if (!key) return null;
  return { key, slug, label: label || key };
}

function normalizeBlogPosts(
  posts: CachedBlogEntry[],
  lang: Lang
): Omit<BlogResult, 'fetchedAt' | 'fromCache'> {
  const catCounts = new Map<string, { label: string; count: number }>();
  const tagCounts = new Map<string, { label: string; count: number }>();
  let originalsCount = 0;
  let guidesCount = 0;

  const cards: RadarCard[] = posts.map((post, idx) => {
    const isHalo = isRawHaloPost(post);
    const feed = isHalo ? null : post;

    const postId = isHalo
      ? post.metadata?.name || post.spec?.slug || String(idx)
      : String(feed?.id ?? feed?.post_id ?? feed?.slug ?? idx);
    const slug = isHalo ? post.spec?.slug ?? '' : String(feed?.slug ?? '');
    const title = isHalo
      ? String(post.spec?.title ?? '').trim() || '(Untitled)'
      : String(feed?.title ?? '').trim() || '(Untitled)';
    const createdAt = isHalo
      ? post.spec?.publishTime || post.metadata?.creationTimestamp
      : feed?.published_at || feed?.publishedAt || feed?.publishTime || feed?.created_at;
    const pinned = isHalo ? Boolean(post.spec?.pinned) : Boolean(feed?.pinned);
    const views = isHalo ? Number(post.stats?.visit ?? 0) : Number(feed?.views ?? feed?.visit ?? 0);
    const authorName = isHalo
      ? String(post.owner?.displayName ?? '').trim()
      : String(feed?.author ?? feed?.author_name ?? '').trim();
    const summary = isHalo
      ? String(post.status?.excerpt ?? '').trim() || undefined
      : String(feed?.summary ?? feed?.excerpt ?? '').trim() || undefined;
    const rawPermalink = isHalo
      ? post.status?.permalink
      : feed?.url || feed?.permalink || (slug ? `/archives/${slug}` : undefined);
    const url = resolvePostUrl(rawPermalink);

    const catKeys: string[] = [];
    const catNames: string[] = [];
    for (const c of post.categories ?? []) {
      const parsed = parseNamedTerm(c);
      if (!parsed) continue;
      catKeys.push(parsed.key);
      catNames.push(parsed.label);
      const prev = catCounts.get(parsed.key);
      if (prev) prev.count += 1;
      else catCounts.set(parsed.key, { label: parsed.label, count: 1 });
    }

    const tagKeys: string[] = [];
    const tagNames: string[] = [];
    let isGuide = Boolean(feed?.is_guide);
    for (const tg of post.tags ?? []) {
      const parsed = parseNamedTerm(tg);
      if (!parsed) continue;
      if (
        parsed.key === 'tag-flywheel-guide' ||
        parsed.slug === 'flywheel-guide' ||
        parsed.label === 'flywheel-guide'
      ) {
        isGuide = true;
      }
      tagKeys.push(parsed.key);
      tagNames.push(parsed.label);
      const prev = tagCounts.get(parsed.key);
      if (prev) prev.count += 1;
      else tagCounts.set(parsed.key, { label: parsed.label, count: 1 });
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
      categoryName: catNames[0] || undefined,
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
        [title, summary ?? '', ...catNames, ...tagNames, slug, authorName].join(' ')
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

function getBlogEntryDedupeKey(raw: CachedBlogEntry): string {
  if (isRawHaloPost(raw)) {
    return String(raw.metadata?.name || raw.spec?.slug || '').trim();
  }
  return String(raw.id ?? raw.post_id ?? raw.slug ?? '').trim();
}

function appendUniqueBlogEntries(
  target: CachedBlogEntry[],
  seen: Set<string>,
  items: CachedBlogEntry[]
): void {
  for (const item of items) {
    const slimmed = slimBlogEntry(item);
    const key = getBlogEntryDedupeKey(slimmed);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    target.push(slimmed);
  }
}

function extractBlogFeedItems(
  payload: ApiEnvelope<BlogFeedResponseV2> & Partial<BlogFeedResponseV2>
): BlogFeedItemV2[] | null {
  if (!payload || typeof payload !== 'object' || payload.ok === false) {
    return null;
  }
  const rawItems = Array.isArray(payload.data?.items)
    ? payload.data.items
    : Array.isArray(payload.items)
      ? payload.items
      : null;
  return Array.isArray(rawItems) ? rawItems : null;
}

async function fetchFromDealBlogFeed(
  forceRefresh: boolean,
  lang: Lang
): Promise<BlogResult | null> {
  const etag = forceRefresh
    ? ''
    : ((await storageGet<string>(BLOG_FEED_ETAG_KEY)) ?? '').trim();

  try {
    const resp = await fetch(`${DEAL_BLOG_FEED_API}?page=1&page_size=100`, {
      headers: {
        Accept: 'application/json',
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      signal: AbortSignal.timeout(12000),
      ...(forceRefresh ? { cache: 'no-store' as const } : {}),
    });

    if (resp.status === 304) {
      const stale = await getCached<CachedBlogEntry[]>(BLOG_CACHE_KEY, Number.MAX_SAFE_INTEGER);
      if (stale && Array.isArray(stale.data) && stale.data.length > 0) {
        const refreshedAt = await setCached(BLOG_CACHE_KEY, stale.data);
        return {
          ...normalizeBlogPosts(stale.data, lang),
          fetchedAt: refreshedAt,
          fromCache: true,
        };
      }
      return null;
    }

    if (!resp.ok) {
      return null;
    }

    const payload = (await resp.json()) as ApiEnvelope<BlogFeedResponseV2> &
      Partial<BlogFeedResponseV2>;
    const page1Items = extractBlogFeedItems(payload);
    if (!page1Items || page1Items.length === 0) {
      return null;
    }

    const collected: CachedBlogEntry[] = [];
    const seen = new Set<string>();
    appendUniqueBlogEntries(collected, seen, page1Items);

    const hasNext =
      payload.meta?.has_next === true ||
      payload.data?.has_next === true ||
      (typeof payload.meta?.total_pages === 'number' && payload.meta.total_pages > 1);
    const totalPages =
      typeof payload.meta?.total_pages === 'number' && payload.meta.total_pages > 0
        ? payload.meta.total_pages
        : 5;
    const maxPage = Math.min(totalPages || 5, 5);

    if (hasNext && maxPage >= 2) {
      for (let page = 2; page <= maxPage; page += 1) {
        try {
          const nextResp = await fetch(`${DEAL_BLOG_FEED_API}?page=${page}&page_size=100`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(12000),
            ...(forceRefresh ? { cache: 'no-store' as const } : {}),
          });
          if (!nextResp.ok) break;
          const nextPayload = (await nextResp.json()) as ApiEnvelope<BlogFeedResponseV2> &
            Partial<BlogFeedResponseV2>;
          const nextItems = extractBlogFeedItems(nextPayload);
          if (!nextItems || nextItems.length === 0) break;
          appendUniqueBlogEntries(collected, seen, nextItems);
          if (nextPayload.meta?.has_next === false || nextPayload.data?.has_next === false) {
            break;
          }
        } catch {
          break;
        }
      }
    }

    const nextEtag = resp.headers?.get?.('etag')?.trim() ?? '';
    if (nextEtag) {
      await storageSet(BLOG_FEED_ETAG_KEY, nextEtag);
    }
    const fetchedAt = await setCached(BLOG_CACHE_KEY, collected);
    return {
      ...normalizeBlogPosts(collected, lang),
      fetchedAt,
      fromCache: false,
    };
  } catch {
    return null;
  }
}

export async function fetchBlogPosts(
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<BlogResult> {
  const { forceRefresh = false, lang = 'zh' } = opts;

  if (!forceRefresh) {
    const cached = await getCached<CachedBlogEntry[]>(BLOG_CACHE_KEY, BLOG_CACHE_TTL_MS);
    if (cached && !cached.expired && Array.isArray(cached.data)) {
      return {
        ...normalizeBlogPosts(cached.data, lang),
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      };
    }
  }

  const aggregated = await fetchFromDealBlogFeed(forceRefresh, lang);
  if (aggregated) {
    return aggregated;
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
    const stale = await getCached<CachedBlogEntry[]>(BLOG_CACHE_KEY, Number.MAX_SAFE_INTEGER);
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
