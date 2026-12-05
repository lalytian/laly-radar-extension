import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TAB_STASH_PREFS,
  StashStorageError,
  TAB_STASH_GROUPS_STORAGE_KEY,
  TAB_STASH_PREFS_STORAGE_KEY,
  TabStashView,
  deleteStashGroup,
  deleteStashItem,
  exportStashAsJson,
  exportStashAsOneTabText,
  filterStashGroups,
  formatStashGroupDate,
  importStashPayload,
  isRestrictedForStash,
  isTabEligibleForStash,
  listStashableCurrentWindowTabs,
  loadStashGroups,
  loadTabStashPrefs,
  normalizeStashUrlKey,
  normalizeStashableUrl,
  parseStashImportPayload,
  renameStashGroup,
  restoreAllStashGroups,
  restoreStashGroup,
  restoreStashItem,
  restoreStashItems,
  sanitizeStashGroups,
  sanitizeTabStashPrefs,
  saveStashGroups,
  saveTabStashPrefs,
  stashCurrentWindowTabs,
  stashDroppedItems,
  stashSelectedTabs,
  stashWholeChromeGroup,
  consolidateChromeHibernateGroups,
  convertHibernatedGroupToColdStash,
  reconcileHibernatedGroups,
  toggleStashGroupLock,
  type OpenStashableTab,
  type StashGroup,
} from '../src/features/tab-stash';
import { StashChromeGroupsBar } from '../src/features/tab-stash/StashChromeGroupsBar';
import { StashGroupCard } from '../src/features/tab-stash/StashGroupCard';
import { STASH_COPY } from '../src/features/tab-stash/stashCopy';
import { UNIFIED_HIBERNATE_GROUP_TITLE, hibernateTabsInBrowser } from '../src/features/tab-stash/stashHibernateOps';
import { storageRemove } from '../src/lib/cache';

function createChromeStorageMock(initialData: Record<string, unknown> = {}) {
  const store = new Map<string, unknown>(Object.entries(initialData));
  const get = vi.fn(async (keys: string | string[] | null) => {
    if (keys === null) {
      return Object.fromEntries(store.entries());
    }
    const list = Array.isArray(keys) ? keys : [keys];
    const out: Record<string, unknown> = {};
    for (const k of list) {
      if (store.has(k)) out[k] = store.get(k);
    }
    return out;
  });
  const set = vi.fn(async (items: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(items)) {
      store.set(k, v);
    }
  });
  return { store, get, set };
}

function createTabsChromeMock(
  windowTabs: Array<Partial<chrome.tabs.Tab>>,
  initialStorage: Record<string, unknown> = {}
) {
  const storageMock = createChromeStorageMock(initialStorage);
  let nextCreatedId = 900;
  const query = vi.fn(async () => windowTabs as chrome.tabs.Tab[]);
  const create = vi.fn(async (props: chrome.tabs.CreateProperties) => ({
    id: nextCreatedId++,
    windowId: props.windowId ?? 1,
    active: Boolean(props.active),
    url: props.url ?? 'chrome://newtab/',
  })) as unknown as ReturnType<typeof vi.fn>;
  const remove = vi.fn(async () => undefined);

  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: storageMock.get,
        set: storageMock.set,
      },
    },
    tabs: {
      query,
      create,
      remove,
    },
  });

  return { storageMock, query, create, remove };
}

describe('tab-stash/storage sanitization & error handling', () => {
  beforeEach(async () => {
    await storageRemove(TAB_STASH_GROUPS_STORAGE_KEY);
    await storageRemove(TAB_STASH_PREFS_STORAGE_KEY);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns default prefs and recovers safely from corrupt/partial data', async () => {
    expect(sanitizeTabStashPrefs(null)).toEqual(DEFAULT_TAB_STASH_PREFS);
    expect(sanitizeTabStashPrefs(['bad'])).toEqual(DEFAULT_TAB_STASH_PREFS);
    expect(sanitizeTabStashPrefs({ removeOnRestore: false, dedupeOnStash: 'yes' })).toEqual({
      removeOnRestore: false,
      dedupeOnStash: true,
      stashMode: 'hibernate',
    });

    createChromeStorageMock();
    const { storageMock } = createTabsChromeMock([], {
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: false },
      [TAB_STASH_GROUPS_STORAGE_KEY]: 'corrupt-string',
    });
    expect(storageMock.store.has(TAB_STASH_PREFS_STORAGE_KEY)).toBe(true);

    expect(await loadTabStashPrefs()).toEqual({
      removeOnRestore: false,
      dedupeOnStash: true,
      stashMode: 'hibernate',
    });
    expect(await loadStashGroups()).toEqual([]);

    const savedPrefs = await saveTabStashPrefs({ dedupeOnStash: false });
    expect(savedPrefs).toEqual({
      removeOnRestore: false,
      dedupeOnStash: false,
      stashMode: 'hibernate',
    });
  });

  it('serializes concurrent saveTabStashPrefs calls without losing updates (GAP-5)', async () => {
    const store: Record<string, unknown> = {
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true },
    };
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => {
            await delay(10);
            return { [TAB_STASH_PREFS_STORAGE_KEY]: store[TAB_STASH_PREFS_STORAGE_KEY] };
          }),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            await delay(10);
            Object.assign(store, obj);
          }),
        },
      },
    });

    await Promise.all([
      saveTabStashPrefs({ removeOnRestore: false }),
      saveTabStashPrefs({ dedupeOnStash: false }),
    ]);

    expect(await loadTabStashPrefs()).toEqual({
      removeOnRestore: false,
      dedupeOnStash: false,
      stashMode: 'hibernate',
    });
  });

  it('sanitizes groups: strips restricted URLs, unsafe favicons, and empty groups', () => {
    const clean = sanitizeStashGroups([
      'not-an-object',
      {
        id: 'g1',
        name: '  Work  ',
        createdAt: 1700000000000,
        locked: 1,
        tabs: [
          {
            id: 't1',
            url: 'https://example.com/docs',
            title: 'Docs',
            favIconUrl: 'https://example.com/favicon.ico',
            stashedAt: 1700000000000,
          },
          {
            id: 't1', // duplicate ID should be regenerated
            url: 'https://example.org',
            title: '',
            favIconUrl: 'data:image/png;base64,AAAA', // unsafe data URI stripped
          },
          {
            id: 't3',
            url: 'blob:https://example.com/123',
            title: 'Blob',
          },
          {
            id: 't4',
            url: 'filesystem:https://example.com/temporary/a.txt',
            title: 'FS',
          },
          {
            id: 't5',
            url: 'javascript:alert(1)',
            title: 'JS',
          },
        ],
      },
      {
        id: 'g-empty',
        name: 'Empty after filter',
        createdAt: 1700000000001,
        locked: false,
        tabs: [{ id: 'bad', url: 'chrome://settings', title: 'Settings' }],
      },
    ]);

    expect(clean).toHaveLength(1);
    expect(clean[0].id).toBe('g1');
    expect(clean[0].name).toBe('Work');
    expect(clean[0].locked).toBe(true);
    expect(clean[0].tabs).toHaveLength(2);
    expect(clean[0].tabs[0].favIconUrl).toBe('https://example.com/favicon.ico');
    expect(clean[0].tabs[1].id).not.toBe('t1');
    expect(clean[0].tabs[1].title).toBe('example.org');
    expect(clean[0].tabs[1].favIconUrl).toBeUndefined();
  });

  it('throws typed StashStorageError when chrome.storage.local.set rejects with quota error', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {
            throw new Error('QUOTA_BYTES quota exceeded');
          }),
        },
      },
    });

    const sample: StashGroup[] = [
      {
        id: 'g1',
        name: '',
        createdAt: 1700000000000,
        locked: false,
        tabs: [
          {
            id: 't1',
            url: 'https://example.com/',
            title: 'Example',
            stashedAt: 1700000000000,
          },
        ],
      },
    ];

    await expect(saveStashGroups(sample)).rejects.toMatchObject({
      name: 'StashStorageError',
      code: 'quota_exceeded',
    });
    await expect(saveStashGroups(sample)).rejects.toBeInstanceOf(StashStorageError);
  });

  it('uses cache.ts fallback cleanly when chrome.storage.local is absent', async () => {
    vi.stubGlobal('chrome', undefined);
    const sample: StashGroup[] = [
      {
        id: 'g-fallback',
        name: 'Fallback',
        createdAt: 1700000000000,
        locked: false,
        tabs: [
          {
            id: 't-fb',
            url: 'https://example.com',
            title: 'Example',
            stashedAt: 1700000000000,
          },
        ],
      },
    ];
    await saveStashGroups(sample);
    const loaded = await loadStashGroups();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('Fallback');
  });
});

