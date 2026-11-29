import type {
  BlogSortMode,
  DealSortMode,
  LangPref,
  MainTabId,
  PoolLayerKey,
  SearchEngineId,
  TrendingSortMode,
} from '../types/radar';

export const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes for semi-static catalogs
export const DEALS_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes for live deals radar
export const RESET_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for AI reset radar
export const BLOG_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes for blog posts
export const TRENDING_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes for GitHub trending
export const RANKINGS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes for rankings & leaderboards

export function getTabCacheTtlMs(tab: MainTabId): number {
  if (tab === 'deals') return DEALS_CACHE_TTL_MS;
  if (tab === 'reset') return RESET_CACHE_TTL_MS;
  if (tab === 'blog') return BLOG_CACHE_TTL_MS;
  if (tab === 'trending') return TRENDING_CACHE_TTL_MS;
  if (tab === 'rankings') return RANKINGS_CACHE_TTL_MS;
  return CACHE_TTL_MS;
}

const UI_PREFS_KEY = 'laly_radar_ui_prefs';
const RADAR_API_SETTINGS_KEY = 'laly_radar_api_settings';
const memoryFallback = new Map<string, unknown>();

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export async function storageGet<T>(key: string): Promise<T | null> {
  if (hasChromeStorage()) {
    const res = await chrome.storage.local.get([key]);
    return (res[key] as T | undefined) ?? null;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  return (memoryFallback.get(key) as T | undefined) ?? null;
}

export async function storageSet<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {
      // Evict other cached feed keys on quota pressure, never touching laly_radar_* user data
      if (key.startsWith('cache:')) {
        try {
          const all = await chrome.storage.local.get(null);
          const evictKeys = Object.keys(all).filter(
            (k) => k.startsWith('cache:') && k !== key
          );
          if (evictKeys.length > 0) {
            await chrome.storage.local.remove(evictKeys);
            await chrome.storage.local.set({ [key]: value });
          }
        } catch {
          // Ignore unrecoverable storage quota errors gracefully
        }
      }
    }
    return;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota exceeded
    }
    return;
  }
  memoryFallback.set(key, value);
}

export async function purgeLegacyCaches(): Promise<void> {
  const legacyRe = /^(?:cache:v[12345]:deals:|cache:v1:raw_pool:|cache:v6:deals:hot$)/;
  if (hasChromeStorage()) {
    try {
      const all = await chrome.storage.local.get(null);
      const legacyKeys = Object.keys(all).filter((k) => legacyRe.test(k));
      if (legacyKeys.length > 0) {
        await chrome.storage.local.remove(legacyKeys);
      }
    } catch {
      // Ignore storage inspection failures
    }
    return;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && legacyRe.test(k)) toRemove.push(k);
      }
      for (const k of toRemove) {
        localStorage.removeItem(k);
      }
    } catch {
      // Ignore localStorage cleanup failures
    }
  }
}

export async function storageRemove(key: string): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove([key]);
    return;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(key);
    return;
  }
  memoryFallback.delete(key);
}

export interface CacheEnvelope<T> {
  data: T;
  fetchedAt: number;
  expired: boolean;
}

export async function getCached<T>(
  key: string,
  ttlMs: number = CACHE_TTL_MS
): Promise<CacheEnvelope<T> | null> {
  const stored = await storageGet<{ data: T; fetchedAt: number }>(key);
  if (!stored || typeof stored.fetchedAt !== 'number' || stored.data === undefined) {
    return null;
  }
  return {
    data: stored.data,
    fetchedAt: stored.fetchedAt,
    expired: Date.now() - stored.fetchedAt > ttlMs,
  };
}

export async function setCached<T>(key: string, data: T): Promise<number> {
  const fetchedAt = Date.now();
  await storageSet(key, { data, fetchedAt });
  return fetchedAt;
}

export function clearBadge(): void {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'CLEAR_BADGE' }, () => {
        // Read lastError to avoid unchecked runtime.lastError warnings
        void chrome.runtime.lastError;
      });
    }
  } catch {
    // Ignore outside extension context
  }
}

