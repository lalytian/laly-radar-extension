import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilterControls } from '../src/components/FilterControls';
import { MainTabBar } from '../src/components/MainTabBar';
import { TAB_CATALOG_AUTO_CLOSE_MS, TabCatalogPanel } from '../src/components/TabCatalogPanel';
import {
  CATALOG_SEEN_DATE_KEY,
  TopSearchHeader,
  computeToolbarLayout,
  getCatalogLocalDateKey,
  isCatalogSeenToday,
} from '../src/components/TopSearchHeader';
import { loadUiPrefs, saveUiPrefs, storageRemove, storageSet } from '../src/lib/cache';
import { MAIN_TAB_LABELS, t } from '../src/lib/i18n';
import {
  ALL_MAIN_TAB_IDS,
  DEFAULT_ENABLED_TABS,
  TAB_GROUPS,
  TAB_REGISTRY,
  TAB_REGISTRY_MAP,
  computePinnedTabCount,
  getGridColsClass,
  getGridColsForCount,
  getTabDefaultSubTabs,
  hasGridBottomBorder,
  isGameTab,
  isLocalWorkspaceTab,
  isValidMainTabId,
  moveTabOrder,
  moveTabToFirst,
  normalizeEnabledTabs,
  reorderTabOrder,
  resetDefaultTabs,
  resolveActiveTab,
  selectAllTabs,
  splitMenuAndGameTabs,
  shouldPollDeals,
  toggleTabEnabled,
} from '../src/lib/tabRegistry';

describe('tabRegistry — 25-channel metadata & groups', () => {
  it('registers all 25 unique channels across the 6 logical groups with bilingual names and 1-line descriptions', () => {
    expect(ALL_MAIN_TAB_IDS).toHaveLength(25);
    expect(TAB_REGISTRY).toHaveLength(25);
    expect(new Set(ALL_MAIN_TAB_IDS).size).toBe(25);

    const groupIds = new Set(TAB_GROUPS.map((g) => g.id));
    expect(groupIds).toEqual(
      new Set(['radar', 'guides', 'resources', 'browser', 'workspace', 'games'])
    );

    for (const entry of TAB_REGISTRY) {
      expect(groupIds.has(entry.group)).toBe(true);
      expect(entry.labels.zh).toBe(MAIN_TAB_LABELS.zh[entry.id]);
      expect(entry.labels.en).toBe(MAIN_TAB_LABELS.en[entry.id]);
      expect(entry.descriptions.zh.trim().length).toBeGreaterThanOrEqual(4);
      expect(entry.descriptions.en.trim().length).toBeGreaterThanOrEqual(4);
      expect(entry.descriptions.zh).not.toBe(entry.labels.zh);
      expect(entry.descriptions.en).not.toBe(entry.labels.en);
      expect(entry.descriptions.zh).not.toContain('\n');
      expect(entry.descriptions.en).not.toContain('\n');
      expect(TAB_REGISTRY_MAP[entry.id]).toBe(entry);
    }

    expect(TAB_REGISTRY_MAP.bookmarks.group).toBe('browser');
    for (const id of ['tab-stash', 'tab-freezer'] as const) {
      expect(TAB_REGISTRY_MAP[id].group).toBe('browser');
      expect(TAB_REGISTRY_MAP[id].defaultEnabled).toBe(true);
      expect(TAB_REGISTRY_MAP[id].defaultSubTab).toBe('all');
      expect(TAB_REGISTRY_MAP[id].isLocalWorkspace).toBe(true);
    }
    expect(TAB_REGISTRY_MAP.notes.group).toBe('workspace');
    expect(TAB_REGISTRY_MAP.saved.group).toBe('workspace');

    expect(DEFAULT_ENABLED_TABS).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(TAB_REGISTRY.filter((e) => e.defaultEnabled).map((e) => e.id)).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
  });

  it('classifies local workspace tabs and validates tab IDs accurately', () => {
    expect(isLocalWorkspaceTab('bookmarks')).toBe(true);
    expect(isLocalWorkspaceTab('tab-stash')).toBe(true);
    expect(isLocalWorkspaceTab('tab-freezer')).toBe(true);
    expect(isLocalWorkspaceTab('notes')).toBe(true);
    expect(isLocalWorkspaceTab('saved')).toBe(true);
    expect(isLocalWorkspaceTab('wooden-fish')).toBe(true);
    expect(isLocalWorkspaceTab('weapon-forge')).toBe(true);
    expect(isLocalWorkspaceTab('gold-mines')).toBe(true);
    expect(isLocalWorkspaceTab('game-mall')).toBe(true);
    expect(TAB_REGISTRY_MAP['wooden-fish'].group).toBe('games');
    expect(TAB_REGISTRY_MAP['wooden-fish'].defaultEnabled).toBe(false);
    expect(TAB_REGISTRY_MAP['weapon-forge'].group).toBe('games');
    expect(TAB_REGISTRY_MAP['weapon-forge'].defaultEnabled).toBe(false);
    expect(TAB_REGISTRY_MAP['gold-mines'].group).toBe('games');
    expect(TAB_REGISTRY_MAP['gold-mines'].defaultEnabled).toBe(false);
    expect(TAB_REGISTRY_MAP['game-mall'].group).toBe('games');
    expect(TAB_REGISTRY_MAP['game-mall'].defaultEnabled).toBe(false);
    expect(isGameTab('game-mall')).toBe(true);
    expect(isGameTab('deals')).toBe(false);
    expect(splitMenuAndGameTabs(['deals', 'wooden-fish', 'notes', 'gold-mines'])).toEqual({
      menuTabs: ['deals', 'notes'],
      gameTabs: ['game-mall', 'wooden-fish', 'gold-mines'],
    });
    expect(splitMenuAndGameTabs(['deals', 'game-mall', 'notes'])).toEqual({
      menuTabs: ['deals', 'notes'],
      gameTabs: [],
    });

    for (const id of [
      'deals',
      'ai-news',
      'reset',
      'trending',
      'rankings',
      'ai-cn',
      'ai-global',
      'cloud-cn',
      'cloud-global',
      'relays',
      'nav',
      'blog',
      'subscriptions',
    ] as const) {
      expect(isLocalWorkspaceTab(id)).toBe(false);
    }
    expect(TAB_REGISTRY_MAP.subscriptions.group).toBe('workspace');
    expect(TAB_REGISTRY_MAP.subscriptions.defaultEnabled).toBe(false);
    expect(TAB_REGISTRY_MAP['ai-news'].group).toBe('radar');
    expect(TAB_REGISTRY_MAP['ai-news'].defaultEnabled).toBe(false);
    expect(TAB_REGISTRY_MAP.relays.group).toBe('guides');
    expect(TAB_REGISTRY_MAP.relays.defaultEnabled).toBe(false);

    for (const id of ALL_MAIN_TAB_IDS) {
      expect(isValidMainTabId(id)).toBe(true);
    }
    expect(isValidMainTabId('bogus-tab')).toBe(false);
    expect(isValidMainTabId(null)).toBe(false);
    expect(isValidMainTabId(undefined)).toBe(false);
    expect(isValidMainTabId(123)).toBe(false);

    const defaults = getTabDefaultSubTabs();
    expect(Object.keys(defaults)).toHaveLength(25);
    expect(defaults.deals).toBe('clues');
    expect(defaults.bookmarks).toBe('all');
    expect(defaults['tab-stash']).toBe('all');
    expect(defaults['tab-freezer']).toBe('all');
    expect(defaults['ip-check']).toBe('all');
    expect(defaults['qr-shortlink']).toBe('all');
    expect(defaults['totp-calc']).toBe('all');
    expect(defaults.nav).toBe('tree');
  });

  it('keeps expandTabsTitle compatible with Chinese and English E2E locators', () => {
    expect(t('zh', 'expandTabsTitle')).toContain('导航');
    expect(t('en', 'expandTabsTitle').toLowerCase()).toContain('tabs');
    expect(MAIN_TAB_LABELS.zh.bookmarks).toBe('浏览器书签');
    expect(MAIN_TAB_LABELS.en.bookmarks).toBe('Bookmarks');
    expect(MAIN_TAB_LABELS.zh['tab-stash']).toBe('标签收纳');
    expect(MAIN_TAB_LABELS.en['tab-stash']).toBe('Tab Stash');
    expect(MAIN_TAB_LABELS.zh['tab-freezer']).toBe('内存冻结');
    expect(MAIN_TAB_LABELS.en['tab-freezer']).toBe('Tab Freezer');
  });
});

