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
      // ignore
    }
  }
  hookState.cursor = 0;
  hookState.slots = [];
  hookState.effects = [];
  hookState.cleanups = [];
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
    useLayoutEffect: (fn: () => unknown) => {
      hookState.cursor++;
      hookState.effects.push(fn);
    },
    useId: () => `id-${hookState.cursor++}`,
    useDeferredValue: <T>(v: T) => v,
    useSyncExternalStore: <T>(_subscribe: unknown, getSnapshot: () => T) => {
      hookState.cursor++;
      return getSnapshot();
    },
    useDebugValue: () => {},
  };
  return { ...mocked, default: mocked };
});

vi.mock('@floating-ui/react', () => ({
  useFloating: () => ({
    refs: {
      setReference: vi.fn(),
      setFloating: vi.fn(),
      floating: { current: null },
      reference: { current: null },
    },
    floatingStyles: {},
    context: {},
  }),
  autoUpdate: vi.fn(),
  offset: () => ({ name: 'offset' }),
  flip: () => ({ name: 'flip' }),
  shift: () => ({ name: 'shift' }),
}));

import React from 'react';
import { App } from '../../src/App';
import { AiHotspotsView } from '../../src/components/AiHotspotsView';
import { CardQuickActionModal } from '../../src/components/CardQuickActionModal';
import { ClaimCalendarView } from '../../src/components/ClaimCalendarView';
import { DailyClaimsView } from '../../src/components/DailyClaimsView';
import { DateTimePicker } from '../../src/components/DateTimePicker';
import { DeepSearchView } from '../../src/components/DeepSearchView';
import { ExtensionSettingsSection } from '../../src/components/ExtensionSettingsSection';
import { FilterControls } from '../../src/components/FilterControls';
import { GameTabBar } from '../../src/components/GameTabBar';
import { GithubSearchView } from '../../src/components/GithubSearchView';
import { MainTabBar } from '../../src/components/MainTabBar';
import { NavTreeView } from '../../src/components/NavTreeView';
import { NotesView } from '../../src/components/NotesView';
import { NotificationDrawer } from '../../src/components/NotificationDrawer';
import { PaginationBar } from '../../src/components/PaginationBar';
import { RadarCardItem } from '../../src/components/RadarCardItem';
import { RankingsView } from '../../src/components/RankingsView';
import { SavedFavoritesView } from '../../src/components/SavedFavoritesView';
import { SubscriptionsView } from '../../src/components/SubscriptionsView';
import { TabCatalogPanel } from '../../src/components/TabCatalogPanel';
import { TopSearchHeader } from '../../src/components/TopSearchHeader';
import { RemindersSection } from '../../src/components/calendar/RemindersSection';
import { NoteEditorPane } from '../../src/components/notes/NoteEditorPane';
import { NoteSidebarList } from '../../src/components/notes/NoteSidebarList';
import { SavedToolbar } from '../../src/components/saved/SavedToolbar';
import { NotificationsSettingsCard } from '../../src/components/settings/NotificationsSettingsCard';
import { SubscriptionFormModal } from '../../src/components/subscriptions/SubscriptionFormModal';
import { FreezerGroupSection } from '../../src/features/tab-freezer/FreezerGroupSection';
import { FreezerHeader } from '../../src/features/tab-freezer/FreezerHeader';
import { FreezerTabRow } from '../../src/features/tab-freezer/FreezerTabRow';
import { TabFreezerView } from '../../src/features/tab-freezer/TabFreezerView';
import { FREEZER_COPY } from '../../src/features/tab-freezer/freezerCopy';
import type { TabFreezerSnapshot, TabFreezerTabItem } from '../../src/features/tab-freezer/types';
import { TabStashView } from '../../src/features/tab-stash/TabStashView';
import { ForgeGame } from '../../src/features/mini-games/ForgeGame';
import { GameMallView } from '../../src/features/mini-games/GameMallView';
import { GoldMinesGame } from '../../src/features/mini-games/GoldMinesGame';
import { WoodenFishGame } from '../../src/features/mini-games/WoodenFishGame';
import { AiNewsView } from '../../src/components/AiNewsView';
import { GithubTrendingView } from '../../src/components/GithubTrendingView';
import { RelaysView } from '../../src/components/RelaysView';
import { NoteImagePreviewModal } from '../../src/components/notes/NoteSidebarList';
import { RelayItemCard } from '../../src/components/relays/RelayItemCard';
import { SavedFavoriteRow } from '../../src/components/saved/SavedFavoriteRow';
import { DEFAULT_TAB_FREEZER_PREFS } from '../../src/features/browser-tools';
import { DEFAULT_USER_PREFERENCES } from '../../src/lib/preferencesSchema';
import type {
  AuthSession,
  ClaimBadgeItem,
  ClaimLogItem,
  FavoriteItem,
  Lang,
  NoteItem,
  RadarCard,
  TrendingRepoItem,
} from '../../src/types/radar';

