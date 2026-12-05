import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hookState = {
  cursor: 0,
  slots: [] as unknown[],
  effects: [] as Array<() => unknown>,
  cleanups: [] as Array<() => void>,
};

function resetHooks() {
  for (const c of hookState.cleanups) {
    try {
      c();
    } catch {
      // ignore cleanup error
    }
  }
  hookState.cursor = 0;
  hookState.slots = [];
  hookState.effects = [];
  hookState.cleanups = [];
}

function beginRender() {
  hookState.cursor = 0;
  hookState.effects = [];
}

function flushEffects() {
  const list = [...hookState.effects];
  hookState.effects = [];
  for (const fn of list) {
    const res = fn();
    if (typeof res === 'function') {
      hookState.cleanups.push(res as () => void);
    }
  }
}

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const mocked = {
    ...actual,
    useState: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      }
      const setState = (next: unknown) => {
        hookState.slots[idx] =
          typeof next === 'function' ? (next as (prev: unknown) => unknown)(hookState.slots[idx]) : next;
      };
      return [hookState.slots[idx], setState];
    },
    useRef: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = { current: init };
      }
      return hookState.slots[idx];
    },
    useMemo: (fn: () => unknown) => {
      hookState.cursor++;
      return fn();
    },
    useCallback: (fn: unknown) => {
      hookState.cursor++;
      return fn;
    },
    useEffect: (fn: () => unknown) => {
      hookState.cursor++;
      hookState.effects.push(fn);
    },
    useSyncExternalStore: <T>(_subscribe: unknown, getSnapshot: () => T) => {
      hookState.cursor++;
      return getSnapshot();
    },
    useDebugValue: () => {},
  };
  return { ...mocked, default: mocked };
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useAppAuthAndSync } from '../../src/app/useAppAuthAndSync';
import { useAppDataSlots } from '../../src/app/useAppDataSlots';
import { useAppFavoritesAndClaims } from '../../src/app/useAppFavoritesAndClaims';
import { useAppFilters } from '../../src/app/useAppFilters';
import { useAppHydration } from '../../src/app/useAppHydration';
import { useAppIntentAndPetActions } from '../../src/app/useAppIntentAndPetActions';
import { useAppNavigationAndTabs } from '../../src/app/useAppNavigationAndTabs';
import { useAppPet } from '../../src/app/useAppPet';
import { useAppSearch } from '../../src/app/useAppSearch';
import { useAppShellHandlers } from '../../src/app/useAppShellHandlers';
import { AppTopShell } from '../../src/app/AppTopShell';
import { AppMainViewport } from '../../src/app/AppMainViewport';
import { useFilterConfig } from '../../src/app/useFilterConfig';
import { createInitialUiTouchedFlags, type ExternalDrawerIntent, type UiTouchedFlags } from '../../src/app/types';
import { DEFAULT_ENABLED_TABS } from '../../src/lib/tabRegistry';
import { DEFAULT_USER_PREFERENCES, USER_PREFS_STORAGE_KEY } from '../../src/lib/preferences';
import {
  resetGameBridgeForTest,
  resetGameStoreForTest,
  resetWalletQueueForTest,
} from '../../src/features/game-platform';
import { resetAppStoreForTest } from '../../src/store/useAppStore';
import type {
  BlogSortMode,
  DealSortMode,
  Lang,
  LangPref,
  MainTabId,
  RadarCard,
  SearchState,
  TrendingSortMode,
} from '../../src/types/radar';

function makeCard(id: string, vendor = 'OpenAI'): RadarCard {
  return {
    id,
    favKey: `deal:${id}`,
    claimKey: `deal:${id}`,
    claimSourceTab: 'deals',
    title: `Card ${id}`,
    vendor,
    url: `https://example.com/${id}`,
    summary: `Summary ${id}`,
    metaLine: '9.0',
    badges: [{ text: 'AI', tone: 'accent' }],
    score: 9,
    createdAt: '2026-12-04T00:00:00Z',
    filterKeys: { category: 'ai_credit', kind: 'free', status: 'ok', tags: ['ai'] },
    searchText: `card ${id} ${vendor}`.toLowerCase(),
  };
}

function makeDefaultSubTabs(): Record<MainTabId, string> {
  return {
    deals: 'clues',
    'ai-news': '',
    reset: 'events',
    trending: 'hot',
    rankings: 'all',
    'ai-cn': 'benefits',
    'ai-global': 'benefits',
    'cloud-cn': 'all',
    'cloud-global': 'all',
    relays: '',
    nav: 'sites',
    blog: 'all',
    bookmarks: '',
    'tab-stash': '',
    'tab-freezer': '',
    'ip-check': '',
    'qr-shortlink': '',
    'totp-calc': '',
    notes: '',
    saved: '',
    subscriptions: '',
    'wooden-fish': '',
    'weapon-forge': '',
    'gold-mines': '',
    'game-mall': '',
  };
}