describe('tabRegistry — normalization, resolution & catalog mutations', () => {
  it('deduplicates, filters unknown IDs, and recovers empty or corrupt inputs', () => {
    expect(normalizeEnabledTabs(['deals', 'deals', 'nav'])).toEqual(['deals', 'nav']);
    expect(normalizeEnabledTabs(['deals', 'bogus-unknown-tab'])).toEqual(['deals']);
    expect(normalizeEnabledTabs([])).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(normalizeEnabledTabs(['bogus-1', 'bogus-2'])).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(normalizeEnabledTabs('bad')).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(normalizeEnabledTabs(null)).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
  });

  it('migrates legacy mini-games preference cleanly into game-mall, wooden-fish, and weapon-forge', () => {
    const migrated = normalizeEnabledTabs(['deals', 'mini-games', 'wooden-fish']);
    expect(migrated).toEqual(['deals', 'game-mall', 'wooden-fish', 'weapon-forge']);
    expect(resolveActiveTab('mini-games', ['deals', 'wooden-fish', 'weapon-forge'])).toBe(
      'wooden-fish'
    );
    expect(resolveActiveTab('mini-games', ['deals', 'weapon-forge'])).toBe('weapon-forge');
    expect(resolveActiveTab('mini-games', ['deals'])).toBe('deals');
  });

  it('resolves activeTab into enabledTabs with safe fallback', () => {
    expect(resolveActiveTab('nav', ['deals', 'nav'])).toBe('nav');
    expect(resolveActiveTab('trending', ['deals', 'nav'])).toBe('deals');
    expect(resolveActiveTab('legacy_removed', ['reset', 'bookmarks'])).toBe('reset');
    expect(resolveActiveTab('deals', [])).toBe('deals');
    expect(resolveActiveTab('game-mall', ['deals', 'wooden-fish'])).toBe('game-mall');
    expect(resolveActiveTab('game-mall', ['deals'])).toBe('deals');
  });

  it('auto-adds/removes game-mall with playable games and guards minimum-1 tab', () => {
    const blocked = toggleTabEnabled(['deals'], 'deals', 'deals');
    expect(blocked.changed).toBe(false);
    expect(blocked.enabledTabs).toEqual(['deals']);
    expect(blocked.activeTab).toBe('deals');

    const addedGame = toggleTabEnabled(['deals', 'notes'], 'wooden-fish', 'deals');
    expect(addedGame.changed).toBe(true);
    expect(addedGame.enabledTabs).toEqual(['deals', 'notes', 'game-mall', 'wooden-fish']);

    const lockedMall = toggleTabEnabled(addedGame.enabledTabs, 'game-mall', 'deals');
    expect(lockedMall.changed).toBe(false);

    const removedGame = toggleTabEnabled(addedGame.enabledTabs, 'wooden-fish', 'game-mall');
    expect(removedGame.changed).toBe(true);
    expect(removedGame.enabledTabs).toEqual(['deals', 'notes']);
    expect(removedGame.activeTab).toBe('deals');

    const switchedFirst = toggleTabEnabled(['deals', 'reset', 'nav'], 'deals', 'deals');
    expect(switchedFirst.changed).toBe(true);
    expect(switchedFirst.enabledTabs).toEqual(['reset', 'nav']);
    expect(switchedFirst.activeTab).toBe('reset');

    const switchedLast = toggleTabEnabled(['deals', 'bookmarks'], 'bookmarks', 'bookmarks');
    expect(switchedLast.changed).toBe(true);
    expect(switchedLast.enabledTabs).toEqual(['deals']);
    expect(switchedLast.activeTab).toBe('deals');

    const keptActive = toggleTabEnabled(['deals', 'reset', 'nav'], 'reset', 'deals');
    expect(keptActive.changed).toBe(true);
    expect(keptActive.enabledTabs).toEqual(['deals', 'nav']);
    expect(keptActive.activeTab).toBe('deals');

    const added = toggleTabEnabled(['deals', 'reset'], 'trending', 'deals');
    expect(added.changed).toBe(true);
    expect(added.enabledTabs).toEqual(['deals', 'reset', 'trending']);
    expect(added.activeTab).toBe('deals');
  });

  it('reorders tabs cleanly with boundary no-ops and supports selectAll/resetDefault', () => {
    const base = ['deals', 'reset', 'nav', 'bookmarks'] as const;
    expect(moveTabOrder(base, 'deals', 'up')).toEqual(['deals', 'reset', 'nav', 'bookmarks']);
    expect(moveTabOrder(base, 'bookmarks', 'down')).toEqual([
      'deals',
      'reset',
      'nav',
      'bookmarks',
    ]);
    expect(moveTabOrder(base, 'trending', 'up')).toEqual(['deals', 'reset', 'nav', 'bookmarks']);

    const movedDown = moveTabOrder(base, 'deals', 'down');
    expect(movedDown).toEqual(['reset', 'deals', 'nav', 'bookmarks']);
    expect(new Set(movedDown).size).toBe(4);

    const movedUp = moveTabOrder(movedDown, 'bookmarks', 'up');
    expect(movedUp).toEqual(['reset', 'deals', 'bookmarks', 'nav']);
    expect(new Set(movedUp).size).toBe(4);

    const all = selectAllTabs();
    expect(all).toHaveLength(25);
    expect(new Set(all).size).toBe(25);

    expect(resetDefaultTabs()).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
  });
});