export interface UiPrefs {
  activeTab: MainTabId;
  activeSubTabs: Record<string, string>;
  searchEngine: SearchEngineId;
  searchCollapsed: boolean;
  tabsCollapsed: boolean;
  filtersCollapsed: boolean;
  langPref: LangPref;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
}

const VALID_MAIN_TABS = new Set<MainTabId>([
  'deals',
  'reset',
  'trending',
  'rankings',
  'ai-cn',
  'ai-global',
  'cloud-cn',
  'cloud-global',
  'nav',
  'blog',
  'notes',
  'saved',
]);

const DEFAULT_PREFS: UiPrefs = {
  activeTab: 'deals',
  activeSubTabs: {
    deals: 'clues',
    reset: 'all',
    trending: 'hot',
    rankings: 'all',
    'ai-cn': 'benefits',
    'ai-global': 'benefits',
    'cloud-cn': 'all',
    'cloud-global': 'all',
    nav: 'tree',
    blog: 'all',
    notes: 'default',
    saved: 'all',
  },
  searchEngine: 'pool',
  searchCollapsed: false,
  tabsCollapsed: false,
  filtersCollapsed: false,
  langPref: 'auto',
  dealSort: 'newest',
  blogSort: 'newest',
  trendingSort: 'delta24h',
};

export async function loadUiPrefs(): Promise<UiPrefs> {
  const saved = await storageGet<Partial<UiPrefs>>(UI_PREFS_KEY);
  if (!saved) return { ...DEFAULT_PREFS, activeSubTabs: { ...DEFAULT_PREFS.activeSubTabs } };
  const safeTab =
    saved.activeTab && VALID_MAIN_TABS.has(saved.activeTab)
      ? saved.activeTab
      : DEFAULT_PREFS.activeTab;
  const mergedSubTabs = { ...DEFAULT_PREFS.activeSubTabs, ...(saved.activeSubTabs ?? {}) };
  if (
    mergedSubTabs.deals !== 'clues' &&
    mergedSubTabs.deals !== 'raw' &&
    mergedSubTabs.deals !== 'must_grab'
  ) {
    mergedSubTabs.deals = 'clues';
  }
  return {
    activeTab: safeTab,
    activeSubTabs: mergedSubTabs,
    searchEngine: saved.searchEngine ?? DEFAULT_PREFS.searchEngine,
    searchCollapsed: Boolean(saved.searchCollapsed),
    tabsCollapsed: Boolean(saved.tabsCollapsed),
    filtersCollapsed: Boolean(saved.filtersCollapsed),
    langPref: saved.langPref ?? DEFAULT_PREFS.langPref,
    dealSort: saved.dealSort ?? DEFAULT_PREFS.dealSort,
    blogSort: saved.blogSort ?? DEFAULT_PREFS.blogSort,
    trendingSort: saved.trendingSort ?? DEFAULT_PREFS.trendingSort,
  };
}

export async function saveUiPrefs(partial: Partial<UiPrefs>): Promise<void> {
  const current = await loadUiPrefs();
  await storageSet(UI_PREFS_KEY, {
    ...current,
    ...partial,
    activeSubTabs: {
      ...current.activeSubTabs,
      ...(partial.activeSubTabs ?? {}),
    },
  });
}

export interface RadarApiSettings {
  token: string;
  operator: string;
  lastLayer?: PoolLayerKey;
}

export async function loadRadarApiSettings(): Promise<RadarApiSettings> {
  const saved = await storageGet<Partial<RadarApiSettings>>(RADAR_API_SETTINGS_KEY);
  return {
    token: typeof saved?.token === 'string' ? saved.token : '',
    operator: typeof saved?.operator === 'string' && saved.operator.trim() ? saved.operator : 'operator',
    lastLayer: saved?.lastLayer,
  };
}

export async function saveRadarApiSettings(partial: Partial<RadarApiSettings>): Promise<void> {
  const current = await loadRadarApiSettings();
  await storageSet(RADAR_API_SETTINGS_KEY, {
    ...current,
    ...partial,
  });
}
