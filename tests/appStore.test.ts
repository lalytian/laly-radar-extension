import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const mocked = {
    ...actual,
    useSyncExternalStore: <T>(_subscribe: unknown, getSnapshot: () => T) => getSnapshot(),
  };
  return { ...mocked, default: mocked };
});

vi.mock('../src/lib/lazyWithRetry', () => ({
  lazyWithRetry: (loader: () => Promise<{ default: React.ComponentType<Record<string, unknown>> }>) => {
    const src = loader.toString();
    const label = src.includes('BookmarksView')
      ? 'BookmarksView'
      : src.includes('TabStashView')
        ? 'TabStashView'
        : src.includes('TabFreezerView')
          ? 'TabFreezerView'
          : src.includes('NotesView')
            ? 'NotesView'
            : 'UnknownView';
    return function LazyMockView(props: Record<string, unknown>) {
      return React.createElement('span', {
        'data-mock-view': label,
        'data-active': String(Boolean(props.isActive)),
      });
    };
  },
}));

import { VisitedKeepAliveHost } from '../src/app/VisitedKeepAliveHost';
import {
  clearActiveInternalDrag,
  getActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
  setActiveInternalDrag,
  type DragLikeEvent,
  type TabDropPayload,
} from '../src/features/browser-tools/tabDropProtocol';
import {
  applyEnabledTabsRemovalToStore,
  syncUiPrefsEnabledTabsChangeFromStorage,
} from '../src/store/storageBridge';
import { resetAppStoreForTest, useAppStore } from '../src/store/useAppStore';
import { KEEP_ALIVE_TAB_IDS, isKeepAliveTab } from '../src/store/workspaceSlice';
import type { MainTabId } from '../src/types/radar';

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Zustand AppStore static architecture guardrails', () => {
  it('forbids bare useAppStore() calls without a selector across src/', () => {
    const files = walkFiles(SRC_DIR, ['.ts', '.tsx']);
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\buseAppStore\s*\(\s*\)/.test(text)) {
        violations.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('forbids zustand/middleware or persist usage inside src/', () => {
    const files = walkFiles(SRC_DIR, ['.ts', '.tsx']);
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (/zustand\/middleware/.test(text) || /\bpersist\s*\(/.test(text)) {
        violations.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps every src/store/*.ts file strictly under 250 lines', () => {
    const storeFiles = walkFiles(path.join(SRC_DIR, 'store'), ['.ts', '.tsx']);
    expect(storeFiles.length).toBeGreaterThanOrEqual(6);
    const oversized: Array<{ file: string; lines: number }> = [];
    for (const file of storeFiles) {
      const lineCount = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
      if (lineCount >= 250) {
        oversized.push({ file: path.relative(ROOT_DIR, file), lines: lineCount });
      }
    }
    expect(oversized).toEqual([]);
  });

  it('keeps background entry isolated from zustand and src/store', () => {
    const bgFiles = [
      path.join(SRC_DIR, 'background.ts'),
      ...walkFiles(path.join(SRC_DIR, 'background'), ['.ts', '.tsx']),
    ].filter((f) => fs.existsSync(f));
    expect(bgFiles.length).toBeGreaterThan(0);
    const violations: string[] = [];
    for (const file of bgFiles) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\bzustand\b/.test(text) || /['"].*\/store(?:\/|['"])/.test(text)) {
        violations.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('Zustand AppStore slices & Visited Keep-Alive behavior', () => {
  beforeEach(() => {
    resetAppStoreForTest();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAppStoreForTest();
  });

  it('memorizes filters and scrollTop per MainTabId and supports clearing/resetting', () => {
    const store = useAppStore.getState();

    // Configure filters on deals tab
    store.setFilterField('quickFilter', 'oracle-free');
    store.setFilterField('dealCategory', 'cloud');
    store.setFilterField('dealsCluesPage', 3);
    store.saveTabFilterAndScroll('deals', 420);

    // Clear active filters cleanly when leaving/switching to another tab, customize blog tab
    store.resetActiveFilters();
    store.setFilterField('quickFilter', 'llm-ops');
    store.setFilterField('blogCategory', 'engineering');
    store.saveTabFilterAndScroll('blog', 180);

    // Restore deals -> gets deals filters + scrollTop=420 back
    const dealsScroll = useAppStore.getState().restoreTabFilter('deals');
    expect(dealsScroll).toBe(420);
    expect(useAppStore.getState().quickFilter).toBe('oracle-free');
    expect(useAppStore.getState().dealCategory).toBe('cloud');
    expect(useAppStore.getState().dealsCluesPage).toBe(3);
    expect(useAppStore.getState().blogCategory).toBe('all');

    // Restore blog -> gets blog filters + scrollTop=180 back
    const blogScroll = useAppStore.getState().restoreTabFilter('blog');
    expect(blogScroll).toBe(180);
    expect(useAppStore.getState().quickFilter).toBe('llm-ops');
    expect(useAppStore.getState().blogCategory).toBe('engineering');

    // Clear blog snapshot -> falls back to defaults & scroll 0
    useAppStore.getState().clearTabFilterSnapshot('blog');
    expect(useAppStore.getState().tabSnapshots.blog).toBeUndefined();
    expect(useAppStore.getState().scrollTopByTab.blog).toBeUndefined();
    expect(useAppStore.getState().restoreTabFilter('blog')).toBe(0);
    expect(useAppStore.getState().quickFilter).toBe('');
  });

  it('centralizes activeDragSession & globalToast in interactionSlice via tabDropProtocol', () => {
    const payload: TabDropPayload = {
      sourceKind: 'stashed_item',
      items: [{ title: 'Example', url: 'https://example.com', tabId: 77, source: 'stashed_item' }],
    };

    expect(getActiveInternalDrag()).toBeNull();
    setActiveInternalDrag(payload);
    expect(useAppStore.getState().activeDragSession).toEqual(payload);
    expect(getActiveInternalDrag()).toEqual(payload);

    const emptyEvent: DragLikeEvent = { dataTransfer: { types: [], getData: () => '' } };
    expect(hasTabOrUrlDragTypes(emptyEvent)).toBe(true);
    expect(readTabDropPayload(emptyEvent)).toEqual(payload);

    clearActiveInternalDrag();
    expect(useAppStore.getState().activeDragSession).toBeNull();
    expect(getActiveInternalDrag()).toBeNull();
    expect(hasTabOrUrlDragTypes(emptyEvent)).toBe(false);

    useAppStore.getState().setGlobalToast('Saved 1 tab');
    expect(useAppStore.getState().globalToast).toBe('Saved 1 tab');
  });

  it('enforces Keep-Alive whitelist (never retains mini-games) and evicts disabled channels', () => {
    expect([...KEEP_ALIVE_TAB_IDS]).toEqual(['bookmarks', 'tab-stash', 'tab-freezer', 'notes']);
    expect(isKeepAliveTab('bookmarks')).toBe(true);
    expect(isKeepAliveTab('tab-stash')).toBe(true);
    expect(isKeepAliveTab('tab-freezer')).toBe(true);
    expect(isKeepAliveTab('notes')).toBe(true);
    expect(isKeepAliveTab('wooden-fish')).toBe(false);
    expect(isKeepAliveTab('weapon-forge')).toBe(false);
    expect(isKeepAliveTab('gold-mines')).toBe(false);
    expect(isKeepAliveTab('game-mall')).toBe(false);
    expect(isKeepAliveTab('deals')).toBe(false);

    const store = useAppStore.getState();
    store.markKeepAliveTabVisited('bookmarks');
    store.markKeepAliveTabVisited('tab-stash');
    store.markKeepAliveTabVisited('wooden-fish');
    store.markKeepAliveTabVisited('deals');
    expect(useAppStore.getState().visitedKeepAliveTabs).toEqual(['bookmarks', 'tab-stash']);

    // Disabling 'bookmarks' via tab manager evicts it from Keep-Alive and removes its filter snapshot
    store.saveTabFilterAndScroll('bookmarks', 95);
    applyEnabledTabsRemovalToStore(['deals', 'bookmarks', 'tab-stash'], ['deals', 'tab-stash']);
    expect(useAppStore.getState().visitedKeepAliveTabs).toEqual(['tab-stash']);
    expect(useAppStore.getState().tabSnapshots.bookmarks).toBeUndefined();

    // Storage bridge returns nextActiveTab when current activeTab was removed in another window
    useAppStore.getState().markKeepAliveTabVisited('notes');
    const bridgeResult = syncUiPrefsEnabledTabsChangeFromStorage(
      ['deals', 'tab-stash'],
      ['deals', 'tab-stash', 'notes'],
      'notes'
    );
    expect(bridgeResult.nextEnabledTabs).toEqual(['deals', 'tab-stash']);
    expect(bridgeResult.nextActiveTab).toBe('deals');
    expect(useAppStore.getState().visitedKeepAliveTabs).toEqual(['tab-stash']);
  });

  it('renders VisitedKeepAliveHost only for visited whitelisted tabs with correct active/hidden states', () => {
    const enabledTabs: MainTabId[] = [
      'deals',
      'bookmarks',
      'tab-stash',
      'tab-freezer',
      'notes',
      'wooden-fish',
    ];
    const store = useAppStore.getState();
    store.markKeepAliveTabVisited('bookmarks');
    store.markKeepAliveTabVisited('tab-stash');
    vi.spyOn(useAppStore, 'getInitialState').mockImplementation(() => useAppStore.getState());

    const htmlOnStash = renderToStaticMarkup(
      React.createElement(VisitedKeepAliveHost, {
        lang: 'zh',
        activeTab: 'tab-stash',
        enabledTabs,
        hiddenAll: false,
        favoritedUrlSet: new Set<string>(),
        onToggleUrlFavorite: vi.fn(),
        onEnsureUrlFavorite: vi.fn(),
      })
    );

    expect(htmlOnStash).toContain('data-keepalive-tab="bookmarks"');
    expect(htmlOnStash).toContain('data-keepalive-tab="tab-stash"');
    expect(htmlOnStash).not.toContain('data-keepalive-tab="tab-freezer"');
    expect(htmlOnStash).not.toContain('data-keepalive-tab="notes"');
    expect(htmlOnStash).toContain('data-mock-view="BookmarksView" data-active="false"');
    expect(htmlOnStash).toContain('data-mock-view="TabStashView" data-active="true"');

    // Switching to mini-game sets hiddenAll=true -> both stay mounted but hidden & paused (isActive="false")
    const htmlOnMiniGame = renderToStaticMarkup(
      React.createElement(VisitedKeepAliveHost, {
        lang: 'zh',
        activeTab: 'wooden-fish',
        enabledTabs,
        hiddenAll: true,
        favoritedUrlSet: new Set<string>(),
        onToggleUrlFavorite: vi.fn(),
        onEnsureUrlFavorite: vi.fn(),
      })
    );
    expect(htmlOnMiniGame).toContain('data-keepalive-tab="bookmarks" class="hidden"');
    expect(htmlOnMiniGame).toContain('data-keepalive-tab="tab-stash" class="hidden"');
    expect(htmlOnMiniGame).not.toContain('data-active="true"');
  });
});