describe('tabRegistry — adaptive grid & bottom-border helpers', () => {
  it('computes static Tailwind grid column classes for 1..19 tabs', () => {
    expect(getGridColsForCount(0)).toBe(1);
    expect(getGridColsForCount(1)).toBe(1);
    expect(getGridColsForCount(2)).toBe(2);
    expect(getGridColsForCount(3)).toBe(3);
    for (let n = 4; n <= 19; n += 1) {
      expect(getGridColsForCount(n)).toBe(4);
    }

    expect(getGridColsClass(1)).toBe('grid-cols-1');
    expect(getGridColsClass(2)).toBe('grid-cols-2');
    expect(getGridColsClass(3)).toBe('grid-cols-3');
    expect(getGridColsClass(4)).toBe('grid-cols-4');
    expect(getGridColsClass(5)).toBe('grid-cols-4');
    expect(getGridColsClass(19)).toBe('grid-cols-4');
  });

  it('computes accurate internal row bottom borders across 1..18 tabs', () => {
    for (const total of [1, 2, 3, 4]) {
      for (let i = 0; i < total; i += 1) {
        expect(hasGridBottomBorder(i, total)).toBe(false);
      }
    }
    // 5 tabs: row 0 (0..3) has bottom border, row 1 (4) does not
    expect([0, 1, 2, 3, 4].map((i) => hasGridBottomBorder(i, 5))).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
    // 8 tabs: row 0 (0..3) true, row 1 (4..7) false
    expect(Array.from({ length: 8 }, (_, i) => hasGridBottomBorder(i, 8))).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    // 9 tabs: 0..7 true, 8 false
    expect(Array.from({ length: 9 }, (_, i) => hasGridBottomBorder(i, 9))).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    // 13 tabs: 0..11 true, 12 false
    expect(Array.from({ length: 13 }, (_, i) => hasGridBottomBorder(i, 13))).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    // 19 tabs: 0..15 true, 16..18 false (4-col grid, 5th row has 3 cells)
    expect(Array.from({ length: 19 }, (_, i) => hasGridBottomBorder(i, 19))).toEqual([
      ...Array<boolean>(16).fill(true),
      false,
      false,
      false,
    ]);
    expect(hasGridBottomBorder(-1, 4)).toBe(false);
    expect(hasGridBottomBorder(4, 4)).toBe(false);
  });
});

