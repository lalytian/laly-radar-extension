import type {
  BlogSortMode,
  DealSortMode,
  LangPref,
  MainTabId,
  PoolLayerKey,
  SearchEngineId,
  TrendingSortMode,
} from '../types/radar';
import {
  DEFAULT_ENABLED_TABS,
  getTabDefaultSubTabs,
  isValidMainTabId,
  normalizeEnabledTabs,
  resolveActiveTab,
} from './tabRegistry';
import {
  DEFAULT_PINNED_TOOL_IDS,
  getTabDomain,
  isToolTab,
  isValidStartupDomainMode,
  isValidTabDomain,
  normalizePinnedToolIds,
  resolveStartupNavigation,
  type StartupDomainMode,
  type TabDomainId,
} from './domainNavigation';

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
  const legacyRe =
    /^(?:cache:v[123456]:deals:|cache:v1:raw_pool:|cache:v[23]:ai:|cache:v3:vps-cn:|cache:v3:cloud-global:|cache:v3:nav:fuli:|cache:v1:go:|cache:v1:reset:entries)/;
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
    return;
  }
  for (const k of Array.from(memoryFallback.keys())) {
    if (legacyRe.test(k)) {
      memoryFallback.delete(k);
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
  enabledTabs: MainTabId[];
  activeSubTabs: Record<string, string>;
  searchEngine: SearchEngineId;
  searchCollapsed: boolean;
  tabsCollapsed: boolean;
  filtersCollapsed: boolean;
  langPref: LangPref;
  dealSort: DealSortMode;
  blogSort: BlogSortMode;
  trendingSort: TrendingSortMode;
  activeDomain: TabDomainId;
  lastTabByDomain: Partial<Record<TabDomainId, MainTabId>>;
  pinnedToolIds: MainTabId[];
  startupDomainMode: StartupDomainMode;
  hasSavedPrefs?: boolean;
}

const DEFAULT_PREFS: UiPrefs = {
  activeTab: 'bookmarks',
  enabledTabs: [...DEFAULT_ENABLED_TABS],
  activeSubTabs: getTabDefaultSubTabs(),
  searchEngine: 'pool',
  searchCollapsed: false,
  tabsCollapsed: false,
  filtersCollapsed: false,
  langPref: 'auto',
  dealSort: 'newest',
  blogSort: 'newest',
  trendingSort: 'delta24h',
  activeDomain: 'tools',
  lastTabByDomain: { tools: 'bookmarks', radar: 'deals' },
  pinnedToolIds: [...DEFAULT_PINNED_TOOL_IDS],
  startupDomainMode: 'remember',
};

function sanitizeLastTabByDomain(raw: unknown): Partial<Record<TabDomainId, MainTabId>> {
  const out: Partial<Record<TabDomainId, MainTabId>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const domain of ['tools', 'radar', 'games'] as const) {
    const val = obj[domain];
    if (isValidMainTabId(val) && getTabDomain(val) === domain) {
      out[domain] = val;
    }
  }
  return out;
}

