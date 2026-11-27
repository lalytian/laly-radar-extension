import { getCached, setCached, TRENDING_CACHE_TTL_MS } from '../lib/cache';
import { normalizeSearch, safeUrl } from '../lib/format';
import { normalizeRepoKey } from '../lib/favorites';
import type {
  CardBadge,
  FilterChip,
  Lang,
  RadarCard,
  TrendingRepoItem,
  TrendingSortMode,
} from '../types/radar';

export const TRENDING_PROJECTS_API = 'https://lalyvip.com/trending/api/projects?type=github';
export const TRENDING_SUBMISSIONS_API = 'https://lalyvip.com/trending/api/submissions';
const TRENDING_CACHE_KEY = 'cache:v1:github:trending';

export interface TrendingSubmissionResult {
  id?: string;
  status?: string;
  github?: string;
  error?: string;
}

interface RawTrendWindow {
  delta?: number | null;
}

interface RawTrendingProject {
  id: string;
  type?: string;
  name: string;
  description?: string | null;
  aiSummary?: string | null;
  homepage?: string | null;
  language?: string | null;
  topics?: string[];
  stars?: number;
  enteredAt?: number;
  observedAt?: number;
  stale?: boolean;
  trends?: Record<string, RawTrendWindow>;
}

interface RawTrendingResponse {
  items?: RawTrendingProject[];
  total?: number;
}

export interface TrendingResult {
  items: TrendingRepoItem[];
  languageChips: FilterChip[];
  totalCount: number;
  fetchedAt: number;
}

function slimProject(p: RawTrendingProject): RawTrendingProject {
  return {
    id: String(p.id ?? p.name ?? ''),
    name: String(p.name ?? ''),
    description: p.description ?? '',
    aiSummary: p.aiSummary ?? null,
    homepage: p.homepage ?? null,
    language: p.language ?? null,
    topics: Array.isArray(p.topics) ? p.topics.slice(0, 6) : [],
    stars: Number(p.stars ?? 0),
    enteredAt: Number(p.enteredAt ?? 0),
    observedAt: Number(p.observedAt ?? 0),
    stale: Boolean(p.stale),
    trends: {
      '24': { delta: p.trends?.['24']?.delta ?? null },
      '72': { delta: p.trends?.['72']?.delta ?? null },
      '168': { delta: p.trends?.['168']?.delta ?? null },
    },
  };
}

function normalizeTrendingItems(rawItems: RawTrendingProject[]): {
  items: TrendingRepoItem[];
  languageChips: FilterChip[];
} {
  const langCounts = new Map<string, number>();

  const items: TrendingRepoItem[] = rawItems
    .filter((p) => Boolean(p.name))
    .map((p) => {
      const fullName = String(p.name).trim();
      const desc = String(p.description ?? '').trim();
      const aiSummary = typeof p.aiSummary === 'string' && p.aiSummary.trim()
        ? p.aiSummary.trim()
        : undefined;
      const lang = typeof p.language === 'string' && p.language.trim() ? p.language.trim() : undefined;
      const topics = Array.isArray(p.topics) ? p.topics.filter(Boolean) : [];
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
      }

      return {
        id: String(p.id || fullName),
        full_name: fullName,
        description: desc,
        aiSummary,
        homepage: safeUrl(p.homepage) || undefined,
        html_url: `https://github.com/${fullName}`,
        language: lang,
        topics,
        stars: Number(p.stars ?? 0),
        delta24h: typeof p.trends?.['24']?.delta === 'number' ? p.trends['24'].delta : null,
        delta72h: typeof p.trends?.['72']?.delta === 'number' ? p.trends['72'].delta : null,
        delta7d: typeof p.trends?.['168']?.delta === 'number' ? p.trends['168'].delta : null,
        enteredAt: Number(p.enteredAt ?? 0),
        observedAt: Number(p.observedAt ?? 0),
        stale: Boolean(p.stale),
        searchText: normalizeSearch(
          [fullName, desc, aiSummary ?? '', lang ?? '', ...topics].join(' ')
        ),
      };
    });

  const languageChips: FilterChip[] = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 15)
    .map(([key, count]) => ({ key, label: key, count }));

  return { items, languageChips };
}