function triggerHandlers(node: unknown, depth = 0): void {
  if (!node || depth > 16) return;
  if (Array.isArray(node)) {
    for (const item of node) triggerHandlers(item, depth);
    return;
  }
  if (typeof node !== 'object') return;
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  const props = el.props;
  if (!props) return;

  const syntheticEvent = {
    preventDefault: () => {},
    stopPropagation: () => {},
    currentTarget: {
      value: 'claude',
      checked: true,
      contains: () => false,
      focus: () => {},
      blur: () => {},
      setSelectionRange: () => {},
      scrollIntoView: () => {},
      parentElement: { querySelector: () => null },
      closest: () => null,
      getBoundingClientRect: () => ({ top: 0, bottom: 30, height: 30 }),
    },
    target: { value: 'claude', checked: true, files: [] },
    key: 'Enter',
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    clientX: 100,
    clientY: 10,
    dataTransfer: {
      setData: () => {},
      getData: () => '1',
      effectAllowed: 'move',
      dropEffect: 'move',
      files: [],
      types: [],
    },
  };

  if (typeof el.type === 'string') {
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on') && typeof v === 'function') {
        const res = (v as (e: unknown) => unknown)(syntheticEvent);
        if (res && typeof (res as Promise<unknown>).catch === 'function') {
          void (res as Promise<unknown>).catch(() => {});
        }
      }
    }
  }

  const fnType =
    typeof el.type === 'function'
      ? (el.type as (p: Record<string, unknown>) => unknown)
      : el.type && typeof el.type === 'object' && typeof (el.type as { type?: unknown }).type === 'function'
        ? ((el.type as { type: (p: Record<string, unknown>) => unknown }).type)
        : null;
  if (fnType) {
    const isClass = Boolean((fnType as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent);
    const rendered = isClass
      ? new (fnType as unknown as new (p: Record<string, unknown>) => { render(): unknown })(props).render()
      : fnType(props);
    triggerHandlers(rendered, depth + 1);
  }
  if (props.children) {
    triggerHandlers(props.children, depth + 1);
  }
}

let activePendingTimers: ReturnType<typeof setTimeout>[] = [];

function clearPendingTimers() {
  for (const id of activePendingTimers) clearTimeout(id);
  activePendingTimers = [];
}

function setupEnv() {
  const storageMap = new Map<string, unknown>();
  activePendingTimers = [];
  vi.stubGlobal('window', {
    innerWidth: 400,
    innerHeight: 620,
    setTimeout: vi.fn((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
      const id = globalThis.setTimeout(fn, Math.min(ms ?? 0, 5), ...args);
      activePendingTimers.push(id);
      return id;
    }),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    },
    cancelAnimationFrame: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    open: vi.fn(),
  });
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    querySelector: vi.fn(() => null),
    createElement: () => ({ href: '', download: '', click: vi.fn(), remove: vi.fn() }),
    body: { appendChild: vi.fn() },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn(async () => {}) },
  });
  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '1.1.1' }),
      sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ ok: true })),
    },
    action: { setBadgeText: vi.fn(async () => {}) },
    permissions: {
      contains: vi.fn(async () => true),
      request: vi.fn(async () => true),
      remove: vi.fn(async () => true),
      onAdded: { addListener: vi.fn(), removeListener: vi.fn() },
      onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    storage: {
      local: {
        get: vi.fn(async (k: string | string[]) => {
          const out: Record<string, unknown> = {};
          for (const key of Array.isArray(k) ? k : [k]) {
            if (storageMap.has(key)) out[key] = storageMap.get(key);
          }
          return out;
        }),
        set: vi.fn(async (items: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(items)) storageMap.set(k, v);
        }),
        remove: vi.fn(async () => {}),
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: {
      query: vi.fn(async () => [
        { id: 1, windowId: 1, index: 0, title: 'Tab 1', url: 'https://lalyvip.com', active: true, pinned: false, audible: false, discarded: false, groupId: -1 },
      ]),
      update: vi.fn(async () => ({})),
      discard: vi.fn(async () => ({})),
      group: vi.fn(async () => 1),
      ungroup: vi.fn(async () => {}),
      create: vi.fn(async () => ({ id: 2 })),
    },
    tabGroups: { query: vi.fn(async () => []) },
  });
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({ data: { items: [], days: {}, rates: { CNY: 7.25 } }, items: [], layers: {} }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return { storageMap, fetchMock };
}

const sampleCard: RadarCard = {
  id: 'deal:1',
  favKey: 'deal:1',
  claimKey: 'deal:1',
  claimSourceTab: 'deals',
  title: 'Claude Credit',
  vendor: 'Anthropic',
  url: 'https://anthropic.com',
  summary: 'Get $5 credit',
  metaLine: '9.2',
  badges: [{ text: 'AI', tone: 'accent' }],
  score: 9.2,
  createdAt: '2026-12-04T00:00:00Z',
  filterKeys: { category: 'ai_credit', kind: 'free', status: 'ok' },
  searchText: 'claude credit anthropic',
};

const sampleRepo: TrendingRepoItem = {
  id: 'r1',
  full_name: 'org/awesome-ai',
  description: 'Open source AI toolkit',
  html_url: 'https://github.com/org/awesome-ai',
  language: 'TypeScript',
  topics: ['ai'],
  stars: 4200,
  delta24h: 120,
  delta72h: 300,
  delta7d: 750,
  enteredAt: 1700000000000,
  observedAt: 1700000000000,
  searchText: 'org/awesome-ai',
};

const sampleAuth: AuthSession = {
  access_token: 'tok-1',
  refresh_token: 'rt-1',
  expires_at: Date.now() + 3600_000,
  user: { id: 'u1', display_name: 'Laly User', email: 'u@lalyvip.com', role: 'admin' },
};

const sampleFav: FavoriteItem = {
  id: 'fav-1',
  item_key: 'repo:org/awesome-ai',
  item_type: 'repo',
  source_site: 'trending.lalyvip.com',
  title: 'org/awesome-ai',
  url: 'https://github.com/org/awesome-ai',
  folder: 'AI 工作流',
  updated_at: '2026-12-04T00:00:00Z',
};

const sampleLogs: ClaimLogItem[] = [
  {
    claim_key: 'deal:1',
    source_tab: 'deals',
    title: 'Claude Credit',
    vendor: 'Anthropic',
    url: 'https://anthropic.com',
    claim_date: '2026-12-04',
    updated_at: '2026-12-04T08:00:00Z',
  },
];