describe('cache.ts — UiPrefs persistence & legacy migration', () => {
  beforeEach(async () => {
    await storageRemove('laly_radar_ui_prefs');
  });

  afterEach(async () => {
    await storageRemove('laly_radar_ui_prefs');
    vi.unstubAllGlobals();
  });

  it('hydrates fresh defaults and upgrades legacy records without enabledTabs', async () => {
    const fresh = await loadUiPrefs();
    expect(fresh.enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(fresh.activeTab).toBe('bookmarks');
    expect(fresh.activeDomain).toBe('tools');
    expect(fresh.activeSubTabs.bookmarks).toBe('all');

    // Legacy user sitting on trending -> preserved without losing default 6
    await storageSet('laly_radar_ui_prefs', { activeTab: 'trending', langPref: 'zh' });
    const migratedTrending = await loadUiPrefs();
    expect(migratedTrending.enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
      'trending',
    ]);
    expect(migratedTrending.activeTab).toBe('trending');

    // Legacy user sitting on deals -> no duplicate
    await storageSet('laly_radar_ui_prefs', { activeTab: 'deals', langPref: 'zh' });
    const migratedDeals = await loadUiPrefs();
    expect(migratedDeals.enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(migratedDeals.activeTab).toBe('deals');

    // Legacy invalid activeTab -> falls back cleanly to defaults[0]
    await storageSet('laly_radar_ui_prefs', { activeTab: 'legacy_removed' });
    const migratedInvalid = await loadUiPrefs();
    expect(migratedInvalid.enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(migratedInvalid.activeTab).toBe('deals');
  });

  it('recovers corrupt enabledTabs/activeTab and normalizes saveUiPrefs round-trips', async () => {
    await storageSet('laly_radar_ui_prefs', { enabledTabs: [], activeTab: 'deals' });
    expect((await loadUiPrefs()).enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);

    await storageSet('laly_radar_ui_prefs', { enabledTabs: 'bad', activeTab: 'bad' });
    const corruptString = await loadUiPrefs();
    expect(corruptString.enabledTabs).toEqual([
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'saved',
    ]);
    expect(corruptString.activeTab).toBe('deals');

    await storageSet('laly_radar_ui_prefs', {
      enabledTabs: ['deals', 'deals', 'bogus', 'nav'],
      activeTab: 'trending',
    });
    const deduped = await loadUiPrefs();
    expect(deduped.enabledTabs).toEqual(['deals', 'nav']);
    expect(deduped.activeTab).toBe('deals');

    await saveUiPrefs({
      enabledTabs: ['nav', 'notes', 'bookmarks'],
      activeTab: 'notes',
    });
    const saved = await loadUiPrefs();
    expect(saved.enabledTabs).toEqual(['nav', 'notes', 'bookmarks']);
    expect(saved.activeTab).toBe('notes');
  });

  it('serializes concurrent saveUiPrefs writes over async chrome.storage.local without clobbering', async () => {
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['deals', 'reset', 'nav', 'bookmarks'],
        activeTab: 'deals',
      },
    };
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            await delay(5);
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            await delay(5);
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
      },
    });

    await Promise.all([
      saveUiPrefs({ enabledTabs: ['deals', 'reset', 'nav', 'bookmarks', 'notes'] }),
      saveUiPrefs({ activeTab: 'notes' }),
    ]);

    const prefs = await loadUiPrefs();
    expect(prefs.enabledTabs).toEqual(['deals', 'reset', 'nav', 'bookmarks', 'notes']);
    expect(prefs.activeTab).toBe('notes');
  });

  it('keeps saveUiPrefs queue healthy after a failed storage read', async () => {
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['deals', 'reset', 'nav', 'bookmarks'],
        activeTab: 'deals',
      },
    };
    let failNextGet = true;

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            if (failNextGet) {
              failNextGet = false;
              throw new Error('transient storage read error');
            }
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
      },
    });

    const first = saveUiPrefs({ activeTab: 'nav' });
    const second = saveUiPrefs({ activeTab: 'bookmarks' });

    await expect(first).rejects.toThrow('transient storage read error');
    await expect(second).resolves.toMatchObject({ activeTab: 'bookmarks' });
    expect((await loadUiPrefs()).activeTab).toBe('bookmarks');
  });
});