describe('tab-stash/stashApi restricted URLs, modes & anti-close guard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('blocks all restricted URLs including blob:, filesystem:, data:, javascript:, and control chars', () => {
    const blocked = [
      '',
      '   ',
      'chrome://settings',
      'chrome-extension://abc/panel.html',
      'chrome-untrusted://media-app/',
      'chrome-search://local-ntp/',
      'about:blank',
      'edge://flags',
      'devtools://devtools/bundled/inspector.html',
      'view-source:https://example.com',
      'javascript:alert(1)',
      'data:text/html,<h1>Hi</h1>',
      'blob:https://example.com/uuid-1',
      'BLOB:https://example.com/uuid-2',
      'filesystem:https://example.com/temporary/file.txt',
      'https://example.com/\nnewline',
    ];
    for (const url of blocked) {
      expect(isRestrictedForStash(url)).toBe(true);
      expect(normalizeStashableUrl(url)).toBeNull();
    }

    expect(isRestrictedForStash('https://example.com/docs')).toBe(false);
    expect(normalizeStashableUrl('https://example.com/docs')).toBe('https://example.com/docs');
    expect(normalizeStashableUrl('http://localhost:3000/test')).toBe('http://localhost:3000/test');
    expect(normalizeStashableUrl('file:///C:/Users/test/index.html')).toBe(
      'file:///C:/Users/test/index.html'
    );
    expect(normalizeStashableUrl('mailto:user@example.com')).toBeNull();
  });

  it('filters pinned/restricted tabs, uses pendingUrl fallback, and distinguishes all vs others mode', async () => {
    const tabs: Array<Partial<chrome.tabs.Tab>> = [
      { id: 1, windowId: 7, active: true, pinned: false, url: 'https://active.example.com', title: 'Active' },
      { id: 2, windowId: 7, active: false, pinned: true, url: 'https://pinned.example.com', title: 'Pinned' },
      { id: 3, windowId: 7, active: false, pinned: false, url: 'chrome://extensions', title: 'Extensions' },
      { id: 4, windowId: 7, active: false, pinned: false, url: 'blob:https://app.test/123', title: 'Blob' },
      { id: 5, windowId: 7, active: false, pinned: false, url: '', pendingUrl: 'https://pending.example.com/page', title: 'Loading' },
      { id: 6, windowId: 7, active: false, pinned: false, url: 'file:///tmp/notes.html', title: 'Local File' },
    ];

    expect(isTabEligibleForStash(tabs[0], 'all')).toBe(true);
    expect(isTabEligibleForStash(tabs[0], 'others')).toBe(false);
    expect(isTabEligibleForStash(tabs[1], 'all')).toBe(false);
    expect(isTabEligibleForStash(tabs[3], 'all')).toBe(false);
    expect(isTabEligibleForStash(tabs[4], 'others')).toBe(true);

    const { create, remove } = createTabsChromeMock(tabs);
    const res = await stashCurrentWindowTabs('others', { now: 1700000001000, stashMode: 'close' });

    expect(res.stashedCount).toBe(2);
    expect(res.skippedPinnedCount).toBe(1);
    expect(res.skippedRestrictedCount).toBe(2);
    expect(res.closedCount).toBe(2);
    expect(res.createdSafetyTab).toBe(false);
    expect(create).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith([5, 6]);
    expect(res.group?.tabs.map((t) => t.url)).toEqual([
      'https://pending.example.com/page',
      'file:///tmp/notes.html',
    ]);
  });

  it('creates safety tab strictly BEFORE chrome.tabs.remove when stashing empties the window', async () => {
    const tabs: Array<Partial<chrome.tabs.Tab>> = [
      { id: 10, windowId: 42, active: true, pinned: false, url: 'https://a.example.com', title: 'A' },
      { id: 11, windowId: 42, active: false, pinned: false, url: 'https://b.example.com', title: 'B' },
    ];
    const { storageMock, create, remove } = createTabsChromeMock(tabs);

    const res = await stashCurrentWindowTabs('all', { now: 1700000002000, stashMode: 'close' });

    expect(res.createdSafetyTab).toBe(true);
    expect(res.stashedCount).toBe(2);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ windowId: 42, active: true });
    expect(remove).toHaveBeenCalledWith([10, 11]);
    expect(storageMock.set.mock.invocationCallOrder[0]).toBeLessThan(
      create.mock.invocationCallOrder[0]
    );
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(
      remove.mock.invocationCallOrder[0]
    );
  });

  it('does NOT create safety tab when pinned or restricted tab remains, or when 0 eligible tabs exist', async () => {
    const { create: createWithPinned, remove: removeWithPinned } = createTabsChromeMock([
      { id: 1, windowId: 5, active: true, pinned: false, url: 'https://a.example.com', title: 'A' },
      { id: 2, windowId: 5, active: false, pinned: true, url: 'https://pinned.example.com', title: 'Pinned' },
    ]);
    const resPinned = await stashCurrentWindowTabs('all', { stashMode: 'close' });
    expect(resPinned.createdSafetyTab).toBe(false);
    expect(createWithPinned).not.toHaveBeenCalled();
    expect(removeWithPinned).toHaveBeenCalledWith([1]);

    const { storageMock, create: createNone, remove: removeNone } = createTabsChromeMock([
      { id: 3, windowId: 5, active: true, pinned: false, url: 'chrome://settings', title: 'Settings' },
      { id: 4, windowId: 5, active: false, pinned: true, url: 'https://pin.example.com', title: 'Pin' },
    ]);
    const resNone = await stashCurrentWindowTabs('all', { stashMode: 'close' });
    expect(resNone.stashedCount).toBe(0);
    expect(resNone.closedCount).toBe(0);
    expect(resNone.group).toBeNull();
    expect(storageMock.set).not.toHaveBeenCalled();
    expect(createNone).not.toHaveBeenCalled();
    expect(removeNone).not.toHaveBeenCalled();
  });

  it('aborts before tabs.create or tabs.remove if storage quota fails', async () => {
    const create = vi.fn();
    const remove = vi.fn();
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {
            throw new Error('QUOTA_BYTES limit reached');
          }),
        },
      },
      tabs: {
        query: vi.fn(async () => [
          { id: 1, windowId: 1, active: true, pinned: false, url: 'https://a.example.com', title: 'A' },
        ]),
        create,
        remove,
      },
    });

    await expect(stashCurrentWindowTabs('all', { stashMode: 'close' })).rejects.toBeInstanceOf(StashStorageError);
    expect(create).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('tab-stash/stashApi group CRUD, lock invariant, restore, search & dedupe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const baseGroups: StashGroup[] = [
    {
      id: 'g-unlocked',
      name: '',
      createdAt: 1700000000000,
      locked: false,
      tabs: [
        { id: 't1', url: 'https://react.dev/learn', title: 'React Learn', stashedAt: 1700000000000 },
        { id: 't2', url: 'https://vitest.dev/guide/', title: 'Vitest Guide', stashedAt: 1700000000000 },
      ],
    },
    {
      id: 'g-locked',
      name: 'Pinned Research',
      createdAt: 1700000001000,
      locked: true,
      tabs: [
        { id: 't3', url: 'https://developer.chrome.com/docs', title: 'Chrome Docs', stashedAt: 1700000001000 },
      ],
    },
  ];

  it('renames group (ignoring blank), toggles lock, and enforces lock protection on delete', async () => {
    const { storageMock } = createTabsChromeMock([], {
      [TAB_STASH_GROUPS_STORAGE_KEY]: baseGroups,
    });

    // Blank rename ignored
    const afterBlank = await renameStashGroup('g-unlocked', '   ');
    expect(afterBlank[0].name).toBe('');

    const afterRename = await renameStashGroup('g-unlocked', '  Frontend Refs  ');
    expect(afterRename[0].name).toBe('Frontend Refs');

    // Locked group blocks deleteStashGroup and deleteStashItem
    const setCallsBeforeLockDelete = storageMock.set.mock.calls.length;
    const delLockedGroup = await deleteStashGroup('g-locked');
    expect(delLockedGroup.deleted).toBe(false);
    expect(delLockedGroup.reason).toBe('locked');

    const delLockedItem = await deleteStashItem('g-locked', 't3');
    expect(delLockedItem.deleted).toBe(false);
    expect(delLockedItem.reason).toBe('locked');
    expect(storageMock.set).toHaveBeenCalledTimes(setCallsBeforeLockDelete);

    // Unlock allows delete; deleting last item removes empty unlocked group
    const afterUnlock = await toggleStashGroupLock('g-locked');
    expect(afterUnlock.find((g) => g.id === 'g-locked')?.locked).toBe(false);

    const delItemRes = await deleteStashItem('g-locked', 't3');
    expect(delItemRes.deleted).toBe(true);
    expect(delItemRes.groups.find((g) => g.id === 'g-locked')).toBeUndefined();

    const delGroupRes = await deleteStashGroup('g-unlocked');
    expect(delGroupRes.deleted).toBe(true);
    expect(delGroupRes.groups).toHaveLength(0);
  });

  it('restores single & whole group respecting removeOnRestore and locked group invariant', async () => {
    const { create } = createTabsChromeMock([], {
      [TAB_STASH_GROUPS_STORAGE_KEY]: baseGroups,
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true },
    });

    // Restore from locked group when removeOnRestore is true -> keeps item and group
    const lockedItemRes = await restoreStashItem('g-locked', 't3', true);
    expect(lockedItemRes.restoredCount).toBe(1);
    expect(lockedItemRes.keptInStash).toBe(true);
    expect(lockedItemRes.groups.find((g) => g.id === 'g-locked')?.tabs).toHaveLength(1);
    expect(create).toHaveBeenLastCalledWith({
      url: 'https://developer.chrome.com/docs',
      active: true,
    });

    const lockedGroupRes = await restoreStashGroup('g-locked', true);
    expect(lockedGroupRes.restoredCount).toBe(1);
    expect(lockedGroupRes.keptInStash).toBe(true);
    expect(lockedGroupRes.groups.find((g) => g.id === 'g-locked')).toBeDefined();

    // Restore from unlocked group with removeOnRestore=false -> keeps item
    const keepRes = await restoreStashItem('g-unlocked', 't1', false);
    expect(keepRes.keptInStash).toBe(true);
    expect(keepRes.groups.find((g) => g.id === 'g-unlocked')?.tabs).toHaveLength(2);

    // Restore from unlocked group with removeOnRestore=true -> removes item, then whole group
    const removeOneRes = await restoreStashItem('g-unlocked', 't1', true);
    expect(removeOneRes.keptInStash).toBe(false);
    expect(removeOneRes.groups.find((g) => g.id === 'g-unlocked')?.tabs).toHaveLength(1);

    const removeGroupRes = await restoreStashGroup('g-unlocked', true);
    expect(removeGroupRes.restoredCount).toBe(1);
    expect(removeGroupRes.keptInStash).toBe(false);
    expect(removeGroupRes.groups.find((g) => g.id === 'g-unlocked')).toBeUndefined();
    expect(create).toHaveBeenLastCalledWith({
      url: 'https://vitest.dev/guide/',
      active: false,
    });
  });

  it('filters groups case-insensitively by group name, item title, and item URL', () => {
    expect(filterStashGroups(baseGroups, '')).toHaveLength(2);
    expect(filterStashGroups(baseGroups, 'pinned research')).toHaveLength(1);
    expect(filterStashGroups(baseGroups, 'pinned research')[0].id).toBe('g-locked');

    const byUrl = filterStashGroups(baseGroups, 'VITEST.DEV');
    expect(byUrl).toHaveLength(1);
    expect(byUrl[0].tabs).toHaveLength(1);
    expect(byUrl[0].tabs[0].id).toBe('t2');

    expect(filterStashGroups(baseGroups, 'nonexistent-keyword')).toEqual([]);
  });

  it('normalizes URL keys and toggles intra-batch + cross-group dedupe cleanly', async () => {
    expect(normalizeStashUrlKey('https://Example.COM:443/docs/?a=1#sec')).toBe(
      normalizeStashUrlKey('https://example.com/docs?a=1#sec')
    );
    expect(normalizeStashUrlKey('https://example.com/#/a')).not.toBe(
      normalizeStashUrlKey('https://example.com/#/b')
    );

    const { create, remove } = createTabsChromeMock(
      [
        { id: 1, windowId: 1, active: true, pinned: false, url: 'https://Example.COM:443/docs/', title: 'Docs 1' },
        { id: 2, windowId: 1, active: false, pinned: false, url: 'https://example.com/docs', title: 'Docs Dup' },
        { id: 3, windowId: 1, active: false, pinned: false, url: 'https://react.dev/learn', title: 'Already Saved' },
      ],
      {
        [TAB_STASH_GROUPS_STORAGE_KEY]: baseGroups,
        [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true },
      }
    );

    const dedupedRes = await stashCurrentWindowTabs('all', { now: 1700000005000, stashMode: 'close' });
    expect(dedupedRes.stashedCount).toBe(1);
    expect(dedupedRes.skippedDuplicateCount).toBe(2);
    expect(dedupedRes.closedCount).toBe(3);
    expect(dedupedRes.createdSafetyTab).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith([1, 2, 3]);

    // When ALL eligible tabs are already in storage under dedupe=true, do not create empty group
    const { storageMock: allDupStorage, create: createAllDup, remove: removeAllDup } =
      createTabsChromeMock(
        [
          { id: 21, windowId: 2, active: true, pinned: false, url: 'https://react.dev/learn/', title: 'React' },
        ],
        {
          [TAB_STASH_GROUPS_STORAGE_KEY]: baseGroups,
          [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true },
        }
      );

    const allDupRes = await stashCurrentWindowTabs('all', { stashMode: 'close' });
    expect(allDupRes.group).toBeNull();
    expect(allDupRes.stashedCount).toBe(0);
    expect(allDupRes.skippedDuplicateCount).toBe(1);
    expect(allDupRes.closedCount).toBe(1);
    expect(allDupRes.createdSafetyTab).toBe(true);
    expect(allDupStorage.set).not.toHaveBeenCalled();
    expect(createAllDup).toHaveBeenCalledTimes(1);
    expect(removeAllDup).toHaveBeenCalledWith([21]);

    // With dedupe=false, duplicates are preserved
    createTabsChromeMock(
      [
        { id: 31, windowId: 3, active: true, pinned: false, url: 'https://example.com/dup', title: 'Dup A' },
        { id: 32, windowId: 3, active: false, pinned: false, url: 'https://example.com/dup', title: 'Dup B' },
      ],
      {
        [TAB_STASH_GROUPS_STORAGE_KEY]: [],
        [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: false },
      }
    );
    const noDedupeRes = await stashCurrentWindowTabs('all', { stashMode: 'close' });
    expect(noDedupeRes.stashedCount).toBe(2);
    expect(noDedupeRes.skippedDuplicateCount).toBe(0);
  });
});