function makeTouchedRef(): React.MutableRefObject<UiTouchedFlags> {
  return { current: createInitialUiTouchedFlags() };
}

function setupGlobals() {
  const storageMap = new Map<string, unknown>();
  const storageListeners: Array<(changes: Record<string, chrome.storage.StorageChange>, area: string) => void> = [];
  const winListeners = new Map<string, Array<(e: unknown) => void>>();

  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });

  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener: vi.fn((type: string, cb: (e: unknown) => void) => {
      const list = winListeners.get(type) ?? [];
      list.push(cb);
      winListeners.set(type, list);
    }),
    removeEventListener: vi.fn((type: string, cb: (e: unknown) => void) => {
      const list = winListeners.get(type) ?? [];
      winListeners.set(
        type,
        list.filter((fn) => fn !== cb)
      );
    }),
    open: vi.fn(),
  });

  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });

  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '1.1.1' }),
      sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ ok: true })),
    },
    action: {
      setBadgeText: vi.fn(async () => {}),
    },
    storage: {
      local: {
        get: vi.fn(async (keys: string | string[]) => {
          const out: Record<string, unknown> = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            if (storageMap.has(k)) out[k] = storageMap.get(k);
          }
          return out;
        }),
        set: vi.fn(async (items: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(items)) storageMap.set(k, v);
        }),
        remove: vi.fn(async (keys: string | string[]) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) storageMap.delete(k);
        }),
      },
      onChanged: {
        addListener: vi.fn((cb: (changes: Record<string, chrome.storage.StorageChange>, area: string) => void) => {
          storageListeners.push(cb);
        }),
        removeListener: vi.fn(),
      },
    },
    permissions: {
      contains: vi.fn(async () => true),
      request: vi.fn(async () => true),
      remove: vi.fn(async () => true),
    },
    identity: {
      getRedirectURL: vi.fn(() => 'https://ext.chromiumapp.org/oauth'),
      launchWebAuthFlow: vi.fn((opts: { url: string }, cb?: (u?: string) => void) => {
        const u = new URL(opts.url);
        cb?.(`https://ext.chromiumapp.org/oauth?code=code1&state=${u.searchParams.get('state') || ''}`);
      }),
    },
    tabs: {
      create: vi.fn(async () => ({})),
    },
  });

  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/deals')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          data: {
            items: [{ id: 'd1', title: 'Deal 1', url: 'https://lalyvip.com/d1', vendor: 'OpenAI', score: 9 }],
            total: 1,
            has_more: false,
            pagination: { page: 1, page_size: 20, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false },
          },
        }),
      };
    }
    if (url.includes('/counts')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ data: { clues: 5, games: 2, tools: 3, mustgrab: 1, hotspots: 4, raw: 10 } }),
      };
    }
    if (url.includes('/channels/manifest')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ version: 1, channels: [], announcements: [] }),
      };
    }
    if (url.includes('/auth/')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          access_token: 'tok-fresh',
          refresh_token: 'rt-fresh',
          expires_in: 3600,
          user: { id: 'u1', display_name: 'Tester', email: 't@lalyvip.com', role: 'admin' },
        }),
      };
    }
    if (url.includes('/search-pools')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          query: 'claude',
          mode: 'penetrated',
          total: 1,
          marked_total: 1,
          layers: {
            raw_signals: { count_hint: 1, rows: [{ id: 1, signal_id: 1, title: 'Hit 1', marks: [] }] },
            primary_filtered_pool: { count_hint: 0, rows: [] },
            classified_pool: { count_hint: 0, rows: [] },
          },
        }),
      };
    }
    if (url.includes('/marks')) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ ok: true }) };
    }
    if (url.includes('api.github.com') || url.includes('github')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ total_count: 1, items: [{ id: 1, full_name: 'org/ai', stargazers_count: 50, html_url: 'https://github.com/org/ai' }] }),
      };
    }
    if (url.includes('/go/meta')) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ boards: [{ slug: 'ai', name: 'AI', count: 1 }], active_total: 1 }) };
    }
    if (url.includes('/go/board')) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ slug: 'ai', page: 1, limit: 24, total: 1, has_more: false, items: [] }) };
    }
    if (url.includes('/go/search')) {
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ q: 'ai', count: 1, items: [] }) };
    }
    return {
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({ data: { items: [], total: 0, logs: [], badges: [] }, items: [], categories: [], vendors: [], platforms: [], keys: [], logs: [], badges: [], favorites: [] }),
    };
  });

  vi.stubGlobal('fetch', fetchMock);
  return { storageMap, storageListeners, winListeners, fetchMock };
}