describe('background.ts — shouldPollDeals & live SW poller gating', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('evaluates shouldPollDeals across missing, legacy, corrupt, and explicit prefs', () => {
    expect(shouldPollDeals(null)).toBe(true);
    expect(shouldPollDeals(undefined)).toBe(true);
    expect(shouldPollDeals({})).toBe(true);
    expect(shouldPollDeals({ activeTab: 'trending' })).toBe(true);
    expect(shouldPollDeals({ enabledTabs: 'bad' })).toBe(true);
    expect(shouldPollDeals({ enabledTabs: [] })).toBe(true);
    expect(shouldPollDeals({ enabledTabs: ['deals', 'nav'] })).toBe(true);

    expect(shouldPollDeals({ enabledTabs: ['nav', 'bookmarks'] })).toBe(false);
    expect(shouldPollDeals({ enabledTabs: ['notes'] })).toBe(false);
    expect(shouldPollDeals({ enabledTabs: ['bogus', 'nav'] })).toBe(false);
  });

  it('skips /deal/api/deals polling & clears badge when deals is unchecked, and resumes on storage change', async () => {
    vi.resetModules();
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['nav', 'bookmarks'],
        activeTab: 'nav',
      },
    };
    const setBadgeText = vi.fn(async () => {});
    const setBadgeBackgroundColor = vi.fn(async () => {});
    const setBadgeTextColor = vi.fn(async () => {});
    const storageListeners: Array<
      (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void
    > = [];

    const chromeMock = {
      sidePanel: {
        setPanelBehavior: vi.fn(async () => {}),
      },
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onUpdateAvailable: { addListener: vi.fn() },
        onMessage: { addListener: vi.fn() },
      },
      alarms: {
        get: vi.fn(async () => undefined),
        create: vi.fn(async () => {}),
        onAlarm: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
        onChanged: {
          addListener: vi.fn((cb) => {
            storageListeners.push(cb);
          }),
        },
      },
      action: {
        setBadgeText,
        setBadgeBackgroundColor,
        setBadgeTextColor,
      },
    };

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('must_grab=1')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({ deals: [{ id: 'd1' }] }),
        };
      }
      if (url.includes('/plugin/ai-hotspots')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ etag: 'W/"aihot-bg-1"' }),
          json: async () => ({
            ok: true,
            etag: 'W/"aihot-bg-1"',
            items: [{ id: 60, key: 'aihot:zhipu:1' }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ deals: [{ id: 'd1', created_at: '2026-11-30T12:00:00Z' }] }),
      };
    });

    vi.stubGlobal('chrome', chromeMock);
    vi.stubGlobal('fetch', fetchMock);

    const bg = await import('../src/background');

    await bg.pollUpdates();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setBadgeText).toHaveBeenCalledWith({ text: '' });

    // Re-enabling 'deals' via storage change resumes polling
    setBadgeText.mockClear();
    store.laly_radar_ui_prefs = {
      enabledTabs: ['deals', 'nav', 'bookmarks'],
      activeTab: 'deals',
    };
    expect(storageListeners).toHaveLength(1);
    storageListeners[0](
      {
        laly_radar_ui_prefs: {
          oldValue: { enabledTabs: ['nav', 'bookmarks'], activeTab: 'nav' },
          newValue: store.laly_radar_ui_prefs,
        },
      },
      'local'
    );

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      'https://lalyvip.com/deal/api/plugin/pulse',
    ]);

    // Disabling 'deals' via storage change clears badge without fetching
    fetchMock.mockClear();
    setBadgeText.mockClear();
    storageListeners[0](
      {
        laly_radar_ui_prefs: {
          oldValue: { enabledTabs: ['deals', 'nav', 'bookmarks'], activeTab: 'deals' },
          newValue: { enabledTabs: ['nav', 'bookmarks'], activeTab: 'nav' },
        },
      },
      'local'
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setBadgeText).toHaveBeenCalledWith({ text: '' });
  });

  it('polls AI Hotspots with ETag If-None-Match (304 reuse), updates badge on new hotspots, and resets on CLEAR_BADGE', async () => {
    vi.resetModules();
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['deals', 'nav'],
        activeTab: 'deals',
      },
    };
    const setBadgeText = vi.fn(async () => {});
    const setBadgeBackgroundColor = vi.fn(async () => {});
    const setBadgeTextColor = vi.fn(async () => {});
    const messageListeners: Array<
      (
        msg: { type?: string },
        sender: chrome.runtime.MessageSender,
        sendResponse: (res?: unknown) => void
      ) => boolean | void
    > = [];

    vi.stubGlobal('chrome', {
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onUpdateAvailable: { addListener: vi.fn() },
        onMessage: {
          addListener: vi.fn((cb) => {
            messageListeners.push(cb);
          }),
        },
      },
      alarms: {
        get: vi.fn(async () => undefined),
        create: vi.fn(async () => {}),
        onAlarm: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
        onChanged: { addListener: vi.fn() },
      },
      action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor },
    });

    let pulsePhase = 1;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe('https://lalyvip.com/deal/api/plugin/pulse');
      const ifNoneMatch = (init?.headers as Record<string, string> | undefined)?.['If-None-Match'];
      if (pulsePhase === 1) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ etag: 'W/"etag-1"' }),
          json: async () => ({
            ok: true,
            data: {
              counts: { mustgrab: 1, hotspots: 1, clues: 10 },
              must_grab_head: [{ event_id: 'd1', title: 'd1' }],
              hotspot_head: [{ event_id: 'k1', key: 'k1' }],
            },
          }),
        };
      }
      if (pulsePhase === 2) {
        expect(ifNoneMatch).toBe('W/"etag-1"');
        return { ok: false, status: 304, headers: new Headers(), json: async () => ({}) };
      }
      expect(ifNoneMatch).toBe('W/"etag-1"');
      return {
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"etag-2"' }),
        json: async () => ({
          ok: true,
          data: {
            counts: { mustgrab: 1, hotspots: 3, clues: 10 },
            must_grab_head: [{ event_id: 'd1', title: 'd1' }],
            hotspot_head: [
              { event_id: 'k1', key: 'k1' },
              { event_id: 'k2', key: 'k2' },
              { event_id: 'k3', key: 'k3' },
            ],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const bg = await import('../src/background');

    // Poll 1: baseline stored, empty badge
    await bg.pollUpdates();
    expect(store.laly_pulse_etag_v1).toBe('W/"etag-1"');
    expect(setBadgeText).toHaveBeenLastCalledWith({ text: '' });

    // Poll 2: 304 Not Modified sends If-None-Match and keeps badge empty
    pulsePhase = 2;
    await bg.pollUpdates();
    expect(setBadgeText).toHaveBeenLastCalledWith({ text: '' });

    // Poll 3: 2 new hotspot keys arrive -> +2 badge
    pulsePhase = 3;
    await bg.pollUpdates();
    expect(store.laly_pulse_etag_v1).toBe('W/"etag-2"');
    expect(setBadgeText).toHaveBeenLastCalledWith({ text: '+2' });

    // CLEAR_BADGE marks hotspots seen and clears badge
    expect(messageListeners).toHaveLength(1);
    await new Promise<void>((resolve) => {
      messageListeners[0](
        { type: 'CLEAR_BADGE' },
        {} as chrome.runtime.MessageSender,
        () => resolve()
      );
    });
    expect(store.laly_ai_hotspots_unseen_count_v1).toBe(0);
    expect(setBadgeText).toHaveBeenLastCalledWith({ text: '' });
  });

  it('piggybacks channels.json refresh inside pollUpdates() only when laly_channels_last_checked_v1 is seeded and expired', async () => {
    vi.resetModules();
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['deals', 'nav'],
        activeTab: 'deals',
      },
      laly_channels_last_checked_v1: Date.now() - 361 * 60_000,
    };
    const alarmsCreate = vi.fn(async (_name: string, _info: chrome.alarms.AlarmCreateInfo) => {});
    const alarmsClear = vi.fn(async (_name?: string) => true);

    vi.stubGlobal('chrome', {
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      runtime: {
        getManifest: vi.fn(() => ({ version: '1.1.1' })),
        onInstalled: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onUpdateAvailable: { addListener: vi.fn() },
        onMessage: { addListener: vi.fn() },
      },
      alarms: {
        get: vi.fn(async () => undefined),
        create: alarmsCreate,
        clear: alarmsClear,
        onAlarm: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
        onChanged: { addListener: vi.fn() },
      },
      action: {
        setBadgeText: vi.fn(async () => {}),
        setBadgeBackgroundColor: vi.fn(async () => {}),
        setBadgeTextColor: vi.fn(async () => {}),
      },
    });

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/plugin/channels.json')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ etag: 'W/"ch-2"' }),
          json: async () => ({
            schemaVersion: 2,
            revision: '2026-12-04.1',
            pollIntervals: { pulseMinutes: 10, channelsMinutes: 360 },
            announcements: [],
            builtinOverrides: {},
            dynamicChannels: [],
            featuredBundles: [],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"pulse-1"' }),
        json: async () => ({
          ok: true,
          data: { counts: { mustgrab: 0, hotspots: 0, clues: 10 } },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const beforeTs = Number(store.laly_channels_last_checked_v1);
    const bg = await import('../src/background');
    await bg.pollUpdates();

    const calledUrls = fetchMock.mock.calls.map((c) => c[0]);
    expect(calledUrls).toContain('https://lalyvip.com/deal/api/plugin/pulse');
    expect(calledUrls).toContain('https://lalyvip.com/plugin/channels.json');
    expect(Number(store.laly_channels_last_checked_v1)).toBeGreaterThan(beforeTs);
    expect(alarmsCreate).toHaveBeenCalledWith(
      bg.ALARM_NAME,
      expect.objectContaining({ periodInMinutes: 10 })
    );
    expect(alarmsCreate.mock.calls.some(([name]) => name === bg.CHANNELS_ALARM_NAME)).toBe(false);

    // Immediate follow-up pollUpdates() must NOT re-fetch channels.json while fresh
    fetchMock.mockClear();
    await bg.pollUpdates();
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      'https://lalyvip.com/deal/api/plugin/pulse',
    ]);
  });
});