export function sortTrendingRepos(
  items: TrendingRepoItem[],
  mode: TrendingSortMode
): TrendingRepoItem[] {
  const copy = [...items];
  if (mode === 'delta7d') {
    return copy.sort((a, b) => {
      const da = a.delta7d ?? Number.NEGATIVE_INFINITY;
      const db = b.delta7d ?? Number.NEGATIVE_INFINITY;
      if (db !== da) return db - da;
      return b.stars - a.stars;
    });
  }
  if (mode === 'stars') {
    return copy.sort((a, b) => b.stars - a.stars);
  }
  if (mode === 'newest') {
    return copy.sort((a, b) => b.enteredAt - a.enteredAt || b.stars - a.stars);
  }
  return copy.sort((a, b) => {
    const da = a.delta24h ?? Number.NEGATIVE_INFINITY;
    const db = b.delta24h ?? Number.NEGATIVE_INFINITY;
    if (db !== da) return db - da;
    return b.stars - a.stars;
  });
}

export function trendingRepoToSearchCard(item: TrendingRepoItem, lang: Lang): RadarCard {
  const badges: CardBadge[] = [];
  if (typeof item.delta24h === 'number' && item.delta24h !== 0) {
    badges.push({
      text: `24h ${item.delta24h > 0 ? `+${item.delta24h}` : item.delta24h}`,
      tone: item.delta24h > 0 ? 'accent' : 'muted',
    });
  }
  if (typeof item.delta7d === 'number' && item.delta7d !== 0) {
    badges.push({
      text: `7d ${item.delta7d > 0 ? `+${item.delta7d}` : item.delta7d}`,
      tone: item.delta7d > 0 ? 'blue' : 'muted',
    });
  }
  if (item.language) {
    badges.push({ text: item.language, tone: 'purple' });
  }
  return {
    id: `trending:${item.id}`,
    title: item.full_name,
    url: item.html_url,
    score: item.stars,
    favKey: normalizeRepoKey(item.full_name),
    summary: item.aiSummary || item.description || (lang === 'zh' ? '暂无项目简介' : 'No description'),
    badges,
    filterKeys: {
      category: item.language || 'other',
      tags: item.topics,
    },
    searchText: item.searchText,
  };
}

export async function fetchGithubTrending(
  opts: { forceRefresh?: boolean } = {}
): Promise<TrendingResult> {
  if (!opts.forceRefresh) {
    const cached = await getCached<RawTrendingProject[]>(TRENDING_CACHE_KEY, TRENDING_CACHE_TTL_MS);
    if (cached && !cached.expired && Array.isArray(cached.data)) {
      const norm = normalizeTrendingItems(cached.data);
      return {
        ...norm,
        totalCount: norm.items.length,
        fetchedAt: cached.fetchedAt,
      };
    }
  }

  const resp = await fetch(TRENDING_PROJECTS_API, {
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw new Error(`开源热点接口返回 HTTP ${resp.status}`);
  }
  const payload = (await resp.json()) as RawTrendingResponse;
  const slimmed = Array.isArray(payload.items) ? payload.items.map(slimProject) : [];
  const fetchedAt = await setCached(TRENDING_CACHE_KEY, slimmed);
  const norm = normalizeTrendingItems(slimmed);
  return {
    ...norm,
    totalCount: norm.items.length,
    fetchedAt,
  };
}

export async function submitRepoForPublicTracking(
  repoUrl: string
): Promise<TrendingSubmissionResult> {
  const resp = await fetch(TRENDING_SUBMISSIONS_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({ url: repoUrl }),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await resp.json().catch(() => ({}))) as TrendingSubmissionResult;
  if (!resp.ok) {
    throw new Error(data.error || `HTTP ${resp.status}`);
  }
  return data;
}

export async function pollSubmissionStatus(
  submissionId: string
): Promise<TrendingSubmissionResult> {
  const resp = await fetch(`${TRENDING_SUBMISSIONS_API}/${encodeURIComponent(submissionId)}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  const data = (await resp.json().catch(() => ({}))) as TrendingSubmissionResult;
  if (!resp.ok) {
    throw new Error(data.error || `HTTP ${resp.status}`);
  }
  return data;
}
