import { t } from '../lib/i18n';
import type { GithubRepoItem, Lang, SearchEngineId } from '../types/radar';

export interface SearchEngineDef {
  id: SearchEngineId;
  label: string;
  external: boolean;
  buildUrl?: (query: string) => string;
}

export const SEARCH_ENGINES: SearchEngineDef[] = [
  { id: 'pool', label: '本站池', external: false },
  { id: 'penetrate', label: '穿透原始池', external: false },
  {
    id: 'google',
    label: 'Google',
    external: true,
    buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'baidu',
    label: '百度',
    external: true,
    buildUrl: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`,
  },
  {
    id: 'bing',
    label: 'Bing',
    external: true,
    buildUrl: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'ddg',
    label: 'DuckDuckGo',
    external: true,
    buildUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'github',
    label: 'GitHub',
    external: true,
    buildUrl: (q) => `https://github.com/search?q=${encodeURIComponent(q)}&type=repositories`,
  },
];

export function getSearchEngines(lang: Lang): SearchEngineDef[] {
  return SEARCH_ENGINES.map((eng) => {
    if (eng.id === 'pool') return { ...eng, label: t(lang, 'poolLabel') };
    if (eng.id === 'penetrate') return { ...eng, label: t(lang, 'penetrateLabel') };
    if (eng.id === 'baidu' && lang === 'en') return { ...eng, label: 'Baidu' };
    return eng;
  });
}

export function buildExternalSearchUrl(engineId: SearchEngineId, query: string): string | null {
  const def = SEARCH_ENGINES.find((e) => e.id === engineId);
  if (!def || !def.external || !def.buildUrl) return null;
  const trimmed = query.trim();
  if (!trimmed) return null;
  return def.buildUrl(trimmed);
}

export interface GithubSearchResponse {
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  items: GithubRepoItem[];
}

export async function searchGithubFederated(
  query: string,
  opts: { page?: number; limit?: number; full?: boolean } = {}
): Promise<GithubSearchResponse> {
  const q = query.trim();
  if (q.length < 2) {
    throw new Error('请输入至少 2 个字符再进行 GitHub 联邦搜索');
  }
  const page = opts.page ?? 1;
  const limit = opts.limit ?? 30;
  const full = opts.full ?? true;

  const url = `https://lalyvip.com/trending/api/search/github?q=${encodeURIComponent(
    q
  )}&full=${full}&limit=${limit}&page=${page}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`GitHub 联邦搜索返回 ${res.status}`);
  }
  const raw = (await res.json()) as Record<string, unknown>;
  const dataObj =
    raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;
  const metaObj =
    raw?.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta)
      ? (raw.meta as Record<string, unknown>)
      : raw;
  const totalRaw =
    dataObj.cached_total ?? dataObj.total ?? metaObj.total ?? 0;
  const items = Array.isArray(dataObj.items) ? (dataObj.items as GithubRepoItem[]) : [];
  const pageNum = typeof metaObj.page === 'number' ? metaObj.page : typeof dataObj.page === 'number' ? dataObj.page : page;
  const pageSizeNum =
    typeof metaObj.page_size === 'number'
      ? metaObj.page_size
      : typeof dataObj.pageSize === 'number'
        ? dataObj.pageSize
        : limit;
  const totalNum = typeof totalRaw === 'number' ? totalRaw : items.length;
  const pagesNum =
    typeof metaObj.total_pages === 'number'
      ? metaObj.total_pages
      : typeof dataObj.pages === 'number'
        ? dataObj.pages
        : Math.max(1, Math.ceil(totalNum / Math.max(1, pageSizeNum)));
  return {
    total: totalNum,
    page: pageNum,
    pageSize: pageSizeNum,
    pages: pagesNum,
    items,
  };
}

export interface TranslateResult {
  status: 'completed' | 'pending' | 'processing' | 'failed';
  translatedDesc?: string;
  queuePosition?: number;
  errorMessage?: string;
}

export async function requestGithubTranslation(
  name: string,
  description: string,
  opts: { force?: boolean; boostPriority?: boolean } = {}
): Promise<TranslateResult> {
  const res = await fetch('https://lalyvip.com/trending/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      description,
      force: Boolean(opts.force),
      boostPriority: opts.boostPriority ?? true,
    }),
    signal: AbortSignal.timeout(12000),
  });
  const raw = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: Partial<TranslateResult>;
    error?: string | { message?: string };
  } & Partial<TranslateResult>;
  if (!res.ok || raw?.ok === false) {
    const errMsg =
      typeof raw.error === 'string'
        ? raw.error
        : raw.error && typeof raw.error === 'object'
          ? raw.error.message || `HTTP ${res.status}`
          : `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  const data =
    raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;
  return {
    status: data.status ?? 'pending',
    translatedDesc: data.translatedDesc,
    queuePosition: data.queuePosition,
    errorMessage: data.errorMessage,
  };
}

export async function pollGithubTranslation(
  name: string,
  description: string
): Promise<{ exists: boolean; item?: TranslateResult }> {
  const url = `https://lalyvip.com/trending/api/translate?name=${encodeURIComponent(
    name
  )}&description=${encodeURIComponent(description)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = (await res.json()) as {
    ok?: boolean;
    data?: { exists?: boolean; item?: TranslateResult };
    exists?: boolean;
    item?: TranslateResult;
  };
  const inner =
    raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;
  return {
    exists: Boolean(inner?.exists),
    item: inner?.item,
  };
}