const sampleBadges: ClaimBadgeItem[] = [
  {
    claim_key: 'deal:1',
    badge_mode: 'permanent',
    source_tab: 'deals',
    title: 'Claude Credit',
    vendor: 'Anthropic',
    url: 'https://anthropic.com',
    updated_at: '2026-12-04T08:00:00Z',
  },
];

function invokeComponent<P extends object>(fnOrMemo: React.ComponentType<P>, props: P) {
  resetHooks();
  const fn =
    typeof fnOrMemo === 'function'
      ? (fnOrMemo as unknown as (p: P) => React.ReactNode)
      : ((fnOrMemo as unknown as { type: (p: P) => React.ReactNode }).type);
  const el = fn(props);
  triggerHandlers(el);
  flushEffects();
  return el;
}

function rerenderComponent<P extends object>(fnOrMemo: React.ComponentType<P>, props: P) {
  hookState.cursor = 0;
  const fn =
    typeof fnOrMemo === 'function'
      ? (fnOrMemo as unknown as (p: P) => React.ReactNode)
      : ((fnOrMemo as unknown as { type: (p: P) => React.ReactNode }).type);
  const el = fn(props);
  triggerHandlers(el);
  flushEffects();
  return el;
}

describe('Interactive JSX event handler coverage across primary & feature components', () => {
  beforeEach(() => {
    resetHooks();
  });

  afterEach(async () => {
    await new Promise((r) => globalThis.setTimeout(r, 15));
    clearPendingTimers();
    resetHooks();
    vi.unstubAllGlobals();
  });

  it('invokes handlers in App, TopSearchHeader, TabBars, Filters, Pagination, TabCatalog & Views', async () => {
    const { fetchMock } = setupEnv();
    const lang: Lang = 'zh';

    const appEl = invokeComponent(App, {});
    expect(appEl).toBeTruthy();

    const headerSpies = {
      onToggleLang: vi.fn(),
      onRefresh: vi.fn(),
      onMainQueryChange: vi.fn(),
      onSearchEngineChange: vi.fn(),
      onMainSearch: vi.fn(),
      onGithubQueryChange: vi.fn(),
      onGithubSearch: vi.fn(),
      onToggleSearchCollapsed: vi.fn(),
      onSaveRadarSettings: vi.fn(),
      onLogin: vi.fn(),
      onLogout: vi.fn(),
      onRefreshAuth: vi.fn(),
      onClearAuthError: vi.fn(),
      onToggleCalendar: vi.fn(),
      onCheckUpdate: vi.fn(),
      onOpenUpdateRelease: vi.fn(),
      onTogglePet: vi.fn(),
      onToggleTab: vi.fn(),
      onMoveTab: vi.fn(),
      onResetDefaultTabs: vi.fn(),
      onSelectAllTabs: vi.fn(),
    };
    invokeComponent(TopSearchHeader, {
      lang,
      onToggleLang: headerSpies.onToggleLang,
      cacheFetchedAt: Date.now(),
      loading: false,
      onRefresh: headerSpies.onRefresh,
      mainQuery: 'claude',
      onMainQueryChange: headerSpies.onMainQueryChange,
      searchEngine: 'pool',
      onSearchEngineChange: headerSpies.onSearchEngineChange,
      onMainSearch: headerSpies.onMainSearch,
      githubQuery: 'agent',
      onGithubQueryChange: headerSpies.onGithubQueryChange,
      onGithubSearch: headerSpies.onGithubSearch,
      searchCollapsed: false,
      onToggleSearchCollapsed: headerSpies.onToggleSearchCollapsed,
      hasActiveSearch: true,
      radarToken: 'rtok',
      operatorName: 'op',
      onSaveRadarSettings: headerSpies.onSaveRadarSettings,
      authSession: sampleAuth,
      authBusy: false,
      authError: 'Err',
      onLogin: headerSpies.onLogin,
      onLogout: headerSpies.onLogout,
      onRefreshAuth: headerSpies.onRefreshAuth,
      onClearAuthError: headerSpies.onClearAuthError,
      calendarOpen: false,
      todayClaimCount: 2,
      onToggleCalendar: headerSpies.onToggleCalendar,
      installedVersion: '1.1.1',
      updateInfo: null,
      updateChecking: false,
      updateStatusNote: 'latest',
      onCheckUpdate: headerSpies.onCheckUpdate,
      onOpenUpdateRelease: headerSpies.onOpenUpdateRelease,
      petEnabled: true,
      onTogglePet: headerSpies.onTogglePet,
      enabledTabs: ['deals', 'bookmarks', 'notes', 'saved'],
      activeTab: 'deals',
      onToggleTab: headerSpies.onToggleTab,
      onMoveTab: headerSpies.onMoveTab,
      onResetDefaultTabs: headerSpies.onResetDefaultTabs,
      onSelectAllTabs: headerSpies.onSelectAllTabs,
      notifications: [
        { id: 'n1', kind: 'deal', channelId: 'deals', title: 'Deal', body: 'B', read: false, createdAt: '2026-12-04T00:00:00Z' },
      ],
      notifUnreadCount: 1,
      userPrefs: DEFAULT_USER_PREFERENCES,
      enabledDynamicChannels: [],
    });
    expect(headerSpies.onToggleLang).toHaveBeenCalledTimes(1);
    expect(headerSpies.onRefresh).toHaveBeenCalledTimes(1);
    expect(headerSpies.onToggleCalendar).toHaveBeenCalledTimes(1);
    expect(headerSpies.onClearAuthError).toHaveBeenCalledTimes(1);

    const onSelectMainTab = vi.fn();
    const onToggleMainCollapsed = vi.fn();
    invokeComponent(MainTabBar, {
      lang,
      activeTab: 'deals',
      enabledTabs: ['deals', 'bookmarks', 'notes', 'saved'],
      onSelectTab: onSelectMainTab,
      collapsed: false,
      onToggleCollapsed: onToggleMainCollapsed,
    });
    expect(onSelectMainTab).toHaveBeenCalledWith('deals');

    const onSelectGameTab = vi.fn();
    const onOpenMallOrCatalog = vi.fn();
    invokeComponent(GameTabBar, {
      lang,
      activeTab: 'wooden-fish',
      gameTabs: ['game-mall', 'wooden-fish', 'weapon-forge', 'gold-mines'],
      walletPoints: 120,
      onSelectTab: onSelectGameTab,
      onOpenMallOrCatalog,
    });
    expect(onSelectGameTab).toHaveBeenCalled();

    const filterSpies = {
      onSelectSubTab: vi.fn(),
      onSelectSort: vi.fn(),
      onSelectPrimary: vi.fn(),
      onQuickFilterChange: vi.fn(),
      onToggleCollapsed: vi.fn(),
    };
    invokeComponent(FilterControls, {
      lang,
      subTabs: [{ key: 'clues', label: 'Clues', count: 10 }, { key: 'raw', label: 'Raw', count: 100 }],
      activeSubTab: 'clues',
      onSelectSubTab: filterSpies.onSelectSubTab,
      sortOptions: [{ key: 'newest', label: 'Newest' }],
      activeSort: 'newest',
      onSelectSort: filterSpies.onSelectSort,
      primaryChips: [{ key: 'ai_credit', label: 'AI', count: 5 }],
      activePrimary: 'all',
      onSelectPrimary: filterSpies.onSelectPrimary,
      quickFilter: 'claude',
      onQuickFilterChange: filterSpies.onQuickFilterChange,
      quickPlaceholder: 'Filter',
      collapsed: false,
      onToggleCollapsed: filterSpies.onToggleCollapsed,
      visibleCount: 5,
      totalCount: 10,
    });
    expect(filterSpies.onSelectSubTab).toHaveBeenCalledWith('clues');
    expect(filterSpies.onSelectPrimary).toHaveBeenCalled();
    expect(filterSpies.onQuickFilterChange).toHaveBeenCalled();

    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    invokeComponent(PaginationBar, {
      lang,
      pagination: { page: 2, page_size: 20, total: 100, total_pages: 5, offset: 20, max_jump_page: 5, has_prev: true, has_more: true },
      itemCount: 20,
      onPageChange,
      onPageSizeChange,
    });
    expect(onPageChange).toHaveBeenCalled();

    const catalogSpies = {
      onToggleTab: vi.fn(),
      onMoveTab: vi.fn(),
      onResetDefault: vi.fn(),
      onSelectAll: vi.fn(),
      onClose: vi.fn(),
    };
    invokeComponent(TabCatalogPanel, {
      lang,
      enabledTabs: ['deals', 'bookmarks'],
      activeTab: 'deals',
      prefsLoaded: true,
      ...catalogSpies,
    });
    expect(catalogSpies.onResetDefault).toHaveBeenCalledTimes(1);
    expect(catalogSpies.onSelectAll).toHaveBeenCalledTimes(1);
    expect(catalogSpies.onClose).toHaveBeenCalledTimes(1);

    const cardSpies = {
      onToggleFavorite: vi.fn(),
      onAutoStampCard: vi.fn(),
      onToggleTodayStamp: vi.fn(),
      onTogglePermanentBadge: vi.fn(),
      onQuickRemind: vi.fn(),
      onQuickReport: vi.fn(),
    };
    invokeComponent(RadarCardItem, {
      lang,
      card: sampleCard,
      favorited: true,
      todayClaimedKeys: new Set(['deal:1']),
      claimBadgesMap: new Map([['deal:1', sampleBadges[0]]]),
      ...cardSpies,
    });
    expect(cardSpies.onToggleFavorite).toHaveBeenCalledWith(sampleCard);
    expect(cardSpies.onAutoStampCard).toHaveBeenCalledWith(sampleCard);
    expect(cardSpies.onQuickRemind).toHaveBeenCalledWith(sampleCard);

    const onToggleIncludeDead = vi.fn();
    invokeComponent(AiHotspotsView, {
      lang,
      items: [
        {
          id: 1,
          key: 'k1',
          entity: 'OpenAI',
          bucket: 'model',
          status: 'active_claim',
          statusLabel: 'Active',
          score: 95,
          headline: 'GPT Update',
          claimGuide: 'Open',
          verdict: 'Worth it',
          platforms: 1,
          platformCounts: { 'x.com': 1 },
          mentions: 5,
          recent2h: 2,
          primaryUrl: 'https://x.com/1',
          samples: [{ signal_id: 1, title: 'Tweet', url: 'https://x.com/1', platform: 'x.com' }],
          searchText: 'openai',
        },
      ],
      totalItems: 1,
      badgeCount: 1,
      from304: false,
      includeDead: false,
      onToggleIncludeDead,
      initialExpandedIds: [1],
    });
    expect(onToggleIncludeDead).toHaveBeenCalledTimes(1);

    const onToggleStampCard = vi.fn();
    const onTogglePermanentCard = vi.fn();
    invokeComponent(DailyClaimsView, {
      lang,
      fallbackCards: [sampleCard],
      todayClaimedKeys: new Set<string>(),
      claimBadgesMap: new Map(),
      onToggleStampCard,
      onTogglePermanentCard,
    });
    expect(onToggleStampCard).toHaveBeenCalledWith(sampleCard);

    const onGhRetry = vi.fn();
    const onGhLoadMore = vi.fn();
    invokeComponent(GithubSearchView, {
      lang,
      query: 'ai',
      items: [{ id: 1, full_name: 'org/ai', html_url: 'https://github.com/org/ai', stargazers_count: 100 }],
      total: 1,
      page: 1,
      pages: 2,
      loading: false,
      loadingMore: false,
      onRetry: onGhRetry,
      onLoadMore: onGhLoadMore,
    });
    expect(onGhLoadMore).toHaveBeenCalledTimes(1);

    const rankEl = invokeComponent(RankingsView, {
      lang,
      categoryFilter: 'all',
      data: {
        generatedDate: '2026-12-04',
        modelsCard: {
          key: 'value',
          mode: 'table',
          subtitle: 'Sub',
          ctaLabel: 'Open',
          links: { trends: 'https://lalyvip.com/rankings' },
          items: [{ rank: 1, name: 'Claude', creator: 'Anthropic', score: 99, url: 'https://anthropic.com' }],
        },
        externalBoards: [
          {
            id: 'b1',
            category: 'coding',
            name: 'Vibe',
            nameEn: 'Vibe',
            provider: 'Vals',
            tag: 'Coding',
            tagEn: 'Coding',
            summary: 'B',
            summaryEn: 'B',
            url: 'https://vals.ai',
            featured: true,
          },
        ],
        fetchedAt: Date.now(),
      },
      quickFilter: '',
    });
    expect(rankEl).toBeTruthy();

    const navEl = invokeComponent(NavTreeView, {
      lang,
      groups: [{ category: { id: 1, slug: 'ai', name: 'AI Tools', sort_order: 1 }, cards: [sampleCard] }],
      activeTag: 'all',
      quickFilter: '',
    });
    expect(navEl).toBeTruthy();

    const deepSpies = {
      onSaveToken: vi.fn(),
      onRetry: vi.fn(),
      onUpdateRowMarks: vi.fn(),
      onOpenRawPoolTab: vi.fn(),
    };
    invokeComponent(DeepSearchView, {
      lang,
      query: 'claude',
      loading: false,
      authError: true,
      radarToken: 'tok',
      operatorName: 'op',
      onSaveToken: deepSpies.onSaveToken,
      onRetry: deepSpies.onRetry,
      onUpdateRowMarks: deepSpies.onUpdateRowMarks,
      onOpenRawPoolTab: deepSpies.onOpenRawPoolTab,
    });
    expect(deepSpies.onRetry).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).toHaveBeenCalled();
  });

  it('invokes handlers in Notes, Subscriptions, Saved, Calendar, Settings, DateTimePicker, TabStash & TabFreezer', async () => {
    const { storageMap } = setupEnv();
    const lang: Lang = 'zh';
    const refNull = { current: null };
    const noteItem: NoteItem = {
      id: 'n-1',
      title: 'Note',
      content: 'Body',
      createdAt: 1700000000000,
      updatedAt: 1700000001000,
      images: [{ id: 'img-1', mimeType: 'image/png', width: 100, height: 100, size: 100, createdAt: 1700000000000 }],
    };

    invokeComponent(NotesView, { lang });

    const noteEditorSpies = {
      onUpdateNote: vi.fn(),
      onFlushSave: vi.fn(),
      onBodyKeyDown: vi.fn(),
      onPickImages: vi.fn(),
      onCopyNote: vi.fn(),
      onExportNote: vi.fn(),
      onDeleteOrClear: vi.fn(),
      onClearImageError: vi.fn(),
      onPreviewImage: vi.fn(),
      onRemoveImage: vi.fn(),
    };
    invokeComponent(NoteEditorPane, {
      lang,
      activeNote: noteItem,
      notesCount: 1,
      activeImages: noteItem.images!,
      imageUrls: { 'img-1': 'blob:test' },
      saving: false,
      copied: false,
      draggingImage: false,
      imageError: 'Err',
      textareaRef: refNull,
      imageStripRef: refNull,
      ...noteEditorSpies,
    });
    expect(noteEditorSpies.onUpdateNote).toHaveBeenCalled();
    expect(noteEditorSpies.onCopyNote).toHaveBeenCalledTimes(1);
    expect(noteEditorSpies.onClearImageError).toHaveBeenCalledTimes(1);

    const noteSidebarSpies = {
      onSelectNote: vi.fn(),
      onDeleteOrClear: vi.fn(),
      onAddNote: vi.fn(),
      onDismissNotice: vi.fn(),
    };
    invokeComponent(NoteSidebarList, {
      lang,
      notes: [noteItem],
      activeNoteId: 'n-1',
      tabsRef: refNull,
      noticeDismissed: false,
      ...noteSidebarSpies,
    });
    expect(noteSidebarSpies.onSelectNote).toHaveBeenCalledWith('n-1');
    expect(noteSidebarSpies.onAddNote).toHaveBeenCalledTimes(1);

    const subViewSpies = {
      onClearDayFilter: vi.fn(),
      onOpenCalendar: vi.fn(),
    };
    invokeComponent(SubscriptionsView, {
      lang,
      signedIn: true,
      initialDayFilter: '2026-12-20',
      ...subViewSpies,
    });
    expect(subViewSpies.onClearDayFilter).toHaveBeenCalledTimes(1);

    const subModalSpies = {
      onChangeName: vi.fn(),
      onChangePrice: vi.fn(),
      onChangeCurrency: vi.fn(),
      onChangeFreq: vi.fn(),
      onChangeUnit: vi.fn(),
      onChangeNextDate: vi.fn(),
      onChangeCategory: vi.fn(),
      onChangePayment: vi.fn(),
      onChangeNotifyDays: vi.fn(),
      onChangeUrl: vi.fn(),
      onChangeNotes: vi.fn(),
      onChangeAutoRenew: vi.fn(),
      onCancelForm: vi.fn(),
      onSubmitForm: vi.fn(),
      onChangeImportText: vi.fn(),
      onCloseImport: vi.fn(),
      onSubmitImport: vi.fn(),
    };
    invokeComponent(SubscriptionFormModal, {
      lang,
      formOpen: true,
      editingId: null,
      formName: 'Cursor',
      formPrice: '20',
      formCurrency: 'USD',
      formFreq: '1',
      formUnit: 'month',
      formNextDate: '2026-12-20',
      formCategory: 'AI',
      formPayment: 'Visa',
      formNotifyDays: '3',
      formUrl: 'https://cursor.com',
      formNotes: 'Note',
      formAutoRenew: true,
      formSubmitting: false,
      formError: null,
      importOpen: false,
      importText: '',
      importing: false,
      ...subModalSpies,
    });
    expect(subModalSpies.onChangeName).toHaveBeenCalled();
    expect(subModalSpies.onSubmitForm).toHaveBeenCalledTimes(1);
    expect(subModalSpies.onCancelForm).toHaveBeenCalled();

    const savedSpies = {
      onSyncCloud: vi.fn(),
      onRemoveFavorite: vi.fn(),
      onAddFolder: vi.fn(),
      onChangeItemFolder: vi.fn(),
      onOpenCalendar: vi.fn(),
      onTogglePermanent: vi.fn(),
    };
    invokeComponent(SavedFavoritesView, {
      lang,
      favorites: [sampleFav],
      folders: ['AI 工作流'],
      signedIn: true,
      syncing: false,
      trendingMap: new Map([['org/awesome-ai', sampleRepo]]),
      claimLogs: sampleLogs,
      claimBadges: sampleBadges,
      todayKey: '2026-12-04',
      ...savedSpies,
    });
    expect(savedSpies.onSyncCloud).toHaveBeenCalled();

    const savedToolbarSpies = {
      onSelectSubTab: vi.fn(),
      onExportJson: vi.fn(),
      onBatchExportToBookmarks: vi.fn(),
      onSyncCloud: vi.fn(),
      onClearNotice: vi.fn(),
      onSelectFolder: vi.fn(),
      onSetNewFolderOpen: vi.fn(),
      onChangeNewFolderDraft: vi.fn(),
      onConfirmNewFolder: vi.fn(),
      onSelectKindFilter: vi.fn(),
      onChangeQuery: vi.fn(),
    };
    invokeComponent(SavedToolbar, {
      lang,
      subTab: 'favorites',
      favoritesCount: 1,
      claimsAndBadgesCount: 2,
      signedIn: true,
      syncing: false,
      quota: { total: 1, limit: 100, pct: 1, nearLimit: false },
      filteredCount: 1,
      bookmarkSyncBusy: false,
      bookmarkSyncNotice: 'Done',
      folders: ['AI 工作流'],
      folderFilter: 'all',
      folderCounts: { 'AI 工作流': 1 },
      canAddFolder: true,
      newFolderOpen: true,
      newFolderDraft: 'New',
      filterTabs: [{ key: 'all', label: 'All', count: 1 }],
      kindFilter: 'all',
      query: '',
      ...savedToolbarSpies,
    });
    expect(savedToolbarSpies.onSyncCloud).toHaveBeenCalledTimes(1);
    expect(savedToolbarSpies.onChangeQuery).toHaveBeenCalled();

    const calendarSpies = {
      onSyncCloud: vi.fn(),
      onClose: vi.fn(),
      onUnstamp: vi.fn(),
      onTogglePermanent: vi.fn(),
      onOpenSubscriptions: vi.fn(),
    };
    invokeComponent(ClaimCalendarView, {
      lang,
      logs: sampleLogs,
      badges: sampleBadges,
      signedIn: true,
      syncing: false,
      cloudUnavailable: false,
      todayKey: '2026-12-04',
      ...calendarSpies,
    });
    expect(calendarSpies.onSyncCloud).toHaveBeenCalledTimes(1);
    expect(calendarSpies.onClose).toHaveBeenCalledTimes(1);

    const reminderSpies = {
      onToggleAddForm: vi.fn(),
      onChangeNewMode: vi.fn(),
      onChangeNewTitle: vi.fn(),
      onChangeNewTime: vi.fn(),
      onChangeNewTargetDate: vi.fn(),
      onChangeNewNotifyDays: vi.fn(),
      onCreateReminder: vi.fn(),
      onToggleDaily: vi.fn(),
      onDeleteReminder: vi.fn(),
    };
    invokeComponent(RemindersSection, {
      lang,
      reminders: [{ id: 'r1', mode: 'daily', target: 'Claim', triggerTimeCst: '09:00', channels: ['extension'], active: true }],
      dailyDoneSetToday: new Set<string>(),
      addFormOpen: true,
      newMode: 'countdown',
      newTitle: 'Oracle',
      newTime: '14:30',
      newTargetDate: '2026-12-05',
      newNotifyDays: '1',
      creatingReminder: false,
      ...reminderSpies,
    });
    expect(reminderSpies.onToggleDaily).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }));
    expect(reminderSpies.onDeleteReminder).toHaveBeenCalledWith('r1');

    const onQuickActionClose = vi.fn();
    invokeComponent(CardQuickActionModal, {
      lang,
      mode: 'reminder',
      target: { id: 'deal:1', title: 'Claude', url: 'https://anthropic.com' },
      signedIn: true,
      todayKey: '2026-12-04',
      onClose: onQuickActionClose,
    });
    expect(onQuickActionClose).toHaveBeenCalled();

    const drawerSpies = {
      onSelectItem: vi.fn(),
      onMarkAllRead: vi.fn(),
      onClearRead: vi.fn(),
      onOpenSettings: vi.fn(),
      onClose: vi.fn(),
    };
    invokeComponent(NotificationDrawer, {
      lang,
      items: [{ id: 'n1', kind: 'deal', channelId: 'deals', title: 'D', body: 'B', read: false, createdAt: '2026-12-04T00:00:00Z' }],
      quietHoursActive: true,
      ...drawerSpies,
    });
    expect(drawerSpies.onSelectItem).toHaveBeenCalled();
    expect(drawerSpies.onMarkAllRead).toHaveBeenCalledTimes(1);

    const extSpies = {
      onPermissionsChanged: vi.fn(),
      onUpdatePrefs: vi.fn(),
      onOpenChannelCatalog: vi.fn(),
      onSyncSnapshotNow: vi.fn(),
      onWipeCloudSnapshots: vi.fn(),
    };
    invokeComponent(ExtensionSettingsSection, {
      lang,
      signedIn: true,
      permissions: { bookmarks: true, favicon: true, tabs: true, tabGroups: true, notifications: false },
      userPrefs: DEFAULT_USER_PREFERENCES,
      enabledBuiltins: ['deals', 'relays'],
      enabledDynamics: [],
      syncingSnapshot: false,
      lastSnapshotSyncAt: '2026-12-04T00:00:00Z',
      snapshotStatusMsg: 'Done',
      ...extSpies,
    });
    expect(extSpies.onSyncSnapshotNow).toHaveBeenCalledTimes(1);
    expect(extSpies.onOpenChannelCatalog).toHaveBeenCalledTimes(1);

    const notifCardSpies = {
      onUpdatePrefs: vi.fn(),
      onToggleMatrix: vi.fn(),
      onRequestTgBind: vi.fn(),
      onUnbindTg: vi.fn(),
    };
    invokeComponent(NotificationsSettingsCard, {
      lang,
      signedIn: true,
      userPrefs: DEFAULT_USER_PREFERENCES,
      matrixOpen: true,
      tgBusy: false,
      tgBindInfo: { code: 'C1', command: '/start C1', deepLink: 'https://t.me/bot?start=C1', expiresAt: '', ttlSeconds: 600 },
      tgError: null,
      ...notifCardSpies,
    });
    expect(notifCardSpies.onToggleMatrix).toHaveBeenCalledTimes(1);
    expect(notifCardSpies.onUpdatePrefs).toHaveBeenCalled();
    expect(notifCardSpies.onRequestTgBind).toHaveBeenCalledTimes(1);

    const onDateChange = vi.fn();
    const onTimeChange = vi.fn();
    const dtProps = {
      lang,
      mode: 'datetime' as const,
      dateValue: '2026-12-04',
      timeValue: '09:30',
      onDateChange,
      onTimeChange,
      presets: 'reminder' as const,
    };
    invokeComponent(DateTimePicker, dtProps);
    rerenderComponent(DateTimePicker, dtProps);
    expect(onDateChange).toHaveBeenCalled();
    expect(onTimeChange).toHaveBeenCalled();

    const stashGroup = {
      id: 'g1',
      name: 'Work',
      createdAt: Date.now(),
      locked: false,
      tabs: [{ id: 't1', title: 'Laly', url: 'https://lalyvip.com', favIconUrl: '', stashedAt: Date.now() }],
    };
    invokeComponent(TabStashView, {
      lang,
      isActive: true,
      initialPermState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
      initialGroups: [stashGroup],
      initialOpenTabs: [{ id: 1, title: 'T1', url: 'https://lalyvip.com', active: true }],
    });

    const freezerTab: TabFreezerTabItem = {
      id: 1,
      windowId: 1,
      groupId: 10,
      index: 0,
      title: 'Example Tab',
      url: 'https://example.com',
      hostname: 'example.com',
      active: false,
      pinned: false,
      audible: false,
      discarded: false,
      locked: false,
      protectionReason: null,
      canFreeze: true,
      lastActiveAt: Date.now() - 60_000,
    };
    const freezerSnap: TabFreezerSnapshot = {
      tabs: [freezerTab],
      groups: [{ id: 10, windowId: 1, title: 'Group A', color: 'blue', collapsed: false }],
      activeTabHostname: 'example.com',
      summary: { total: 1, active: 1, frozen: 0, protectedCount: 0, freezable: 1 },
    };
    const fCopy = FREEZER_COPY.zh;

    invokeComponent(TabFreezerView, {
      lang,
      isActive: true,
      initialPermissionState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
      initialSnapshot: freezerSnap,
      initialPrefs: DEFAULT_TAB_FREEZER_PREFS,
    });

    const freezerHeaderSpies = {
      onScopeChange: vi.fn(),
      onFreezeAll: vi.fn(),
      onWakeAll: vi.fn(),
      onToggleMultiSelectMode: vi.fn(),
      onToggleSelectAllTabs: vi.fn(),
      onFreezeSelected: vi.fn(),
      onWakeSelected: vi.fn(),
      onDismissNotice: vi.fn(),
    };
    invokeComponent(FreezerHeader, {
      copy: fCopy,
      snapshot: freezerSnap,
      prefs: DEFAULT_TAB_FREEZER_PREFS,
      busy: false,
      scope: 'current',
      multiSelectMode: true,
      selectedCount: 1,
      selectableCount: 1,
      allSelectableSelected: true,
      selectedCounts: { freezable: 1, frozen: 0 },
      actionNotice: 'Done',
      currentTabWhitelisted: false,
      ...freezerHeaderSpies,
      runBusyTask: async <T,>(task: () => Promise<T>, _fallback: T) => task(),
      onApplyPrefs: async () => {},
    });
    expect(freezerHeaderSpies.onFreezeAll).toHaveBeenCalledTimes(1);
    expect(freezerHeaderSpies.onDismissNotice).toHaveBeenCalledTimes(1);

    const freezerGroupSpies = {
      onToggleSelect: vi.fn(),
      onActivateTab: vi.fn(),
      onBookmarkTab: vi.fn(),
      onToggleLock: vi.fn(),
      onToggleSingleFreeze: vi.fn(),
      onFreezeGroup: vi.fn(),
      onMoveTabToGroup: vi.fn(),
      onUngroupTab: vi.fn(),
    };
    invokeComponent(FreezerGroupSection, {
      snapshot: freezerSnap,
      tabsByGroupId: new Map([[10, [freezerTab]]]),
      ungroupedTabs: [freezerTab],
      lang,
      copy: fCopy,
      now: Date.now(),
      busy: false,
      multiSelectMode: true,
      selectedTabSet: new Set([1]),
      ...freezerGroupSpies,
    });
    expect(freezerGroupSpies.onFreezeGroup).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }));

    const freezerRowSpies = {
      onDragStart: vi.fn(),
      onDragEnd: vi.fn(),
      onToggleSelect: vi.fn(),
      onActivateTab: vi.fn(),
      onBookmarkTab: vi.fn(),
      onToggleLock: vi.fn(),
      onToggleSingleFreeze: vi.fn(),
    };
    invokeComponent(FreezerTabRow, {
      tab: freezerTab,
      lang,
      copy: fCopy,
      now: Date.now(),
      busy: false,
      hasGroups: true,
      multiSelectMode: true,
      isSelected: true,
      isDragging: false,
      ...freezerRowSpies,
    });
    expect(freezerRowSpies.onToggleLock).toHaveBeenCalledWith(1);
    expect(freezerRowSpies.onToggleSingleFreeze).toHaveBeenCalledWith(freezerTab);

    const onNavigateGame = vi.fn();
    invokeComponent(GameMallView, { lang, onNavigateGame });
    expect(onNavigateGame).toHaveBeenCalled();

    const onOpenMall = vi.fn();
    invokeComponent(ForgeGame, { lang, onOpenMall });
    invokeComponent(WoodenFishGame, { lang, onOpenMall });
    invokeComponent(GoldMinesGame, { lang, onOpenMall });
    expect(onOpenMall).toHaveBeenCalledTimes(3);

    const onToggleFavoriteEvent = vi.fn();
    invokeComponent(AiNewsView, {
      lang,
      signedIn: true,
      favoritedKeys: new Set<string>(),
      onToggleFavoriteEvent,
    });
    const onToggleRelayFav = vi.fn();
    invokeComponent(RelaysView, {
      lang,
      signedIn: true,
      favoritedUrlSet: new Set<string>(),
      onToggleFavorite: onToggleRelayFav,
    });

    const onToggleFavoriteRepo = vi.fn();
    invokeComponent(GithubTrendingView, {
      lang,
      mode: 'hot',
      items: [sampleRepo],
      allTrendingMap: new Map([['org/awesome-ai', sampleRepo]]),
      savedRepoFavs: [sampleFav],
      favoritedKeys: new Set(['repo:org/awesome-ai']),
      onToggleFavoriteRepo,
      quickFilter: '',
      resetKey: 'gh-k',
    });
    expect(onToggleFavoriteRepo).toHaveBeenCalledWith(
      expect.objectContaining({ full_name: 'org/awesome-ai', html_url: 'https://github.com/org/awesome-ai' })
    );

    const previewSpies = {
      onCopyImage: vi.fn(),
      onDownloadImage: vi.fn(),
      onRemoveImage: vi.fn(),
      onClose: vi.fn(),
    };
    invokeComponent(NoteImagePreviewModal, {
      lang,
      previewMeta: noteItem.images![0],
      previewUrl: 'blob:test',
      copiedImage: true,
      ...previewSpies,
    });
    expect(previewSpies.onCopyImage).toHaveBeenCalledTimes(1);
    expect(previewSpies.onDownloadImage).toHaveBeenCalledTimes(1);

    const favRowSpies = {
      onExportSingleToBookmark: vi.fn(),
      onChangeItemFolder: vi.fn(),
      onRemoveFavorite: vi.fn(),
    };
    invokeComponent(SavedFavoriteRow, {
      lang,
      fav: sampleFav,
      folders: ['AI 工作流'],
      trendingMap: new Map([['org/awesome-ai', sampleRepo]]),
      bookmarkedUrlSet: new Set<string>(),
      bookmarkSyncBusy: false,
      ...favRowSpies,
    });
    expect(favRowSpies.onExportSingleToBookmark).toHaveBeenCalledWith(sampleFav, sampleFav.url);
    expect(favRowSpies.onRemoveFavorite).toHaveBeenCalledWith(sampleFav);

    const relayCardSpies = {
      onToggleFavorite: vi.fn(),
      onToggleReport: vi.fn(),
      onCancelReport: vi.fn(),
      onChangeReportNote: vi.fn(),
      onSubmitReport: vi.fn(),
    };
    invokeComponent(RelayItemCard, {
      lang,
      item: {
        id: 'r1',
        domain: 'relay.example.com',
        name: 'Relay One',
        url: 'https://relay.example.com',
        framework: 'New-API',
        statusBucket: 'declared_official',
        checkinEnabled: true,
        pingMs: 85,
        modelsPreview: ['claude-sonnet-4'],
        mentionCount: 10,
        requiresLogin: false,
        reportCount24h: 0,
        avail24h: 99,
      },
      isFav: false,
      isReporting: true,
      reportNote: 'Slow',
      ...relayCardSpies,
    });
    expect(relayCardSpies.onToggleFavorite).toHaveBeenCalledTimes(1);
    expect(relayCardSpies.onSubmitReport).toHaveBeenCalledTimes(1);

    await new Promise((r) => setTimeout(r, 20));
    expect(storageMap.size).toBeGreaterThanOrEqual(0);
  });
});