describe('Core App hooks and controllers unit coverage', () => {
  beforeEach(() => {
    resetHooks();
    resetAppStoreForTest();
    resetGameBridgeForTest();
    resetWalletQueueForTest();
    resetGameStoreForTest();
  });

  afterEach(() => {
    resetHooks();
    resetAppStoreForTest();
    resetGameBridgeForTest();
    resetWalletQueueForTest();
    resetGameStoreForTest();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('exercises useAppFilters, useAppAuthAndSync, useAppPet, useAppFavoritesAndClaims & useAppNavigationAndTabs', async () => {
    const { storageMap } = setupGlobals();
    beginRender();

    const uiTouchedRef = makeTouchedRef();
    const activeTabRef = { current: 'deals' as MainTabId };
    const enabledTabsRef = { current: [...DEFAULT_ENABLED_TABS] };
    const uiPrefsLoadedRef = { current: true };
    const scrollEl = { scrollTop: 0, scrollHeight: 400, clientHeight: 200, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const scrollContainerRef = { current: scrollEl as unknown as HTMLDivElement };
    const refreshCtxRef = {
      current: {
        activeTab: 'deals' as MainTabId,
        enabledTabs: [...DEFAULT_ENABLED_TABS],
        subTabs: makeDefaultSubTabs(),
        lang: 'zh' as Lang,
        ensureCurrentTabLoaded: vi.fn(),
      },
    };

    let activeTab: MainTabId = 'deals';
    let enabledTabs: MainTabId[] = [...DEFAULT_ENABLED_TABS];
    let subTabs = makeDefaultSubTabs();
    let calendarOpen = false;
    let activeDyn: string | null = null;
    let searchState: SearchState = null;
    const setTabsCollapsedSpy = vi.fn();

    const auth = useAppAuthAndSync({ lang: 'zh', uiTouchedRef });
    const filters = useAppFilters({
      lang: 'zh',
      activeTab,
      calendarOpen,
      activeDynamicTabId: activeDyn,
      searchState,
      scrollContainerRef,
      uiTouchedRef,
    });
    const pet = useAppPet({
      enabledTabsRef,
      enabledDynamicIdsRef: auth.enabledDynamicIdsRef,
      userPrefsRef: auth.userPrefsRef,
    });
    const favsAndClaims = useAppFavoritesAndClaims({
      lang: 'zh',
      activeTab,
      clockTick: 0,
      authSessionRef: auth.authSessionRef,
      uiTouchedRef,
      resolveFreshJwt: auth.resolveFreshJwt,
      firePetEvent: pet.firePetEvent,
    });
    const nav = useAppNavigationAndTabs({
      activeTabRef,
      enabledTabsRef,
      uiPrefsLoadedRef,
      uiTouchedRef,
      scrollContainerRef,
      refreshCtxRef,
      gameTabs: ['wooden-fish', 'game-mall'],
      enabledDynamicIds: auth.enabledDynamicIds,
      activeDynamicTabId: activeDyn,
      filters,
      setActiveTab: (v) => {
        activeTab = typeof v === 'function' ? v(activeTab) : v;
      },
      setEnabledTabs: (v) => {
        enabledTabs = typeof v === 'function' ? v(enabledTabs) : v;
      },
      setSubTabs: (v) => {
        subTabs = typeof v === 'function' ? v(subTabs) : v;
      },
      setEnabledDynamicIds: auth.setEnabledDynamicIds,
      setActiveDynamicTabId: (v) => {
        activeDyn = typeof v === 'function' ? v(activeDyn) : v;
      },
      setCalendarOpen: (v) => {
        calendarOpen = typeof v === 'function' ? v(calendarOpen) : v;
      },
      setSubscriptionDayFilter: vi.fn(),
      setTabsCollapsed: setTabsCollapsedSpy,
      setExternalDrawerIntent: vi.fn(),
      setSearchState: (v) => {
        searchState = typeof v === 'function' ? v(searchState) : v;
      },
      setDebouncedRawQuery: vi.fn(),
      persistUserChannelRecord: auth.persistUserChannelRecord,
    });

    flushEffects();

    // Exercise filters
    filters.handleToggleFiltersCollapsed();
    filters.setQuickFilter('claude');
    filters.resetFilterValues();
    expect(scrollEl.addEventListener).toHaveBeenCalled();
    const onScrollFn = scrollEl.addEventListener.mock.calls[0]?.[1] as (() => void) | undefined;
    if (onScrollFn) {
      scrollEl.scrollTop = 100;
      onScrollFn();
      scrollEl.scrollTop = 5;
      onScrollFn();
    }

    // Exercise auth + update + snapshot
    auth.handleSaveRadarSettings('tok-123', 'tester');
    auth.handleUpdateUserPrefs({ searchDepthFull: true });
    await auth.handleSyncSnapshotNow();
    await auth.handleWipeCloudSnapshots();
    await auth.handleManualCheckUpdate();
    auth.handleDismissUpdate();
    await auth.handleRefreshChannelMarket(pet.firePetEvent);
    await auth.handleMarkAllNotificationsRead();
    await auth.handleClearReadNotifications();
    await auth.handleLogin('github');
    await auth.handleRefreshAuth();
    await auth.handleLogout();

    // Exercise pet
    pet.handleTogglePet();
    pet.handleDisablePet();
    pet.firePetEvent({ channelId: 'deals', kind: 'deal', title: 'New Deal' });
    await pet.replayPendingPetQueue();

    // Exercise favorites & claims
    const sampleCard = makeCard('c1');
    await favsAndClaims.handleToggleFavoriteCard(sampleCard);
    await favsAndClaims.handleToggleFavoriteRepo({
      full_name: 'org/repo',
      description: 'desc',
      html_url: 'https://github.com/org/repo',
    });
    await favsAndClaims.handleToggleFavoriteEvent({
      favKey: 'event:ev-1',
      title: 'Event 1',
      url: 'https://lalyvip.com/ev1',
      summary: 'AI event',
    });
    await favsAndClaims.handleToggleUrlFavorite({ title: 'Site', url: 'https://a.com', sourceTab: 'bookmarks' });
    await favsAndClaims.handleEnsureUrlFavorite({ title: 'Site2', url: 'https://b.com', sourceTab: 'tab-stash' });
    await favsAndClaims.handleAddFavFolder('MyFolder');
    await favsAndClaims.handleAutoStampCard(sampleCard);
    await favsAndClaims.handleToggleTodayStamp(sampleCard);
    await favsAndClaims.handleTogglePermanentBadge(sampleCard);
    await favsAndClaims.handleUnstampByKey('deal:c1', '2026-12-04');
    await favsAndClaims.handleTogglePermanentByMeta(
      { claim_key: 'deal:c1', source_tab: 'deals', title: 'C1', vendor: 'OpenAI', url: 'https://example.com' },
      false
    );

    // Exercise nav & tabOrder
    nav.handleSelectTab('ai-cn');
    nav.handleSelectSubTab('activities');
    nav.handleJumpToRawPool('claude');
    nav.handleOpenGameMall();
    nav.openSubscriptionsChannel('2026-12-04');
    nav.handleToggleTabsCollapsed();
    nav.handleToggleEnabledTab('notes');
    nav.handleMoveSubsetTab(enabledTabs, 'deals', 'down');
    nav.handleReorderEnabledTab('ai-cn', 'deals');
    nav.handlePinEnabledTabTop('ai-cn');
    nav.handleResetDefaultTabs();
    nav.handleSelectAllTabs();
    await nav.handleApplyChannelBundle(['deals', 'relays']);

    expect(activeTab).toBe('deals');
    expect(subTabs.deals).toBe('raw');
    expect(setTabsCollapsedSpy).toHaveBeenCalledTimes(1);
    expect(enabledTabs).toContain('deals');
    expect(enabledTabs).toContain('relays');
    expect(enabledTabs.length).toBeGreaterThanOrEqual(20);
    expect(storageMap.size).toBeGreaterThan(0);
  });

  it('exercises useAppCoreLoaders, useAppFeedLoaders, useAppDataSlots, useFilterConfig, useAppSearch & useAppShellHandlers', async () => {
    setupGlobals();
    beginRender();

    const uiTouchedRef = makeTouchedRef();
    const scrollContainerRef = { current: { scrollTop: 0 } as unknown as HTMLDivElement };
    let searchState: SearchState = null;
    let activeTab: MainTabId = 'deals';
    const subTabs = makeDefaultSubTabs();
    const dealSort: DealSortMode = 'newest';
    const blogSort: BlogSortMode = 'newest';
    const trendingSort: TrendingSortMode = 'delta24h';
    let langPref: LangPref = 'auto';

    const auth = useAppAuthAndSync({ lang: 'zh', uiTouchedRef });
    const filters = useAppFilters({
      lang: 'zh',
      activeTab,
      calendarOpen: false,
      activeDynamicTabId: null,
      searchState,
      scrollContainerRef,
      uiTouchedRef,
    });
    const pet = useAppPet({
      enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS] },
      enabledDynamicIdsRef: auth.enabledDynamicIdsRef,
      userPrefsRef: auth.userPrefsRef,
    });
    const favsAndClaims = useAppFavoritesAndClaims({
      lang: 'zh',
      activeTab,
      clockTick: 0,
      authSessionRef: auth.authSessionRef,
      uiTouchedRef,
      resolveFreshJwt: auth.resolveFreshJwt,
      firePetEvent: pet.firePetEvent,
    });
    const dataSlots = useAppDataSlots({
      lang: 'zh',
      activeTab,
      enabledTabs: [...DEFAULT_ENABLED_TABS],
      subTabs,
      dealSort,
      blogSort,
      trendingSort,
      prefsLoaded: true,
      calendarOpen: false,
      searchState,
      favorites: favsAndClaims.favorites,
      favoritedKeys: favsAndClaims.favoritedKeys,
      authSessionRef: auth.authSessionRef,
      filters,
      scrollMainToTop: vi.fn(),
      onClockTick: vi.fn(),
    });
    const search = useAppSearch({
      lang: 'zh',
      activeTab,
      subTabs,
      dealSort,
      dealQuickMode: filters.dealQuickMode,
      radarToken: 'tok-1',
      navData: dataSlots.navData,
      setNavData: dataSlots.setNavData,
      currentPoolCards: [makeCard('p1')],
      scrollContainerRef,
      uiTouchedRef,
      searchState,
      setSearchState: (v) => {
        searchState = typeof v === 'function' ? v(searchState) : v;
      },
      setCalendarOpen: vi.fn(),
      loadSlot: dataSlots.loadSlot,
      resolveFreshJwt: auth.resolveFreshJwt,
    });
    const nav = useAppNavigationAndTabs({
      activeTabRef: { current: activeTab },
      enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS] },
      uiPrefsLoadedRef: { current: true },
      uiTouchedRef,
      scrollContainerRef,
      refreshCtxRef: {
        current: {
          activeTab,
          enabledTabs: [...DEFAULT_ENABLED_TABS],
          subTabs,
          lang: 'zh',
          ensureCurrentTabLoaded: dataSlots.ensureCurrentTabLoaded,
        },
      },
      gameTabs: ['wooden-fish'],
      enabledDynamicIds: [],
      activeDynamicTabId: null,
      filters,
      setActiveTab: (v) => {
        activeTab = typeof v === 'function' ? v(activeTab) : v;
      },
      setEnabledTabs: vi.fn(),
      setSubTabs: vi.fn(),
      setEnabledDynamicIds: vi.fn(),
      setActiveDynamicTabId: vi.fn(),
      setCalendarOpen: vi.fn(),
      setSubscriptionDayFilter: vi.fn(),
      setTabsCollapsed: vi.fn(),
      setExternalDrawerIntent: vi.fn(),
      setSearchState: (v) => {
        searchState = typeof v === 'function' ? v(searchState) : v;
      },
      setDebouncedRawQuery: dataSlots.setDebouncedRawQuery,
      persistUserChannelRecord: auth.persistUserChannelRecord,
    });
    const shell = useAppShellHandlers({
      lang: 'zh',
      menuTabs: [...DEFAULT_ENABLED_TABS],
      gameTabs: ['wooden-fish', 'game-mall'],
      searchState,
      uiTouchedRef,
      setLangPref: (v) => {
        langPref = typeof v === 'function' ? v(langPref) : v;
      },
      setDealSort: vi.fn(),
      setBlogSort: vi.fn(),
      setTrendingSort: vi.fn(),
      filters,
      auth,
      favsAndClaims,
      dataSlots,
      nav,
      search,
    });

    // Exercise filterConfig across all tab families
    for (const tab of ['deals', 'ai-cn', 'cloud-cn', 'cloud-global', 'blog', 'reset', 'rankings', 'trending', 'nav'] as MainTabId[]) {
      const cfg = useFilterConfig({
        lang: 'zh',
        activeTab: tab,
        subTabs: { ...subTabs, deals: tab === 'deals' ? 'raw' : subTabs.deals },
        dealSort,
        blogSort,
        trendingSort,
        favorites: favsAndClaims.favorites,
        favFolders: favsAndClaims.favFolders,
        filters,
        dataSlots,
        onSelectSubTab: nav.handleSelectSubTab,
        onSelectDealSort: shell.handleDealSortChange,
        onSelectBlogSort: shell.handleBlogSortChange,
        onSelectTrendingSort: shell.handleTrendingSortChange,
      });
      const fc = cfg.filterConfig;
      expect(fc).not.toBeNull();
      expect(fc!.quickPlaceholder.length).toBeGreaterThan(0);
      if (tab === 'deals') {
        expect(fc!.subTabs?.some((s) => s.key === 'raw')).toBe(true);
      }
      if (fc!.subTabs?.length && fc!.onSelectSubTab) {
        fc!.onSelectSubTab(fc!.subTabs[0].key);
      }
      if (fc!.primaryChips?.length && fc!.onSelectPrimary) {
        fc!.onSelectPrimary(fc!.primaryChips[0].key);
      }
      if (fc!.sortOptions?.length && fc!.onSelectSort) {
        fc!.onSelectSort(fc!.sortOptions[0].key);
      }
      fc!.togglePills?.forEach((p) => p.onToggle());
    }

    // Exercise feed loaders across tabs
    dataSlots.ensureCurrentTabLoaded('deals', 'clues', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('deals', 'ai_hotspots', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('deals', 'raw', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('ai-cn', 'benefits', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('ai-global', 'benefits', true, 'en');
    dataSlots.ensureCurrentTabLoaded('cloud-cn', 'all', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('cloud-global', 'all', true, 'en');
    dataSlots.ensureCurrentTabLoaded('nav', 'sites', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('nav', 'go', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('blog', 'all', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('reset', 'events', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('rankings', 'all', true, 'zh');
    dataSlots.ensureCurrentTabLoaded('trending', 'hot', true, 'zh');
    dataSlots.reloadCachedTabsForLang('en');
    await dataSlots.handleToggleResetSubscribe('codex');
    await dataSlots.handleSubmitResetVote('ev-1', 'yes');

    // Exercise pagination & go search
    dataSlots.handleDealsCluesPageChange(2);
    dataSlots.handleDealsCluesPageSizeChange(50);
    dataSlots.handleRawPoolPageChange(2);
    dataSlots.handleRawPoolPageSizeChange(50);
    await dataSlots.handleLoadMoreGoBoard();

    // Exercise search modes
    search.setMainQuery('claude');
    search.handleEngineChange('penetrate');
    search.handleToggleSearchCollapsed();
    search.handleMainSearch();
    await search.runDeepSearch('claude', 'tok-1');
    search.handleUpdateDeepMarks(1, [{ signal_id: 1, mark_type: 'useful', note: 'note' }]);
    await search.runGithubSearch('ai', 1);
    search.handleClearSearch();

    // Exercise shell handlers
    shell.handleToggleLang();
    shell.handleMoveEnabledTab('deals', 'down');
    shell.handleMoveGameTab('wooden-fish', 'up');
    shell.onSaveRadarSettings('tok-1', 'op');

    // Render AppTopShell and AppMainViewport cleanly in SSR
    const topHtml = renderToStaticMarkup(
      React.createElement(AppTopShell, {
        lang: 'zh',
        activeTab: 'deals',
        enabledTabs: [...DEFAULT_ENABLED_TABS],
        menuTabs: [...DEFAULT_ENABLED_TABS],
        gameTabs: ['wooden-fish', 'game-mall'],
        subTabs,
        uiPrefsLoaded: true,
        tabsCollapsed: false,
        calendarOpen: false,
        activeDynamicTabId: null,
        activeDynamicTabObj: null,
        searchState: null,
        externalDrawerIntent: null as ExternalDrawerIntent,
        filterConfig: {
          subTabs: [{ key: 'clues', label: 'Clues', count: 1 }],
          activeSubTab: 'clues',
          onSelectSubTab: nav.handleSelectSubTab,
          quickPlaceholder: 'Search',
        },
        visibleCount: 1,
        totalCount: 1,
        auth,
        pet,
        favsAndClaims,
        dataSlots,
        filters,
        nav,
        intentAndPet: useAppIntentAndPetActions({
          authSessionRef: auth.authSessionRef,
          enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS] },
          refreshCtxRef: {
            current: {
              activeTab: 'deals',
              enabledTabs: [...DEFAULT_ENABLED_TABS],
              subTabs,
              lang: 'zh',
              ensureCurrentTabLoaded: dataSlots.ensureCurrentTabLoaded,
            },
          },
          resolveFreshJwt: auth.resolveFreshJwt,
          setActiveTab: vi.fn(),
          setSubTabs: vi.fn(),
          setActiveDynamicTabId: vi.fn(),
          setCalendarOpen: vi.fn(),
          setSearchState: vi.fn(),
          setExternalDrawerIntent: vi.fn(),
          setNotifications: auth.setNotifications,
          handleSelectTab: nav.handleSelectTab,
          handleSelectDynamicTab: nav.handleSelectDynamicTab,
          openSubscriptionsChannel: nav.openSubscriptionsChannel,
        }),
        search,
        onToggleLang: shell.handleToggleLang,
        onToggleCalendar: vi.fn(),
        onMoveEnabledTab: shell.handleMoveEnabledTab,
        onMoveGameTab: shell.handleMoveGameTab,
        onSaveRadarSettings: shell.onSaveRadarSettings,
        onLogin: shell.onLogin,
        onLogout: shell.onLogout,
      })
    );
    expect(topHtml).toContain('Laly');

    const mainHtml = renderToStaticMarkup(
      React.createElement(AppMainViewport, {
        scrollContainerRef,
        lang: 'zh',
        tabLabel: 'Deals',
        activeTab: 'deals',
        subTabs,
        dealSort,
        blogSort,
        trendingSort,
        calendarOpen: false,
        activeDynamicTabId: null,
        activeDynamicTabObj: null,
        subscriptionDayFilter: null,
        petActive: false,
        searchState: null,
        onSaveRadarSettings: shell.onSaveRadarSettings,
        onLogin: shell.onLogin,
        onClearSubscriptionDayFilter: vi.fn(),
        onCloseCalendar: vi.fn(),
        onOpenCalendar: vi.fn(),
        onQuickRemind: vi.fn(),
        onQuickReport: vi.fn(),
        auth,
        nav,
        search,
        filters,
        dataSlots,
        favsAndClaims,
      })
    );
    expect(mainHtml).toBeTruthy();
    expect(langPref).toBe('en');
  });

  it('exercises useAppHydration, useAppStorageListeners & useAppIntentAndPetActions', async () => {
    const { storageMap, storageListeners } = setupGlobals();
    storageMap.set(USER_PREFS_STORAGE_KEY, DEFAULT_USER_PREFERENCES);
    beginRender();

    const uiTouchedRef = makeTouchedRef();
    const auth = useAppAuthAndSync({ lang: 'zh', uiTouchedRef });
    const pet = useAppPet({
      enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS] },
      enabledDynamicIdsRef: auth.enabledDynamicIdsRef,
      userPrefsRef: auth.userPrefsRef,
    });
    const intentSetActiveTab = vi.fn();
    const intentSetSubTabs = vi.fn();
    const intentSetActiveDynamicTabId = vi.fn();
    const intentSetCalendarOpen = vi.fn();
    const intentSetSearchState = vi.fn();
    const drawerIntents: Array<{ drawer?: string; seq?: number } | null> = [];
    const intentSetExternalDrawerIntent = vi.fn((v: unknown) => {
      drawerIntents.push(typeof v === 'function' ? (v as (p: unknown) => { drawer?: string; seq?: number } | null)(null) : (v as { drawer?: string; seq?: number } | null));
    });
    const intentHandleSelectTab = vi.fn();
    const intentHandleSelectDynamicTab = vi.fn();
    const intentOpenSubs = vi.fn();

    const intentAndPet = useAppIntentAndPetActions({
      authSessionRef: auth.authSessionRef,
      enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS, 'ai-news'] },
      refreshCtxRef: {
        current: {
          activeTab: 'deals',
          enabledTabs: [...DEFAULT_ENABLED_TABS],
          subTabs: makeDefaultSubTabs(),
          lang: 'zh',
          ensureCurrentTabLoaded: vi.fn(),
        },
      },
      resolveFreshJwt: auth.resolveFreshJwt,
      setActiveTab: intentSetActiveTab,
      setSubTabs: intentSetSubTabs,
      setActiveDynamicTabId: intentSetActiveDynamicTabId,
      setCalendarOpen: intentSetCalendarOpen,
      setSearchState: intentSetSearchState,
      setExternalDrawerIntent: intentSetExternalDrawerIntent,
      setNotifications: auth.setNotifications,
      handleSelectTab: intentHandleSelectTab,
      handleSelectDynamicTab: intentHandleSelectDynamicTab,
      openSubscriptionsChannel: intentOpenSubs,
    });

    const hydrationSetPrefsLoaded = vi.fn();
    const hydrationSetUiPrefsLoaded = vi.fn();
    useAppHydration({
      gameTabsCount: 3,
      petActive: pet.petActive,
      prefsLoaded: true,
      navDataValue: null,
      navSiteFavIds: [],
      activeTabRef: { current: 'deals' },
      enabledTabsRef: { current: [...DEFAULT_ENABLED_TABS] },
      authSessionRef: auth.authSessionRef,
      petActiveRef: pet.petActiveRef,
      petTouchedRef: pet.petTouchedRef,
      petWelcomeReplayedRef: pet.petWelcomeReplayedRef,
      petReplayInFlightRef: pet.petReplayInFlightRef,
      prefsLoadedRef: { current: false },
      uiPrefsLoadedRef: { current: false },
      uiTouchedRef,
      refreshCtxRef: {
        current: {
          activeTab: 'deals',
          enabledTabs: [...DEFAULT_ENABLED_TABS],
          subTabs: makeDefaultSubTabs(),
          lang: 'zh',
          ensureCurrentTabLoaded: vi.fn(),
        },
      },
      setPetActive: pet.setPetActive,
      setGameWalletPoints: pet.setGameWalletPoints,
      setUserPrefs: auth.setUserPrefs,
      setOptionalPermissions: auth.setOptionalPermissions,
      setNotifications: auth.setNotifications,
      setChannelsManifest: auth.setChannelsManifest,
      setEnabledDynamicIds: auth.setEnabledDynamicIds,
      setDismissedAnnIds: auth.setDismissedAnnIds,
      setLastSnapshotSyncAt: auth.setLastSnapshotSyncAt,
      setEnabledTabs: vi.fn(),
      setActiveTab: vi.fn(),
      setSubTabs: vi.fn(),
      setSearchEngine: vi.fn(),
      setSearchCollapsed: vi.fn(),
      setTabsCollapsed: vi.fn(),
      setFiltersCollapsed: vi.fn(),
      setLangPref: vi.fn(),
      setDealSort: vi.fn(),
      setBlogSort: vi.fn(),
      setTrendingSort: vi.fn(),
      setUiPrefsLoaded: hydrationSetUiPrefsLoaded,
      setPrefsLoaded: hydrationSetPrefsLoaded,
      setUpdateInfo: auth.setUpdateInfo,
      setDismissedUpdateVersion: auth.setDismissedUpdateVersion,
      setRadarToken: auth.setRadarToken,
      setOperatorName: auth.setOperatorName,
      setAuthSession: auth.setAuthSession,
      setFavorites: vi.fn(),
      setFavFolders: vi.fn(),
      setNavSiteFavIds: vi.fn(),
      setClaimLogs: vi.fn(),
      setClaimBadges: vi.fn(),
      applyPendingPanelIntent: intentAndPet.applyPendingPanelIntent,
      refreshOptionalPermissions: auth.refreshOptionalPermissions,
      replayPendingPetQueue: pet.replayPendingPetQueue,
      runCloudFavoriteSync: vi.fn(async () => {}),
      runCloudClaimsSync: vi.fn(async () => {}),
    });

    flushEffects();
    await new Promise((r) => setTimeout(r, 20));
    expect(hydrationSetPrefsLoaded).toHaveBeenCalledWith(true);
    expect(hydrationSetUiPrefsLoaded).toHaveBeenCalledWith(true);

    // Trigger pending panel intents & pet actions
    intentAndPet.applyPendingPanelIntent({ targetTab: 'reminders', targetSection: 'notifications', ts: Date.now() });
    intentAndPet.applyPendingPanelIntent({ targetTab: 'ai-news', targetSection: 'market', ts: Date.now() });
    intentAndPet.applyPendingPanelIntent({ targetTab: 'ai-daily', targetSection: 'account', ts: Date.now() });
    intentAndPet.applyPendingPanelIntent({ targetTab: 'subscriptions', ts: Date.now() });
    expect(intentSetCalendarOpen).toHaveBeenCalledWith(true);
    expect(drawerIntents.map((d) => d?.drawer)).toEqual(['notifications', 'catalog', 'account']);
    expect(intentSetActiveTab).toHaveBeenCalledWith('subscriptions');

    await intentAndPet.handleSelectNotification({
      id: 'n1',
      kind: 'deal',
      channelId: 'deals',
      title: 'Deal',
      body: 'Body',
      targetUrl: 'https://lalyvip.com',
      createdAt: '2026-12-04T00:00:00Z',
      read: false,
    });
    intentAndPet.handlePetRefreshCurrent();
    intentAndPet.handlePetOpenNotifications();
    intentAndPet.handlePetChannelAction('ai-news');
    intentAndPet.handlePetNoticeClick({ targetTab: 'reminders', notifIds: ['n1'] });
    expect(intentHandleSelectTab).toHaveBeenCalledWith('ai-news');

    // Trigger storage change listeners
    expect(storageListeners.length).toBeGreaterThan(0);
    for (const listener of storageListeners) {
      listener(
        { [USER_PREFS_STORAGE_KEY]: { newValue: { ...DEFAULT_USER_PREFERENCES, lang: 'en' }, oldValue: null } },
        'local'
      );
    }
    expect(auth.userPrefs.notifications).toBeDefined();
  });
});