describe('TabCatalogPanel & cache.ts — pre-hydration race safety', () => {
  afterEach(async () => {
    await storageRemove('laly_radar_ui_prefs');
    vi.unstubAllGlobals();
  });

  it('disables TabCatalogPanel mutation controls until prefsLoaded=true while keeping close enabled', () => {
    const noop = () => {};
    const extractBtnTag = (html: string, testId: string): string => {
      const idx = html.indexOf(`data-testid="${testId}"`);
      expect(idx).toBeGreaterThan(-1);
      const start = html.lastIndexOf('<button', idx);
      const end = html.indexOf('>', idx);
      return html.slice(start, end + 1);
    };

    const preHtml = renderToStaticMarkup(
      React.createElement(TabCatalogPanel, {
        lang: 'zh',
        enabledTabs: ['deals', 'reset', 'nav', 'bookmarks'],
        activeTab: 'deals',
        prefsLoaded: false,
        onToggleTab: noop,
        onMoveTab: noop,
        onResetDefault: noop,
        onSelectAll: noop,
        onClose: noop,
      })
    );

    expect(preHtml).toContain('data-prefs-loaded="false"');
    expect(preHtml).toContain('aria-busy="true"');
    expect(extractBtnTag(preHtml, 'tab-catalog-select-all')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-reset')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-toggle-deals')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-toggle-reset')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-up-reset')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-down-deals')).toContain('disabled=""');
    expect(extractBtnTag(preHtml, 'tab-catalog-close')).not.toContain('disabled=""');

    const readyHtml = renderToStaticMarkup(
      React.createElement(TabCatalogPanel, {
        lang: 'zh',
        enabledTabs: ['deals', 'reset', 'nav', 'bookmarks'],
        activeTab: 'deals',
        prefsLoaded: true,
        onToggleTab: noop,
        onMoveTab: noop,
        onResetDefault: noop,
        onSelectAll: noop,
        onClose: noop,
      })
    );

    expect(readyHtml).toContain('data-prefs-loaded="true"');
    expect(readyHtml).toContain('aria-busy="false"');
    expect(readyHtml).toContain('4/25');
    expect(readyHtml).toContain('data-testid="tab-catalog-group-games"');
    expect(readyHtml).toContain('解压小游戏');
    expect(readyHtml).toContain('浏览器工具');
    expect(TAB_CATALOG_AUTO_CLOSE_MS).toBe(10_000);
    expect(readyHtml).toContain('data-testid="tab-catalog-auto-close-hint"');
    expect(readyHtml).toContain('10s 后自动收起');
    expect(extractBtnTag(readyHtml, 'tab-catalog-select-all')).not.toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-reset')).not.toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-toggle-reset')).not.toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-up-reset')).not.toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-down-deals')).not.toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-up-deals')).toContain('disabled=""');
    expect(extractBtnTag(readyHtml, 'tab-catalog-down-bookmarks')).toContain('disabled=""');
  });

  it('preserves persisted enabledTabs across concurrent sibling partial saveUiPrefs writes under slow storage', async () => {
    const store: Record<string, unknown> = {
      laly_radar_ui_prefs: {
        enabledTabs: ['deals', 'trending', 'nav', 'bookmarks'],
        activeTab: 'trending',
        langPref: 'zh',
      },
    };
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys?: string | string[] | null) => {
            await delay(15);
            if (!keys) return { ...store };
            const arr = Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of arr) {
              if (k in store) out[k] = store[k];
            }
            return out;
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            await delay(5);
            Object.assign(store, obj);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            const arr = Array.isArray(keys) ? keys : [keys];
            for (const k of arr) delete store[k];
          }),
        },
      },
    });

    await Promise.all([
      saveUiPrefs({ langPref: 'en' }),
      saveUiPrefs({ activeTab: 'nav' }),
      saveUiPrefs({ searchEngine: 'github' }),
      saveUiPrefs({ searchCollapsed: true }),
      saveUiPrefs({ dealSort: 'score' }),
      saveUiPrefs({ activeSubTabs: { nav: 'go' } }),
    ]);

    const finalPrefs = await loadUiPrefs();
    expect(finalPrefs.enabledTabs).toEqual(['deals', 'trending', 'nav', 'bookmarks']);
    expect(finalPrefs.activeTab).toBe('nav');
    expect(finalPrefs.langPref).toBe('en');
    expect(finalPrefs.searchEngine).toBe('github');
    expect(finalPrefs.searchCollapsed).toBe(true);
    expect(finalPrefs.dealSort).toBe('score');
    expect(finalPrefs.activeSubTabs.nav).toBe('go');

    // Legacy retired nav sub-tab 'all' migrates cleanly to 'tree' on loadUiPrefs()
    await saveUiPrefs({ activeSubTabs: { nav: 'all' } });
    const migrated = await loadUiPrefs();
    expect(migrated.activeSubTabs.nav).toBe('tree');
  });

  it('computes single-row responsive toolbar label visibility across widths', () => {
    // Collapsed catalog never shows catalog label even when wide
    expect(
      computeToolbarLayout({
        rowWidth: 500,
        lang: 'zh',
        catalogOpen: false,
        hasClaimBadge: false,
        showTokenTool: false,
      })
    ).toEqual({
      showAccountLabel: true,
      showCatalogLabel: false,
      showSearchLabel: true,
    });

    // Expanded catalog shows all 3 labels at wide 440px (rowWidth = 416)
    expect(
      computeToolbarLayout({
        rowWidth: 416,
        lang: 'zh',
        catalogOpen: true,
        hasClaimBadge: false,
        showTokenTool: false,
      })
    ).toEqual({
      showAccountLabel: true,
      showCatalogLabel: true,
      showSearchLabel: true,
    });

    // At 360px (rowWidth = 336) with catalogOpen: keeps catalog label visible, collapses account label to fit single row
    expect(
      computeToolbarLayout({
        rowWidth: 336,
        lang: 'zh',
        catalogOpen: true,
        hasClaimBadge: false,
        showTokenTool: false,
      })
    ).toEqual({
      showAccountLabel: false,
      showCatalogLabel: true,
      showSearchLabel: false,
    });

    // Narrow 300px viewport (276px rowWidth) collapses all labels to keep single row with portal & github logos
    expect(
      computeToolbarLayout({
        rowWidth: 276,
        lang: 'zh',
        catalogOpen: true,
        hasClaimBadge: false,
        showTokenTool: false,
      })
    ).toEqual({
      showAccountLabel: false,
      showCatalogLabel: false,
      showSearchLabel: false,
    });

    // Very narrow width with claim badge & token falls back to pure icon-only across all buttons
    expect(
      computeToolbarLayout({
        rowWidth: 240,
        lang: 'zh',
        catalogOpen: true,
        hasClaimBadge: true,
        showTokenTool: true,
      })
    ).toEqual({
      showAccountLabel: false,
      showCatalogLabel: false,
      showSearchLabel: false,
    });
  });

  it('renders calm resting catalog trigger without continuous pulse and suppresses hint after daily click', () => {
    expect(t('zh', 'tabCatalogHint')).toBe('频道市场');
    expect(t('en', 'tabCatalogHint')).toBe('Channels');

    const sampleDate = new Date(2026, 11, 1, 22, 30, 0);
    expect(CATALOG_SEEN_DATE_KEY).toBe('laly_radar_catalog_seen_date');
    expect(getCatalogLocalDateKey(sampleDate)).toBe('2026-12-01');
    expect(isCatalogSeenToday('2026-12-01', sampleDate)).toBe(true);
    expect(isCatalogSeenToday('2026-11-30', sampleDate)).toBe(false);
    expect(isCatalogSeenToday(null, sampleDate)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(TopSearchHeader, {
        lang: 'zh',
        onToggleLang: () => {},
        cacheFetchedAt: null,
        loading: false,
        onRefresh: () => {},
        mainQuery: '',
        onMainQueryChange: () => {},
        searchEngine: 'pool',
        onSearchEngineChange: () => {},
        onMainSearch: () => {},
        githubQuery: '',
        onGithubQueryChange: () => {},
        onGithubSearch: () => {},
        searchCollapsed: true,
        onToggleSearchCollapsed: () => {},
        hasActiveSearch: false,
        radarToken: '',
        operatorName: 'op',
        onSaveRadarSettings: () => {},
        authSession: null,
        authBusy: false,
        authError: null,
        onLogin: () => {},
        onLogout: () => {},
        onRefreshAuth: () => {},
        onClearAuthError: () => {},
        calendarOpen: false,
        todayClaimCount: 0,
        onToggleCalendar: () => {},
        installedVersion: '1.0.8',
        updateInfo: null,
        updateChecking: false,
        updateStatusNote: null,
        onCheckUpdate: () => {},
        onOpenUpdateRelease: () => {},
        petEnabled: false,
        onTogglePet: () => {},
        enabledTabs: [...DEFAULT_ENABLED_TABS],
        activeTab: 'deals',
        prefsLoaded: true,
        onToggleTab: () => {},
        onMoveTab: () => {},
        onResetDefaultTabs: () => {},
        onSelectAllTabs: () => {},
      })
    );
    expect(html).toContain('data-testid="toolbar-tab-catalog"');
    expect(html).toContain('data-testid="toolbar-portal-link"');
    expect(html).toContain('https://lalyvip.com/');
    expect(html).toContain('data-testid="toolbar-github-link"');
    expect(html).toContain('https://github.com/lalytian/laly-radar-extension');
    expect(html).toContain('laly-catalog-dot');
    expect(html).not.toContain('laly-catalog-btn-pulse');
    expect(html).not.toContain('laly-catalog-icon-pulse');
  });
});