export async function loadUiPrefs(): Promise<UiPrefs> {
  const saved = await storageGet<Partial<UiPrefs>>(UI_PREFS_KEY);
  if (!saved || typeof saved !== 'object') {
    return {
      ...DEFAULT_PREFS,
      enabledTabs: [...DEFAULT_ENABLED_TABS],
      activeSubTabs: getTabDefaultSubTabs(),
      lastTabByDomain: { ...DEFAULT_PREFS.lastTabByDomain },
      pinnedToolIds: [...DEFAULT_PINNED_TOOL_IDS],
      hasSavedPrefs: false,
    };
  }
  let enabledTabs: MainTabId[];
  if (saved.enabledTabs === undefined) {
    const base = [...DEFAULT_ENABLED_TABS];
    if (isValidMainTabId(saved.activeTab) && !base.includes(saved.activeTab)) {
      base.push(saved.activeTab);
    }
    enabledTabs = base;
  } else {
    enabledTabs = normalizeEnabledTabs(saved.enabledTabs, DEFAULT_ENABLED_TABS);
  }
  const pinnedToolIds = normalizePinnedToolIds(saved.pinnedToolIds, DEFAULT_PINNED_TOOL_IDS);
  const startupDomainMode: StartupDomainMode = isValidStartupDomainMode(saved.startupDomainMode)
    ? saved.startupDomainMode
    : 'remember';
  const lastTabByDomain = sanitizeLastTabByDomain(saved.lastTabByDomain);
  const resolved = resolveStartupNavigation({
    hasSavedPrefs: true,
    savedActiveTab: saved.activeTab,
    lastTabByDomain,
    startupDomainMode,
    enabledTabs,
    pinnedToolIds,
  });
  const safeTab =
    isValidMainTabId(saved.activeTab) && isToolTab(saved.activeTab) && startupDomainMode === 'remember'
      ? saved.activeTab
      : startupDomainMode === 'remember'
        ? resolveActiveTab(saved.activeTab, enabledTabs)
        : resolved.tab;
  const activeDomain: TabDomainId = isValidTabDomain(saved.activeDomain) && startupDomainMode === 'remember'
    ? getTabDomain(safeTab)
    : resolved.domain;
  if (!lastTabByDomain[activeDomain]) {
    lastTabByDomain[activeDomain] = safeTab;
  }
  const mergedSubTabs = {
    ...getTabDefaultSubTabs(),
    ...(saved.activeSubTabs && typeof saved.activeSubTabs === 'object' ? saved.activeSubTabs : {}),
  };
  if (
    mergedSubTabs.deals !== 'clues' &&
    mergedSubTabs.deals !== 'games' &&
    mergedSubTabs.deals !== 'tools' &&
    mergedSubTabs.deals !== 'ai_hotspots' &&
    mergedSubTabs.deals !== 'raw' &&
    mergedSubTabs.deals !== 'must_grab' &&
    mergedSubTabs.deals !== 'ai_daily'
  ) {
    mergedSubTabs.deals = 'clues';
  }
  if (
    mergedSubTabs.nav !== 'tree' &&
    mergedSubTabs.nav !== 'go' &&
    mergedSubTabs.nav !== 'favs'
  ) {
    mergedSubTabs.nav = 'tree';
  }
  return {
    activeTab: safeTab,
    enabledTabs,
    activeSubTabs: mergedSubTabs,
    searchEngine: saved.searchEngine ?? DEFAULT_PREFS.searchEngine,
    searchCollapsed: Boolean(saved.searchCollapsed),
    tabsCollapsed: Boolean(saved.tabsCollapsed),
    filtersCollapsed: Boolean(saved.filtersCollapsed),
    langPref: saved.langPref ?? DEFAULT_PREFS.langPref,
    dealSort: saved.dealSort ?? DEFAULT_PREFS.dealSort,
    blogSort: saved.blogSort ?? DEFAULT_PREFS.blogSort,
    trendingSort: saved.trendingSort ?? DEFAULT_PREFS.trendingSort,
    activeDomain,
    lastTabByDomain,
    pinnedToolIds,
    startupDomainMode,
    hasSavedPrefs: true,
  };
}

let uiPrefsSaveQueue: Promise<unknown> = Promise.resolve();

export function saveUiPrefs(partial: Partial<UiPrefs>): Promise<UiPrefs> {
  const run = uiPrefsSaveQueue.then(async () => {
    const current = await loadUiPrefs();
    const nextEnabledTabs =
      partial.enabledTabs !== undefined
        ? normalizeEnabledTabs(partial.enabledTabs, current.enabledTabs)
        : current.enabledTabs;
    const candidateTab = partial.activeTab ?? current.activeTab;
    const nextActiveTab =
      isValidMainTabId(candidateTab) && isToolTab(candidateTab)
        ? candidateTab
        : resolveActiveTab(candidateTab, nextEnabledTabs);
    const nextPinnedToolIds =
      partial.pinnedToolIds !== undefined
        ? normalizePinnedToolIds(partial.pinnedToolIds, current.pinnedToolIds)
        : current.pinnedToolIds;
    const nextStartupMode: StartupDomainMode =
      partial.startupDomainMode !== undefined && isValidStartupDomainMode(partial.startupDomainMode)
        ? partial.startupDomainMode
        : current.startupDomainMode;
    const nextDomain: TabDomainId =
      partial.activeDomain !== undefined && isValidTabDomain(partial.activeDomain)
        ? partial.activeDomain
        : getTabDomain(nextActiveTab);
    const nextLastByDomain: Partial<Record<TabDomainId, MainTabId>> = {
      ...current.lastTabByDomain,
      ...(partial.lastTabByDomain ? sanitizeLastTabByDomain(partial.lastTabByDomain) : {}),
      [getTabDomain(nextActiveTab)]: nextActiveTab,
    };
    const nextPrefs: UiPrefs = {
      ...current,
      ...partial,
      enabledTabs: nextEnabledTabs,
      activeTab: nextActiveTab,
      activeDomain: nextDomain,
      lastTabByDomain: nextLastByDomain,
      pinnedToolIds: nextPinnedToolIds,
      startupDomainMode: nextStartupMode,
      hasSavedPrefs: true,
      activeSubTabs: {
        ...current.activeSubTabs,
        ...(partial.activeSubTabs ?? {}),
      },
    };
    await storageSet(UI_PREFS_KEY, nextPrefs);
    return nextPrefs;
  });
  uiPrefsSaveQueue = run.catch(() => undefined);
  return run;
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