describe('tab-stash/stashApi OneTab text & JSON export/import', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips OneTab text format with multiple groups, pipes in titles, bare URLs, and skips restricted lines', async () => {
    const sampleGroups: StashGroup[] = [
      {
        id: 'g1',
        name: 'First',
        createdAt: 1700000000000,
        locked: false,
        tabs: [
          { id: 'i1', url: 'https://a.example.com', title: 'Alpha | Docs', stashedAt: 1700000000000 },
          { id: 'i2', url: 'https://b.example.com/path', title: 'Beta', stashedAt: 1700000000000 },
        ],
      },
      {
        id: 'g2',
        name: 'Second',
        createdAt: 1700000001000,
        locked: false,
        tabs: [
          { id: 'i3', url: 'https://c.example.com', title: 'Gamma', stashedAt: 1700000001000 },
        ],
      },
    ];

    const exported = exportStashAsOneTabText(sampleGroups);
    expect(exported).toBe(
      [
        'https://a.example.com | Alpha | Docs',
        'https://b.example.com/path | Beta',
        '',
        'https://c.example.com | Gamma',
      ].join('\n')
    );

    const parsed = parseStashImportPayload(
      `${exported}\nhttps://bare.example.com/home\njavascript:alert(1) | Bad\nchrome://settings | Sys\nblob:https://x.test/1 | Blob`,
      [],
      true,
      1700000005000
    );

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.newGroups).toHaveLength(2);
      expect(parsed.addedTabs).toBe(4);
      expect(parsed.skippedInvalid).toBe(3);
      expect(parsed.newGroups[0].tabs[0].title).toBe('Alpha | Docs');
      expect(parsed.newGroups[1].tabs[1].title).toBe('bare.example.com');
    }

    const emptyErr = parseStashImportPayload('   ', [], true);
    expect(emptyErr.ok).toBe(false);
    if (!emptyErr.ok) {
      expect(emptyErr.errorCode).toBe('empty_input');
      expect(emptyErr.messageZh).toBeTruthy();
      expect(emptyErr.messageEn).toBeTruthy();
    }

    const invalidOnlyErr = parseStashImportPayload('chrome://settings\nnot-a-url', [], true);
    expect(invalidOnlyErr.ok).toBe(false);
    if (!invalidOnlyErr.ok) {
      expect(invalidOnlyErr.errorCode).toBe('no_valid_items');
    }
  });

  it('handles OneTab lines with spaces before pipe cleanly without encoding title into URL (GAP-8d)', () => {
    const parsed = parseStashImportPayload(
      'https://example.com/my page | My Title',
      [],
      true,
      1700000000000
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.newGroups[0].tabs[0].title).toBe('My Title');
      expect(parsed.newGroups[0].tabs[0].url).toBe('https://example.com/my%20page');
    }
  });

  it('round-trips JSON export/import, handles bare arrays & ID collisions, and rejects malformed JSON/schemas', async () => {
    const existing: StashGroup[] = [
      {
        id: 'grp-existing',
        name: 'Existing',
        createdAt: 1700000000000,
        locked: true,
        tabs: [
          { id: 'tab-existing', url: 'https://existing.example.com', title: 'Existing', stashedAt: 1700000000000 },
        ],
      },
    ];

    const toExport: StashGroup[] = [
      {
        id: 'grp-existing', // collides with existing
        name: 'Imported Custom',
        createdAt: 1700000010000,
        locked: true,
        tabs: [
          { id: 'tab-existing', url: 'https://new.example.com', title: 'New Site', stashedAt: 1700000010000 },
          { id: 'tab-bad', url: 'filesystem:https://bad.test/a', title: 'Bad FS', stashedAt: 1700000010000 },
        ],
      },
    ];

    const jsonStr = exportStashAsJson(toExport, 1700000020000);
    createTabsChromeMock([], {
      [TAB_STASH_GROUPS_STORAGE_KEY]: existing,
      [TAB_STASH_PREFS_STORAGE_KEY]: DEFAULT_TAB_STASH_PREFS,
    });

    const importRes = await importStashPayload(jsonStr);
    expect(importRes.ok).toBe(true);
    if (importRes.ok) {
      expect(importRes.addedGroups).toBe(1);
      expect(importRes.addedTabs).toBe(1);
      expect(importRes.skippedInvalid).toBe(1);
      expect(importRes.groups).toHaveLength(2);
      expect(importRes.groups[0].name).toBe('Imported Custom');
      expect(importRes.groups[0].locked).toBe(true);
      expect(importRes.groups[0].id).not.toBe('grp-existing');
      expect(importRes.groups[0].tabs[0].id).not.toBe('tab-existing');
    }

    // Bare StashGroup[] compatibility
    const bareRes = parseStashImportPayload(
      JSON.stringify([
        {
          id: 'fresh-id',
          name: 'Bare Array Group',
          createdAt: 1700000030000,
          locked: false,
          tabs: [{ id: 'fresh-tab', url: 'https://bare-json.example.com', title: 'Bare JSON' }],
        },
      ]),
      existing,
      true
    );
    expect(bareRes.ok).toBe(true);
    if (bareRes.ok) {
      expect(bareRes.newGroups[0].id).toBe('fresh-id');
    }

    const badJson = parseStashImportPayload('{ invalid json', existing, true);
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.errorCode).toBe('invalid_json');

    const wrongVersion = parseStashImportPayload(
      JSON.stringify({ version: 99, groups: [] }),
      existing,
      true
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.errorCode).toBe('invalid_schema');

    const badSchema = parseStashImportPayload(
      JSON.stringify({ hello: 'world' }),
      existing,
      true
    );
    expect(badSchema.ok).toBe(false);
    if (!badSchema.ok) expect(badSchema.errorCode).toBe('invalid_schema');
  });

  it('formats stash group timestamps cleanly in zh and en', () => {
    expect(formatStashGroupDate(0, 'zh')).toBe('未知时间');
    expect(formatStashGroupDate(-1, 'en')).toBe('Unknown time');
    expect(formatStashGroupDate(1700000000000, 'en')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});

describe('tab-stash/TabStashView SSR & permission gate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders BrowserToolsPermissionCard with featureFocus="stash" when ungranted and never calls chrome.tabs', () => {
    const tabsQuery = vi.fn();
    vi.stubGlobal('chrome', {
      tabs: { query: tabsQuery },
    });

    const zhHtml = renderToStaticMarkup(
      React.createElement(TabStashView, {
        lang: 'zh',
        isActive: true,
        initialPermState: {
          checked: true,
          tabs: false,
          tabGroups: false,
          granted: false,
          error: '未授予权限',
        },
      })
    );
    expect(zhHtml).toContain('data-testid="browser-tools-permission-card"');
    expect(zhHtml).toContain('data-testid="browser-tools-grant-btn"');
    expect(zhHtml).toContain('data-testid="browser-tools-permission-error"');
    expect(zhHtml).toContain('标签收纳箱');
    expect(zhHtml).not.toContain('data-testid="tab-stash-view"');

    const enHtml = renderToStaticMarkup(
      React.createElement(TabStashView, {
        lang: 'en',
        isActive: true,
        initialPermState: {
          checked: true,
          tabs: false,
          tabGroups: false,
          granted: false,
          error: null,
        },
      })
    );
    expect(enHtml).toContain('Connect permissions for Tab Stash');
    expect(enHtml).not.toContain('data-testid="browser-tools-permission-error"');
    expect(tabsQuery).not.toHaveBeenCalled();
  });

  it('renders full TabStashView with all required data-testids, pb-14 clearance, and group controls when granted', () => {
    const sampleGroups: StashGroup[] = [
      {
        id: 'grp-1',
        name: 'Morning Tabs',
        createdAt: 1700000000000,
        locked: true,
        tabs: [
          {
            id: 'tab-1',
            url: 'https://github.com/trending',
            title: 'Trending',
            stashedAt: 1700000000000,
          },
        ],
      },
    ];

    for (const lang of ['zh', 'en'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(TabStashView, {
          lang,
          isActive: true,
          initialPermState: {
            checked: true,
            tabs: true,
            tabGroups: true,
            granted: true,
            error: null,
          },
          initialGroups: sampleGroups,
          initialPrefs: { removeOnRestore: true, dedupeOnStash: true, stashMode: 'close' },
        })
      );

      expect(html).toContain('data-testid="tab-stash-view"');
      expect(html).toContain('data-testid="stash-all-btn"');
      expect(html).toContain('data-testid="stash-others-btn"');
      expect(html).toContain('data-testid="stash-restore-all-btn"');
      expect(html).toContain('data-testid="stash-search-input"');
      expect(html).toContain('data-testid="stash-dedupe-toggle"');
      expect(html).toContain('data-testid="stash-restore-policy-toggle"');
      expect(html).toContain('data-testid="stash-export-text-btn"');
      expect(html).toContain('data-testid="stash-export-json-btn"');
      expect(html).toContain('data-testid="stash-import-btn"');
      expect(html).toContain('data-testid="stash-open-tabs-section"');
      expect(html).toContain('data-testid="stash-open-tabs-toggle"');
      expect(html).toContain('data-testid="stash-multiselect-toggle"');
      expect(html).not.toContain('data-testid="stash-selected-open-btn"');
      expect(html).not.toContain('data-testid="stash-item-checkbox-tab-1"');
      expect(html).toContain('data-testid="stash-group-grp-1"');
      expect(html).toContain('data-testid="stash-group-toggle-grp-1"');
      expect(html).toContain('data-testid="stash-group-locked-badge-grp-1"');
      expect(html).toContain('data-testid="stash-group-delete-grp-1"');
      expect(html).toContain('data-testid="stash-item-tab-1"');
      expect(html).toContain('data-testid="stash-item-restore-tab-1"');
      expect(html).toContain('data-testid="stash-item-bookmark-tab-1"');
      expect(html).not.toContain('data-testid="stash-item-delete-tab-1"'); // locked hides item delete
      expect(html).toContain('pb-14');
      expect(html).toContain('Morning Tabs');
    }

    const openTabsFixture: OpenStashableTab[] = [
      { id: 11, windowId: 1, url: 'https://linux.do/', title: 'LINUX DO', active: true },
      { id: 12, windowId: 1, url: 'https://github.com/', title: 'GitHub', active: false },
    ];
    const withOpenHtml = renderToStaticMarkup(
      React.createElement(TabStashView, {
        lang: 'zh',
        isActive: true,
        initialPermState: {
          checked: true,
          tabs: true,
          tabGroups: true,
          granted: true,
          error: null,
        },
        initialGroups: sampleGroups,
        initialOpenTabs: openTabsFixture,
        initialPrefs: { removeOnRestore: true, dedupeOnStash: true, stashMode: 'close' },
      })
    );
    expect(withOpenHtml).toContain('data-testid="stash-open-tab-11"');
    expect(withOpenHtml).not.toContain('data-testid="stash-open-tab-checkbox-12"');
    expect(withOpenHtml).toContain('LINUX DO');
    expect(withOpenHtml).toContain('GitHub');
  });

  it('lists stashable open tabs, stashes selected subset with safety-tab guard, and restores selected group items', async () => {
    const mock = createTabsChromeMock(
      [
        { id: 1, windowId: 1, active: true, pinned: false, url: 'https://a.example.com/', title: 'Tab A' },
        { id: 2, windowId: 1, active: false, pinned: false, url: 'https://b.example.com/', title: 'Tab B' },
        { id: 3, windowId: 1, active: false, pinned: true, url: 'https://pinned.example.com/', title: 'Pinned' },
        { id: 4, windowId: 1, active: false, pinned: false, url: 'chrome://settings/', title: 'Settings' },
      ],
      { [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: false } }
    );

    const openList = await listStashableCurrentWindowTabs();
    expect(openList.map((t) => t.id)).toEqual([1, 2]);
    expect(openList[0].active).toBe(true);

    // Selecting subset [2] leaves tab 1 open (no safety tab needed)
    const subRes = await stashSelectedTabs([2], { now: 1700000100000, stashMode: 'close' });
    expect(subRes.stashedCount).toBe(1);
    expect(subRes.closedCount).toBe(1);
    expect(subRes.createdSafetyTab).toBe(false);
    expect(mock.remove).toHaveBeenCalledWith([2]);

    // Test multi-item restore inside a group (both keep and remove modes)
    const seeded: StashGroup[] = [
      {
        id: 'grp-multi',
        name: 'Batch',
        createdAt: 1700000200000,
        locked: false,
        tabs: [
          { id: 'm1', url: 'https://one.dev/', title: 'One', stashedAt: 1700000200000 },
          { id: 'm2', url: 'https://two.dev/', title: 'Two', stashedAt: 1700000200000 },
          { id: 'm3', url: 'https://three.dev/', title: 'Three', stashedAt: 1700000200000 },
        ],
      },
    ];
    await saveStashGroups(seeded);
    mock.create.mockClear();

    // Keep-copy partial restore
    const keepPartial = await restoreStashItems('grp-multi', ['m1', 'm3'], false);
    expect(keepPartial.restoredCount).toBe(2);
    expect(keepPartial.keptInStash).toBe(true);
    expect(keepPartial.groups[0].tabs).toHaveLength(3);
    expect(mock.create.mock.calls.map((c) => c[0].url)).toEqual([
      'https://one.dev/',
      'https://three.dev/',
    ]);

    // Remove-on-restore partial restore leaves only 'm2'
    mock.create.mockClear();
    const removePartial = await restoreStashItems('grp-multi', ['m1', 'm3'], true);
    expect(removePartial.restoredCount).toBe(2);
    expect(removePartial.keptInStash).toBe(false);
    expect(removePartial.groups[0].tabs.map((t) => t.id)).toEqual(['m2']);

    // Restoring final remaining item removes the empty group
    const removeFinal = await restoreStashItems('grp-multi', ['m2'], true);
    expect(removeFinal.restoredCount).toBe(1);
    expect(removeFinal.groups).toEqual([]);
  });

  it('restores all stashed groups in one click while keeping locked groups protected', async () => {
    const seedGroups: StashGroup[] = [
      {
        id: 'g-unlocked',
        name: 'Unlocked',
        createdAt: 1700000000000,
        locked: false,
        tabs: [
          { id: 'u-1', url: 'https://one.example.com/', title: 'One', stashedAt: 1700000000000 },
          { id: 'u-2', url: 'https://two.example.com/', title: 'Two', stashedAt: 1700000000000 },
        ],
      },
      {
        id: 'g-locked',
        name: 'Locked',
        createdAt: 1700000001000,
        locked: true,
        tabs: [
          { id: 'l-1', url: 'https://locked.example.com/', title: 'Locked', stashedAt: 1700000001000 },
        ],
      },
    ];
    const mock = createTabsChromeMock([], {
      [TAB_STASH_GROUPS_STORAGE_KEY]: seedGroups,
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true },
    });

    const keepRes = await restoreAllStashGroups(false);
    expect(keepRes.restoredCount).toBe(3);
    expect(keepRes.keptInStash).toBe(true);
    expect(keepRes.groups.length).toBe(2);

    const removeRes = await restoreAllStashGroups(true);
    expect(removeRes.restoredCount).toBe(3);
    expect(removeRes.keptInStash).toBe(false);
    expect(removeRes.keptLockedGroups).toBe(1);
    expect(removeRes.groups.map((g) => g.id)).toEqual(['g-locked']);
    expect(mock.create).toHaveBeenCalledTimes(6);
  });
});