describe('Top cleanup refactor — pinned MainTabBar, unified TopSearchHeader & FilterControls', () => {
  it('computePinnedTabCount keeps <=4 tabs fully pinned and pins 3 (<340px) or 4 (>=340px) when >4 tabs', () => {
    expect(computePinnedTabCount(300, 1)).toBe(1);
    expect(computePinnedTabCount(300, 3)).toBe(3);
    expect(computePinnedTabCount(320, 4)).toBe(4);
    expect(computePinnedTabCount(300, 6)).toBe(3);
    expect(computePinnedTabCount(339, 18)).toBe(3);
    expect(computePinnedTabCount(340, 6)).toBe(4);
    expect(computePinnedTabCount(360, 18)).toBe(4);
    expect(computePinnedTabCount(440, 18)).toBe(4);
  });

  it('reorderTabOrder and moveTabToFirst support drag-and-drop reordering and pin-to-top', () => {
    const base = [...DEFAULT_ENABLED_TABS];
    expect(reorderTabOrder(base, 'saved', 'deals')).toEqual([
      'saved',
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
    ]);
    expect(reorderTabOrder(base, 'deals', 'notes')).toEqual([
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'deals',
      'saved',
    ]);
    expect(reorderTabOrder(base, 'deals', 'deals')).toEqual(base);
    expect(moveTabToFirst(base, 'tab-freezer')).toEqual([
      'tab-freezer',
      'deals',
      'bookmarks',
      'tab-stash',
      'notes',
      'saved',
    ]);
    expect(moveTabToFirst(base, 'deals')).toEqual(base);
  });

  it('MainTabBar renders all enabled tabs in order in scrollable strip + More button for >4 tabs', () => {
    const fourHtml = renderToStaticMarkup(
      React.createElement(MainTabBar, {
        lang: 'zh',
        activeTab: 'deals',
        enabledTabs: ['deals', 'bookmarks', 'tab-stash', 'tab-freezer'],
        onSelectTab: () => {},
        collapsed: false,
        onToggleCollapsed: () => {},
      })
    );
    expect(fourHtml).toContain('data-testid="main-tab-deals"');
    expect(fourHtml).toContain('data-testid="main-tab-tab-freezer"');
    expect(fourHtml).not.toContain('data-testid="main-tab-overflow-btn"');

    const allHtml = renderToStaticMarkup(
      React.createElement(MainTabBar, {
        lang: 'zh',
        activeTab: 'gold-mines',
        enabledTabs: [...ALL_MAIN_TAB_IDS],
        onSelectTab: () => {},
        collapsed: false,
        onToggleCollapsed: () => {},
      })
    );
    expect(allHtml).toContain('overflow-x-auto no-scrollbar');
    for (const tabId of ALL_MAIN_TAB_IDS) {
      expect(allHtml).toContain(`data-testid="main-tab-${tabId}"`);
    }
    expect(allHtml).toContain('data-testid="main-tab-overflow-btn"');
    expect(allHtml).toContain(t('zh', 'moreTabsLabel'));
  });

  it('TopSearchHeader restores classic dual-row search (main + GitHub federated) toggled by searchCollapsed', () => {
    const baseProps = {
      lang: 'zh' as const,
      onToggleLang: () => {},
      cacheFetchedAt: null,
      loading: false,
      onRefresh: () => {},
      mainQuery: '',
      onMainQueryChange: () => {},
      searchEngine: 'pool' as const,
      onSearchEngineChange: () => {},
      onMainSearch: () => {},
      githubQuery: '',
      onGithubQueryChange: () => {},
      onGithubSearch: () => {},
      onToggleSearchCollapsed: () => {},
      hasActiveSearch: false,
      radarToken: '',
      operatorName: 'op',
      onSaveRadarSettings: () => {},
      authSession: null,
      authBusy: false,
      authError: null,
      onLogin: () => {},
      onLogout: () => {},
      onRefreshAuth: () => {},
      onClearAuthError: () => {},
      calendarOpen: false,
      todayClaimCount: 0,
      onToggleCalendar: () => {},
      installedVersion: '1.0.8',
      updateInfo: null,
      updateChecking: false,
      updateStatusNote: null,
      onCheckUpdate: () => {},
      onOpenUpdateRelease: () => {},
      petEnabled: false,
      onTogglePet: () => {},
      enabledTabs: [...DEFAULT_ENABLED_TABS],
      activeTab: 'deals' as const,
      prefsLoaded: true,
      onToggleTab: () => {},
      onMoveTab: () => {},
      onResetDefaultTabs: () => {},
      onSelectAllTabs: () => {},
    };
    const expandedHtml = renderToStaticMarkup(
      React.createElement(TopSearchHeader, { ...baseProps, searchCollapsed: false })
    );
    const formMatches = expandedHtml.match(/<form\b/g) ?? [];
    expect(formMatches.length).toBe(2);
    expect(expandedHtml).toContain('data-testid="search-main-form"');
    expect(expandedHtml).toContain('data-testid="search-github-form"');
    expect(expandedHtml).toContain('<select');
    expect(expandedHtml).toContain(t('zh', 'githubSearchBtn'));

    const collapsedHtml = renderToStaticMarkup(
      React.createElement(TopSearchHeader, { ...baseProps, searchCollapsed: true })
    );
    expect(collapsedHtml).not.toContain('data-testid="search-main-form"');
    expect(collapsedHtml).not.toContain('data-testid="search-github-form"');
  });

  it('FilterControls hides 0-count secondary chips, preserves active chip, and drops radar-scroll-x grey scrollbars', () => {
    const hiddenZeroHtml = renderToStaticMarkup(
      React.createElement(FilterControls, {
        lang: 'zh',
        subTabs: [
          { key: 'clues', label: '福利线索', count: 10 },
          { key: 'hotspots', label: 'AI 热点', count: 5 },
        ],
        activeSubTab: 'clues',
        onSelectSubTab: () => {},
        primaryChips: [
          { key: 'ai', label: 'AI 额度', count: 5 },
          { key: 'cloud', label: '云主机', count: 5 },
        ],
        activePrimary: 'all',
        onSelectPrimary: () => {},
        secondaryChips: [
          { key: 'free', label: '纯白嫖', count: 0 },
          { key: 'social', label: '社媒线索', count: 0 },
        ],
        activeSecondary: 'all',
        onSelectSecondary: () => {},
        secondaryLabel: '精选',
        quickFilter: '',
        onQuickFilterChange: () => {},
        visibleCount: 10,
        totalCount: 10,
        collapsed: false,
        onToggleCollapsed: () => {},
      })
    );
    expect(hiddenZeroHtml).not.toContain('radar-scroll-x');
    expect(hiddenZeroHtml).toContain('no-scrollbar');
    expect(hiddenZeroHtml).not.toContain('纯白嫖');
    expect(hiddenZeroHtml).toContain('data-testid="filter-result-count"');

    const activeZeroHtml = renderToStaticMarkup(
      React.createElement(FilterControls, {
        lang: 'zh',
        subTabs: [{ key: 'clues', label: '福利线索', count: 10 }],
        activeSubTab: 'clues',
        secondaryChips: [
          { key: 'free', label: '纯白嫖', count: 0 },
          { key: 'social', label: '社媒线索', count: 0 },
        ],
        activeSecondary: 'free',
        onSelectSecondary: () => {},
        secondaryLabel: '精选',
        quickFilter: '',
        onQuickFilterChange: () => {},
        visibleCount: 0,
        totalCount: 10,
        collapsed: false,
        onToggleCollapsed: () => {},
      })
    );
    expect(activeZeroHtml).toContain('纯白嫖');
    expect(activeZeroHtml).not.toContain('社媒线索');
  });
});