describe('tab-stash/hibernate keep-session & drop ops', () => {
  beforeEach(async () => {
    await storageRemove(TAB_STASH_GROUPS_STORAGE_KEY);
    await storageRemove(TAB_STASH_PREFS_STORAGE_KEY);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stashes in hibernate mode with collapsed tab group, tracks discard()-replaced tabId, wakes in-place, and deletes without closing (Strategy A)', async () => {
    const storageMock = createChromeStorageMock({
      [TAB_STASH_PREFS_STORAGE_KEY]: {
        removeOnRestore: true,
        dedupeOnStash: true,
        stashMode: 'hibernate',
      },
    });
    const liveUrlById = new Map<number, string>([
      [101, 'https://app.example.com/inbox'],
      [102, 'https://docs.example.com/'],
      [103, 'https://keep.example.com/'],
    ]);
    const remove = vi.fn(async (ids: number | number[]) => {
      for (const id of Array.isArray(ids) ? ids : [ids]) liveUrlById.delete(id);
    });
    const create = vi.fn(async (props: chrome.tabs.CreateProperties) => ({
      id: 999,
      windowId: props.windowId ?? 1,
      active: Boolean(props.active),
      url: props.url ?? 'chrome://newtab/',
    }));
    const group = vi.fn(async () => 55);
    const ungroup = vi.fn(async () => undefined);
    const update = vi.fn(async () => ({}));
    const get = vi.fn(async (tabId: number) => {
      const url = liveUrlById.get(tabId);
      if (!url) throw new Error('No tab with id');
      return { id: tabId, windowId: 1, url, discarded: true };
    });
    const discard = vi.fn(async (oldId: number) => {
      const replacedId = oldId + 1000;
      const prevUrl = liveUrlById.get(oldId) ?? 'https://live.example.com/';
      liveUrlById.delete(oldId);
      liveUrlById.set(replacedId, prevUrl);
      return { id: replacedId, discarded: true };
    });
    const tabGroupsUpdate = vi.fn(async () => ({ id: 55, collapsed: true }));

    vi.stubGlobal('chrome', {
      storage: { local: { get: storageMock.get, set: storageMock.set } },
      tabs: {
        query: vi.fn(async () => [
          { id: 101, windowId: 1, active: true, pinned: false, url: 'https://app.example.com/inbox', title: 'Inbox' },
          { id: 102, windowId: 1, active: false, pinned: false, url: 'https://docs.example.com/', title: 'Docs' },
          { id: 103, windowId: 1, active: false, pinned: false, url: 'https://keep.example.com/', title: 'Keep' },
        ]),
        create,
        remove,
        group,
        ungroup,
        update,
        get,
        discard,
      },
      tabGroups: { update: tabGroupsUpdate },
    });

    const res = await stashSelectedTabs([101, 102], { stashMode: 'hibernate', now: 1700000100000 });
    expect(res.stashedCount).toBe(2);
    expect(res.hibernatedCount).toBe(2);
    expect(res.closedCount).toBe(0);
    expect(res.chromeGroupId).toBe(55);
    expect(remove).not.toHaveBeenCalled();
    expect(group).toHaveBeenCalledWith({ tabIds: [101, 102], createProperties: { windowId: 1 } });
    expect(tabGroupsUpdate).toHaveBeenCalledWith(55, expect.objectContaining({ collapsed: true }));

    const savedGroup = res.group!;
    expect(savedGroup.hibernated).toBe(true);
    expect(savedGroup.chromeGroupId).toBe(55);
    expect(savedGroup.tabs.map((t) => [t.liveTabId, t.hibernated])).toEqual([
      [1101, true],
      [1102, true],
    ]);

    // Wake first hibernated item in-place (calls chrome.tabs.update with replaced ID, not tabs.create)
    const item1 = savedGroup.tabs[0];
    const wakeRes = await restoreStashItem(savedGroup.id, item1.id, true);
    expect(wakeRes.restoredCount).toBe(1);
    expect(create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(1101, { active: true });
    expect(ungroup).toHaveBeenCalledWith(1101);

    // Strategy A delete on remaining hibernated item: ungroups live tab, NEVER closes browser tab
    const item2 = wakeRes.groups[0].tabs[0];
    const delRes = await deleteStashItem(savedGroup.id, item2.id);
    expect(delRes.deleted).toBe(true);
    expect(delRes.groups).toEqual([]);
    expect(ungroup).toHaveBeenCalledWith([1102]);
    expect(remove).not.toHaveBeenCalled();

    // Closed-tab fallback when reconciling or restoring stale liveTabId
    await saveStashGroups([
      {
        id: 'grp-stale',
        name: 'Stale',
        createdAt: 1700000200000,
        locked: false,
        hibernated: true,
        chromeGroupId: 55,
        tabs: [
          {
            id: 't-gone',
            url: 'https://gone.example.com/',
            title: 'Gone',
            stashedAt: 1700000200000,
            liveTabId: 99999,
            hibernated: true,
          },
        ],
      },
    ]);
    const reconciled = await reconcileHibernatedGroups();
    expect(reconciled.changed).toBe(true);
    expect(reconciled.groups[0].hibernated).toBeFalsy();
    expect(reconciled.groups[0].tabs[0].liveTabId).toBeUndefined();
    const fallbackRestore = await restoreStashItem('grp-stale', 't-gone', true);
    expect(fallbackRestore.restoredCount).toBe(1);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('stashes dropped items into new or existing unlocked groups, rejects locked groups, and respects dedupe', async () => {
    const storageMock = createChromeStorageMock({
      [TAB_STASH_GROUPS_STORAGE_KEY]: [
        {
          id: 'grp-locked',
          name: 'Locked',
          createdAt: 1700000000000,
          locked: true,
          tabs: [
            { id: 't-existing', url: 'https://existing.example.com/', title: 'Existing', stashedAt: 1700000000000 },
          ],
        },
        {
          id: 'grp-open',
          name: 'Reading',
          createdAt: 1700000001000,
          locked: false,
          tabs: [
            { id: 't-read', url: 'https://read.example.com/', title: 'Read', stashedAt: 1700000001000 },
          ],
        },
      ],
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: true, stashMode: 'close' },
    });
    const remove = vi.fn(async () => undefined);
    vi.stubGlobal('chrome', {
      storage: { local: { get: storageMock.get, set: storageMock.set } },
      tabs: {
        query: vi.fn(async () => [
          { id: 301, windowId: 1, active: false, pinned: false, url: 'https://fresh.example.com/', title: 'Fresh Live' },
          { id: 302, windowId: 1, active: true, pinned: false, url: 'https://stay.example.com/', title: 'Stay' },
        ]),
        create: vi.fn(async () => ({ id: 400 })),
        remove,
      },
    });

    const lockedRes = await stashDroppedItems(
      [{ url: 'https://fresh.example.com/', title: 'Fresh', source: 'external_url' }],
      { targetGroupId: 'grp-locked' }
    );
    expect(lockedRes.ok).toBe(false);
    expect(lockedRes.reason).toBe('locked');

    // Dedupe skips existing URL; fresh live tab matched + closed in 'close' mode inside target unlocked group
    const appendRes = await stashDroppedItems(
      [
        { url: 'https://existing.example.com/', title: 'Dup', source: 'external_url' },
        { url: 'https://fresh.example.com/', title: 'Fresh', source: 'external_url' },
      ],
      { targetGroupId: 'grp-open', stashMode: 'close' }
    );
    expect(appendRes.ok).toBe(true);
    expect(appendRes.addedCount).toBe(1);
    expect(appendRes.skippedDuplicateCount).toBe(1);
    expect(appendRes.closedCount).toBe(1);
    expect(remove).toHaveBeenCalledWith([301]);
    expect(appendRes.group?.tabs.length).toBe(2);
  });

  it('prevents self-group duplication, moves unlocked stashed items cleanly, blocks already-hibernated re-stash even with dedupe off, and renders renamed button copy', async () => {
    const storageMock = createChromeStorageMock({
      [TAB_STASH_GROUPS_STORAGE_KEY]: [
        {
          id: 'grp-hib',
          name: 'Hibernated',
          createdAt: 1700000000000,
          locked: false,
          hibernated: true,
          chromeGroupId: 77,
          tabs: [
            {
              id: 't-hib-1',
              url: 'https://qiniu.example.com/1',
              title: 'Qiniu 1',
              stashedAt: 1700000000000,
              liveTabId: 501,
              hibernated: true,
            },
            {
              id: 't-hib-2',
              url: 'https://qiniu.example.com/2',
              title: 'Qiniu 2',
              stashedAt: 1700000000000,
              liveTabId: 502,
              hibernated: true,
            },
          ],
        },
        {
          id: 'grp-dest',
          name: 'Dest',
          createdAt: 1700000001000,
          locked: false,
          tabs: [
            { id: 't-dest-1', url: 'https://dest.example.com/', title: 'Dest', stashedAt: 1700000001000 },
          ],
        },
      ],
      [TAB_STASH_PREFS_STORAGE_KEY]: { removeOnRestore: true, dedupeOnStash: false, stashMode: 'hibernate' },
    });
    const remove = vi.fn(async () => undefined);
    const discard = vi.fn(async (id: number) => ({ id, discarded: true }));
    const group = vi.fn(async () => 88);
    vi.stubGlobal('chrome', {
      storage: { local: { get: storageMock.get, set: storageMock.set } },
      tabs: {
        query: vi.fn(async () => [
          { id: 501, windowId: 1, active: false, pinned: false, url: 'https://qiniu.example.com/1', title: 'Qiniu 1' },
          { id: 503, windowId: 1, active: true, pinned: false, url: 'https://active.example.com/', title: 'Active' },
        ]),
        create: vi.fn(async () => ({ id: 900 })),
        remove,
        discard,
        group,
      },
      tabGroups: { update: vi.fn(async () => ({})) },
    });

    // 1. Open tabs list excludes already-hibernated liveTabId 501
    const openTabs = await listStashableCurrentWindowTabs();
    expect(openTabs.map((t) => t.id)).toEqual([503]);

    // 2. Re-stashing non-active tabs when dedupe=false skips already-hibernated tab 501 instead of duplicating infinitely
    // With tab 503 active and 501 already hibernated, stashOthers creates 0 duplicates
    const restashOthers = await stashCurrentWindowTabs('others', { dedupe: false, stashMode: 'hibernate' });
    expect(restashOthers.stashedCount).toBe(0);

    // Also dropping open_tab with liveTabId=501 when dedupe=false skips it
    const redropHib = await stashDroppedItems(
      [{ url: 'https://qiniu.example.com/1', title: 'Qiniu 1', tabId: 501, source: 'open_tab' }],
      { dedupe: false, stashMode: 'hibernate' }
    );
    expect(redropHib.ok).toBe(false);
    expect(redropHib.skippedDuplicateCount).toBe(1);

    // 3. Dropping a stashed item onto its OWN group is a no-op even with dedupe=false
    const selfDrop = await stashDroppedItems(
      [
        {
          url: 'https://qiniu.example.com/1',
          title: 'Qiniu 1',
          tabId: 501,
          source: 'stashed_item',
          stashGroupId: 'grp-hib',
          stashItemId: 't-hib-1',
        },
      ],
      { targetGroupId: 'grp-hib', dedupe: false }
    );
    expect(selfDrop.ok).toBe(false);
    expect(selfDrop.reason).toBe('empty');

    // 4. Moving a stashed item from grp-hib into grp-dest works even with dedupe=true & preserves hibernated liveTabId
    const moveToDest = await stashDroppedItems(
      [
        {
          url: 'https://qiniu.example.com/1',
          title: 'Qiniu 1',
          tabId: 501,
          source: 'stashed_item',
          stashGroupId: 'grp-hib',
          stashItemId: 't-hib-1',
        },
      ],
      { targetGroupId: 'grp-dest', dedupe: true }
    );
    expect(moveToDest.ok).toBe(true);
    expect(moveToDest.groups.find((g) => g.id === 'grp-hib')?.tabs.map((t) => t.id)).toEqual(['t-hib-2']);
    expect(moveToDest.groups.find((g) => g.id === 'grp-dest')?.tabs.map((t) => t.id)).toEqual([
      't-dest-1',
      't-hib-1',
    ]);
    expect(moveToDest.groups.find((g) => g.id === 'grp-dest')?.hibernated).toBe(true);
    expect(remove).not.toHaveBeenCalled();
    expect(discard).not.toHaveBeenCalled();

    // 5. Moving last item from grp-hib into a new group removes now-empty grp-hib cleanly
    const moveLastToNew = await stashDroppedItems(
      [
        {
          url: 'https://qiniu.example.com/2',
          title: 'Qiniu 2',
          tabId: 502,
          source: 'stashed_item',
          stashGroupId: 'grp-hib',
          stashItemId: 't-hib-2',
        },
      ],
      { dedupe: true }
    );
    expect(moveLastToNew.ok).toBe(true);
    expect(moveLastToNew.groups.find((g) => g.id === 'grp-hib')).toBeUndefined();

    // 6. Renamed zh button copy
    const zhHtml = renderToStaticMarkup(
      React.createElement(TabStashView, {
        lang: 'zh',
        isActive: true,
        initialPermState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
        initialGroups: [],
        initialPrefs: { removeOnRestore: true, dedupeOnStash: true, stashMode: 'close' },
      })
    );
    expect(zhHtml).toContain('收纳除当前页');
    expect(zhHtml).not.toContain('收纳非活跃');
    expect(zhHtml).toContain('保态休眠: 关');
    expect(zhHtml).not.toContain('data-testid="stash-hibernate-mode-banner"');

    const hibHtml = renderToStaticMarkup(
      React.createElement(TabStashView, {
        lang: 'zh',
        isActive: true,
        initialPermState: { checked: true, tabs: true, tabGroups: true, granted: true, error: null },
        initialGroups: [],
        initialPrefs: { removeOnRestore: true, dedupeOnStash: true, stashMode: 'hibernate' },
      })
    );
    expect(hibHtml).toContain('保态休眠: 开');
    expect(hibHtml).toContain('data-testid="stash-hibernate-mode-banner"');
    expect(hibHtml).toContain('松手新建保态休眠分组');
  });

  it('reuses unified hibernate group, consolidates legacy 📦 groups, archives whole user Chrome groups, and converts to cold stash', async () => {
    const storageMock = createChromeStorageMock();
    const tabGroupsUpdate = vi.fn(async () => ({}));
    const tabsGroup = vi.fn(async (opts: { groupId?: number }) => opts.groupId ?? 701);
    const tabsRemove = vi.fn(async () => undefined);
    const tabsCreate = vi.fn(async () => ({ id: 999 }));
    const tabsDiscard = vi.fn(async (id: number) => ({ id, discarded: true }));

    // 1. hibernateTabsInBrowser reuses existing legacy 📦 12-05 group & normalizes title
    vi.stubGlobal('chrome', {
      storage: { local: { get: storageMock.get, set: storageMock.set } },
      tabs: {
        query: vi.fn(async () => [
          { id: 801, windowId: 1, active: false, pinned: false, url: 'https://a.example.com', title: 'A', groupId: 701 },
          { id: 802, windowId: 1, active: false, pinned: false, url: 'https://b.example.com', title: 'B', groupId: -1 },
          { id: 803, windowId: 1, active: true, pinned: false, url: 'https://c.example.com', title: 'C', groupId: -1 },
        ]),
        group: tabsGroup,
        discard: tabsDiscard,
        create: tabsCreate,
        remove: tabsRemove,
      },
      tabGroups: {
        query: vi.fn(async () => [{ id: 701, windowId: 1, title: '📦 12-05', collapsed: true, color: 'grey' }]),
        update: tabGroupsUpdate,
      },
    });

    const hibReuse = await hibernateTabsInBrowser(
      chrome.tabs,
      [
        { id: 802, windowId: 1, active: false },
        { id: 803, windowId: 1, active: true },
      ] as chrome.tabs.Tab[],
      [{ id: 802, windowId: 1, active: false }]
    );
    expect(hibReuse.chromeGroupId).toBe(701);
    expect(tabsGroup).toHaveBeenCalledWith({ tabIds: [802], groupId: 701 });
    expect(tabGroupsUpdate).toHaveBeenCalledWith(701, {
      collapsed: true,
      title: UNIFIED_HIBERNATE_GROUP_TITLE,
      color: 'grey',
    });

    // 2. consolidateChromeHibernateGroups merges 📦 12-05 x2 + 📦 12-04 & adopts untracked tabs
    storageMock.store.set(TAB_STASH_GROUPS_STORAGE_KEY, [
      {
        id: 'grp-tracked',
        name: '',
        createdAt: 1700000000000,
        locked: false,
        hibernated: true,
        chromeGroupId: 701,
        tabs: [{ id: 'it-1', url: 'https://tracked.example.com/', title: 'Tracked', stashedAt: 1700000000000, liveTabId: 801, hibernated: true }],
      },
    ]);
    vi.stubGlobal('chrome', {
      storage: { local: { get: storageMock.get, set: storageMock.set } },
      tabs: {
        query: vi.fn(async () => [
          { id: 801, windowId: 1, active: false, pinned: false, discarded: true, url: 'https://tracked.example.com/', title: 'Tracked', groupId: 701 },
          { id: 811, windowId: 1, active: false, pinned: false, discarded: false, url: 'https://legacy.example.com/1', title: 'Legacy 1', groupId: 702 },
          { id: 812, windowId: 1, active: false, pinned: false, discarded: true, url: 'https://work.example.com/', title: 'Work Tab', groupId: 799 },
          { id: 813, windowId: 1, active: true, pinned: false, discarded: false, url: 'https://active.example.com/', title: 'Active', groupId: -1 },
        ]),
        group: tabsGroup,
        discard: tabsDiscard,
        create: tabsCreate,
        remove: tabsRemove,
      },
      tabGroups: {
        query: vi.fn(async () => [
          { id: 701, windowId: 1, title: '📦 12-05', collapsed: true, color: 'grey' },
          { id: 702, windowId: 1, title: '📦 12-04', collapsed: true, color: 'grey' },
          { id: 799, windowId: 1, title: 'My Work Tabs', collapsed: true, color: 'blue' },
        ]),
        update: tabGroupsUpdate,
      },
    });

    const consolidated = await consolidateChromeHibernateGroups();
    expect(consolidated.mergedGroupCount).toBe(1);
    expect(consolidated.adoptedTabCount).toBe(1);
    expect(tabsGroup).toHaveBeenCalledWith({ tabIds: [811], groupId: 701 });
    expect(consolidated.groups[0].name).toBe('📦 12-04');
    expect(consolidated.groups[0].tabs[0].url).toBe('https://legacy.example.com/1');
    expect(consolidated.groups[0].chromeGroupId).toBe(701);

    // 3. stashWholeChromeGroup archives pre-existing Chrome group preserving original title
    const wholeGroupRes = await stashWholeChromeGroup(799, 'My Work Tabs', 'close');
    expect(wholeGroupRes.stashedCount).toBe(1);
    expect(wholeGroupRes.groups[0].name).toBe('My Work Tabs');
    expect(tabsRemove).toHaveBeenCalledWith([812]);

    // 4. convertHibernatedGroupToColdStash closes live tab & clears hibernated flags while preserving group record
    const coldRes = await convertHibernatedGroupToColdStash('grp-tracked');
    expect(coldRes.closedCount).toBe(1);
    const trackedAfterCold = coldRes.groups.find((g) => g.id === 'grp-tracked');
    expect(trackedAfterCold?.tabs).toHaveLength(1);
    expect(trackedAfterCold?.hibernated).toBeUndefined();
    expect(trackedAfterCold?.tabs[0].liveTabId).toBeUndefined();

    // 5. UI renders clear 打开整组 icon+label, cold-convert button, and Chrome groups consolidation bar
    const cardHtml = renderToStaticMarkup(
      React.createElement(StashGroupCard, {
        group: {
          id: 'g-ui',
          name: '测试分组',
          createdAt: 1700000000000,
          locked: false,
          hibernated: true,
          tabs: [{ id: 'i1', url: 'https://example.com/', title: 'Ex', stashedAt: 1700000000000, hibernated: true, liveTabId: 1 }],
        },
        lang: 'zh',
        copy: STASH_COPY.zh,
        isGroupExpanded: true,
        multiSelectMode: false,
        groupSelectedIds: [],
        onToggleExpand: vi.fn(),
        onRestoreGroup: vi.fn(),
        onToggleLock: vi.fn(),
        onCommitRename: vi.fn(),
        onDeleteGroup: vi.fn(),
        onToggleItemSelect: vi.fn(),
        onSelectAllGroupItems: vi.fn(),
        onClearGroupSelection: vi.fn(),
        onRestoreSelectedItems: vi.fn(),
        onRestoreItem: vi.fn(),
        onBookmarkItem: vi.fn(),
        onDeleteItem: vi.fn(),
        onConvertToCold: vi.fn(),
      })
    );
    expect(cardHtml).toContain('data-testid="stash-group-restore-g-ui"');
    expect(cardHtml).toContain('打开整组');
    expect(cardHtml).toContain('data-testid="stash-group-cold-g-ui"');

    const barHtml = renderToStaticMarkup(
      React.createElement(StashChromeGroupsBar, {
        lang: 'zh',
        isActive: true,
        stashMode: 'hibernate',
        stashBusy: false,
        initialChromeGroups: [
          { id: 701, title: '📦 12-05', color: 'grey', collapsed: true, tabCount: 3, eligibleTabIds: [1, 2], isLalyHibernate: true, untrackedCount: 0 },
          { id: 702, title: '📦 12-04', color: 'grey', collapsed: true, tabCount: 2, eligibleTabIds: [3, 4], isLalyHibernate: true, untrackedCount: 2 },
          { id: 799, title: 'AI 调研组', color: 'blue', collapsed: true, tabCount: 4, eligibleTabIds: [5, 6], isLalyHibernate: false, untrackedCount: 0 },
        ],
        onGroupsMutated: vi.fn(),
        onError: vi.fn(),
      })
    );
    expect(barHtml).toContain('data-testid="stash-consolidate-hibernate-banner"');
    expect(barHtml).toContain('data-testid="stash-consolidate-hibernate-btn"');
    expect(barHtml).toContain('data-testid="stash-chrome-group-799"');
    expect(barHtml).toContain('data-testid="stash-chrome-group-toggle-799"');
    expect(barHtml).toContain('data-testid="stash-chrome-group-stash-799"');
    expect(barHtml).toContain('整组收纳');
    expect(barHtml).toContain('data-testid="stash-saved-groups-hint"');
  });
});
