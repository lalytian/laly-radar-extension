import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeBookmarkFavoriteKey, normalizeUrlForBookmarkMatch } from '../src/lib/favorites';
import { BookmarkSavePopover } from '../src/features/browser-bookmarks/BookmarkSavePopover';
import {
  LALY_FAVORITES_FOLDER_TITLE,
  ensureLalyBookmarksFolder,
  syncFavoritesBatchToChromeBookmarks,
  syncSingleFavoriteToChromeBookmark,
} from '../src/features/browser-bookmarks/bookmarkSync';
import {
  createBookmarksFromDrop,
  pickDefaultBookmarkFolderId,
  resolveExternalDropDestination,
} from '../src/features/browser-bookmarks/bookmarksDropOps';
import { storageRemove } from '../src/lib/cache';
import { safeUrl } from '../src/lib/format';
import { extractHostname } from '../src/lib/vendorIcons';
import {
  buildBookmarkFaviconUrl,
  canDropBookmarkNode,
  canModifyNode,
  checkBookmarkPermissions,
  checkBookmarksPermissions,
  collectExpandedFolderIds,
  computeMoveDestination,
  countDescendants,
  createBookmark,
  createFolder,
  deleteBookmarkNode,
  fetchBookmarksTree,
  filterBookmarkTree,
  isDescendantFolder,
  moveBookmarkNode,
  normalizeBookmarkInputUrl,
  normalizeBookmarkTree,
  pruneStaleBookmarkIds,
  requestBookmarksPermissions,
  resolvePinnedBookmarks,
  subscribeBookmarkChanges,
  subscribePermissionChanges,
  updateBookmarkNode,
} from '../src/features/browser-bookmarks/bookmarksApi';
import {
  BOOKMARKS_COLLAPSED_STORAGE_KEY,
  BOOKMARKS_FOLDERS_STORAGE_KEY,
  BOOKMARKS_PINNED_STORAGE_KEY,
  loadCollapsedFolderIds,
  loadPinnedBookmarkIds,
  loadSelectedBookmarkFolders,
  sanitizeIdList,
  saveCollapsedFolderIds,
  savePinnedBookmarkIds,
  saveSelectedBookmarkFolders,
  togglePinnedBookmarkId,
} from '../src/features/browser-bookmarks/storage';

function makeChromeNode(
  overrides: Partial<chrome.bookmarks.BookmarkTreeNode> & { id: string; title: string }
): chrome.bookmarks.BookmarkTreeNode {
  return {
    syncing: false,
    ...overrides,
  };
}

function createSampleChromeTree(): chrome.bookmarks.BookmarkTreeNode[] {
  return [
    makeChromeNode({
      id: '0',
      title: '',
      children: [
        makeChromeNode({
          id: '1',
          parentId: '0',
          index: 0,
          title: 'Bookmarks Bar',
          folderType: 'bookmarks-bar',
          children: [
            makeChromeNode({
              id: '10',
              parentId: '1',
              index: 0,
              title: 'AI Tools',
              children: [
                makeChromeNode({
                  id: '101',
                  parentId: '10',
                  index: 0,
                  title: 'OpenAI Platform',
                  url: 'https://platform.openai.com/docs',
                }),
                makeChromeNode({
                  id: '102',
                  parentId: '10',
                  index: 1,
                  title: 'Anthropic Console',
                  url: 'https://console.anthropic.com/',
                }),
                makeChromeNode({
                  id: '103',
                  parentId: '10',
                  index: 2,
                  title: 'Empty Subfolder',
                  children: [],
                }),
              ],
            }),
            makeChromeNode({
              id: '11',
              parentId: '1',
              index: 1,
              title: 'GitHub',
              url: 'https://github.com/trending',
            }),
          ],
        }),
        makeChromeNode({
          id: '2',
          parentId: '0',
          index: 1,
          title: 'Other Bookmarks',
          folderType: 'other',
          children: [
            makeChromeNode({
              id: '20',
              parentId: '2',
              index: 0,
              title: 'Managed Corporate',
              unmodifiable: 'managed',
              children: [
                makeChromeNode({
                  id: '201',
                  parentId: '20',
                  index: 0,
                  title: 'Intranet Portal',
                  url: 'https://intranet.example.com/',
                  unmodifiable: 'managed',
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ];
}

function createEventMock<T extends (...args: never[]) => void>() {
  const listeners = new Set<T>();
  return {
    listeners,
    addListener: vi.fn((cb: T) => {
      listeners.add(cb);
    }),
    removeListener: vi.fn((cb: T) => {
      listeners.delete(cb);
    }),
    emit: (...args: Parameters<T>) => {
      for (const cb of [...listeners]) {
        (cb as (...a: Parameters<T>) => void)(...args);
      }
    },
  };
}

function createChromeMock(options?: {
  grantedPermissions?: string[];
  rawTree?: chrome.bookmarks.BookmarkTreeNode[];
}) {
  const granted = new Set(options?.grantedPermissions ?? ['bookmarks', 'favicon']);
  const rawTree = options?.rawTree ?? createSampleChromeTree();

  const onCreated = createEventMock<(id: string, node: chrome.bookmarks.BookmarkTreeNode) => void>();
  const onRemoved = createEventMock<
    (id: string, removeInfo: { parentId: string; index: number; node: chrome.bookmarks.BookmarkTreeNode }) => void
  >();
  const onChanged = createEventMock<
    (id: string, changeInfo: { title: string; url?: string }) => void
  >();
  const onMoved = createEventMock<
    (id: string, moveInfo: { parentId: string; index: number; oldParentId: string; oldIndex: number }) => void
  >();
  const onPermAdded = createEventMock<(perms: chrome.permissions.Permissions) => void>();
  const onPermRemoved = createEventMock<(perms: chrome.permissions.Permissions) => void>();

  const findById = (
    nodes: chrome.bookmarks.BookmarkTreeNode[],
    id: string
  ): chrome.bookmarks.BookmarkTreeNode | undefined => {
    for (const n of nodes) {
      if (n.id === id) return n;
      if (n.children) {
        const hit = findById(n.children, id);
        if (hit) return hit;
      }
    }
    return undefined;
  };

  return {
    granted,
    events: { onCreated, onRemoved, onChanged, onMoved, onPermAdded, onPermRemoved },
    chrome: {
      runtime: {
        getURL: vi.fn((p: string) => `chrome-extension://test-ext-id${p.startsWith('/') ? p : `/${p}`}`),
      },
      permissions: {
        contains: vi.fn(async (req: chrome.permissions.Permissions) =>
          (req.permissions ?? []).every((p) => granted.has(p))
        ),
        request: vi.fn(async (req: chrome.permissions.Permissions) => {
          for (const p of req.permissions ?? []) granted.add(p);
          return true;
        }),
        onAdded: onPermAdded,
        onRemoved: onPermRemoved,
      },
      bookmarks: {
        getTree: vi.fn(async () => rawTree),
        getSubTree: vi.fn(async (id: string) => {
          const hit = findById(rawTree, id);
          return hit ? [hit] : [];
        }),
        create: vi.fn(async (details: chrome.bookmarks.CreateDetails) =>
          makeChromeNode({
            id: '999',
            parentId: details.parentId ?? '1',
            title: details.title ?? '',
            url: details.url,
          })
        ),
        update: vi.fn(async (id: string, changes: chrome.bookmarks.UpdateChanges) =>
          makeChromeNode({
            id,
            parentId: '1',
            title: changes.title ?? 'Updated',
            url: changes.url,
          })
        ),
        remove: vi.fn(async () => {}),
        removeTree: vi.fn(async () => {}),
        move: vi.fn(async (id: string, destination: chrome.bookmarks.MoveDestination) =>
          makeChromeNode({
            id,
            title: 'Moved',
            parentId: destination.parentId ?? '1',
            index: destination.index ?? 0,
          })
        ),
        onCreated,
        onRemoved,
        onChanged,
        onMoved,
      },
    },
  };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  await storageRemove(BOOKMARKS_PINNED_STORAGE_KEY);
  await storageRemove(BOOKMARKS_FOLDERS_STORAGE_KEY);
  await storageRemove(BOOKMARKS_COLLAPSED_STORAGE_KEY);
});

describe('browser-bookmarks permissions & favicon gating (F11, F12)', () => {
  it('returns false cleanly when chrome.permissions is missing', async () => {
    vi.stubGlobal('chrome', undefined);
    expect(await checkBookmarkPermissions()).toEqual({
      checked: true,
      bookmarks: false,
      favicon: false,
    });
    expect(await checkBookmarksPermissions()).toBe(false);
    expect(await requestBookmarksPermissions()).toBe(false);
  });

  it('tracks bookmarks and favicon permissions independently and grants via request', async () => {
    const mock = createChromeMock({ grantedPermissions: ['bookmarks'] });
    vi.stubGlobal('chrome', mock.chrome);

    const partial = await checkBookmarkPermissions();
    expect(partial).toEqual({ checked: true, bookmarks: true, favicon: false });
    expect(await checkBookmarksPermissions()).toBe(false);

    const granted = await requestBookmarksPermissions();
    expect(granted).toBe(true);
    expect(mock.chrome.permissions.request).toHaveBeenCalledWith({
      permissions: ['bookmarks', 'favicon'],
    });
    expect(await checkBookmarkPermissions()).toEqual({
      checked: true,
      bookmarks: true,
      favicon: true,
    });
  });

  it('handles permission API rejections gracefully', async () => {
    const mock = createChromeMock();
    mock.chrome.permissions.contains.mockRejectedValue(new Error('denied'));
    mock.chrome.permissions.request.mockRejectedValue(new Error('dismissed'));
    vi.stubGlobal('chrome', mock.chrome);

    expect(await checkBookmarkPermissions()).toEqual({
      checked: true,
      bookmarks: false,
      favicon: false,
    });
    expect(await requestBookmarksPermissions()).toBe(false);
  });

  it('subscribes and cleans up permission onAdded/onRemoved listeners', () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const onChange = vi.fn();
    const unsub = subscribePermissionChanges(onChange);

    mock.events.onPermAdded.emit({ permissions: ['bookmarks'] });
    mock.events.onPermRemoved.emit({ permissions: ['favicon'] });
    mock.events.onPermAdded.emit({ permissions: ['history'] }); // unrelated permission ignored
    expect(onChange).toHaveBeenCalledTimes(2);

    unsub();
    expect(mock.events.onPermAdded.listeners.size).toBe(0);
    expect(mock.events.onPermRemoved.listeners.size).toBe(0);
  });

  it('gates _favicon/ URLs behind favicon permission and http(s) scheme safety', () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    expect(buildBookmarkFaviconUrl('https://github.com/trending', false)).toBeNull();
    expect(buildBookmarkFaviconUrl('javascript:alert(1)', true)).toBeNull();
    expect(buildBookmarkFaviconUrl('chrome://bookmarks', true)).toBeNull();
    expect(buildBookmarkFaviconUrl('data:text/html,hi', true)).toBeNull();
    expect(buildBookmarkFaviconUrl('not a url', true)).toBeNull();
    expect(buildBookmarkFaviconUrl('', true)).toBeNull();

    const okHttps = buildBookmarkFaviconUrl('https://github.com/trending?tab=1', true, 32);
    expect(okHttps).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=https%3A%2F%2Fgithub.com%2Ftrending%3Ftab%3D1&size=32'
    );

    const okHttp = buildBookmarkFaviconUrl('http://localhost:8080/app', true, 16);
    expect(okHttp).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=http%3A%2F%2Flocalhost%3A8080%2Fapp&size=16'
    );

    // Clamps/rounds fractional, zero, and negative sizes to >= 1 and rejects control chars
    expect(buildBookmarkFaviconUrl('https://example.com', true, 0.1)).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com&size=1'
    );
    expect(buildBookmarkFaviconUrl('https://example.com', true, 0)).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com&size=1'
    );
    expect(buildBookmarkFaviconUrl('https://example.com', true, -4)).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com&size=1'
    );
    expect(buildBookmarkFaviconUrl('https://example.com', true, 15.6)).toBe(
      'chrome-extension://test-ext-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com&size=16'
    );
    expect(buildBookmarkFaviconUrl('https://example.com/a\tb', true, 32)).toBeNull();
  });
});

describe('browser-bookmarks tree normalization, URL normalization & filtering (F13)', () => {
  it('normalizes user bookmark URLs safely', () => {
    expect(normalizeBookmarkInputUrl('')).toEqual({ ok: false, error: 'empty' });
    expect(normalizeBookmarkInputUrl('   ')).toEqual({ ok: false, error: 'empty' });
    expect(normalizeBookmarkInputUrl('javascript:alert(1)')).toEqual({
      ok: false,
      error: 'invalid_scheme',
    });
    expect(normalizeBookmarkInputUrl('chrome://settings')).toEqual({
      ok: false,
      error: 'invalid_scheme',
    });
    expect(normalizeBookmarkInputUrl('https://java\tscript:1234')).toEqual({
      ok: false,
      error: 'invalid_url',
    });
    expect(normalizeBookmarkInputUrl('https://example.com/a\tb\nc')).toEqual({
      ok: false,
      error: 'invalid_url',
    });
    expect(normalizeBookmarkInputUrl('java\rscript:alert(1)')).toEqual({
      ok: false,
      error: 'invalid_url',
    });

    const bareDomain = normalizeBookmarkInputUrl('example.com/docs');
    expect(bareDomain).toEqual({
      ok: true,
      url: 'https://example.com/docs',
    });
    expect(bareDomain.ok && safeUrl(bareDomain.url)).toBe('https://example.com/docs');

    const localhostHttp = normalizeBookmarkInputUrl('http://127.0.0.1:3000');
    expect(localhostHttp).toEqual({
      ok: true,
      url: 'http://127.0.0.1:3000/',
    });
    expect(localhostHttp.ok && safeUrl(localhostHttp.url)).toBe('http://127.0.0.1:3000/');

    const schemeWithoutSlashes = normalizeBookmarkInputUrl('http:example.com');
    expect(schemeWithoutSlashes).toEqual({
      ok: true,
      url: 'http://example.com/',
    });
    expect(schemeWithoutSlashes.ok && safeUrl(schemeWithoutSlashes.url)).toBe('http://example.com/');
    expect(schemeWithoutSlashes.ok && extractHostname(schemeWithoutSlashes.url)).toBe('example.com');
  });

  it('unwraps Chrome synthetic root 0, preserves empty folders, and computes counts/paths', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const tree = await fetchBookmarksTree();
    expect(tree.roots.map((r) => r.id)).toEqual(['1', '2']);
    expect(tree.roots[0].depth).toBe(0);
    expect(tree.roots[0].bookmarkCount).toBe(3);
    expect(tree.totalBookmarks).toBe(4);
    expect(tree.totalFolders).toBe(5); // 1, 10, 103, 2, 20

    const emptyFolder = tree.byId.get('103');
    expect(emptyFolder?.isFolder).toBe(true);
    expect(emptyFolder?.childCount).toBe(0);
    expect(emptyFolder?.bookmarkCount).toBe(0);
    expect(emptyFolder?.depth).toBe(2);

    const managedFolder = tree.byId.get('20');
    expect(managedFolder?.unmodifiable).toBe(true);
    expect(canModifyNode(tree.roots[0])).toBe(false); // parentId === '0'
    expect(canModifyNode(emptyFolder!)).toBe(true);
    expect(canModifyNode(managedFolder!)).toBe(false);
    expect(canModifyNode(tree.byId.get('201')!)).toBe(false);
  });

  it('filters by keyword across title and URL while keeping ancestor chain', () => {
    const tree = normalizeBookmarkTree(createSampleChromeTree());

    const byUrl = filterBookmarkTree(tree.roots, { query: 'anthropic.com' });
    expect(byUrl.map((r) => r.id)).toEqual(['1']);
    expect(byUrl[0].children.map((c) => c.id)).toEqual(['10']);
    expect(byUrl[0].children[0].children.map((b) => b.id)).toEqual(['102']);
    expect(collectExpandedFolderIds(byUrl)).toEqual(['1', '10']);

    const byFolderTitle = filterBookmarkTree(tree.roots, { query: 'Empty Subfolder' });
    expect(byFolderTitle.length).toBe(1);
    expect(byFolderTitle[0].children[0].children[0].id).toBe('103');
  });

  it('filters by selectedFolderIds (null=all, []=none, subfolder keeps ancestor)', () => {
    const tree = normalizeBookmarkTree(createSampleChromeTree());

    expect(filterBookmarkTree(tree.roots, { selectedFolderIds: null }).length).toBe(2);
    expect(filterBookmarkTree(tree.roots, { selectedFolderIds: [] })).toEqual([]);

    // Selecting nested folder '10' keeps ancestor '1' containing only '10' (not sibling bookmark '11')
    const subOnly = filterBookmarkTree(tree.roots, { selectedFolderIds: ['10'] });
    expect(subOnly.map((r) => r.id)).toEqual(['1']);
    expect(subOnly[0].children.map((c) => c.id)).toEqual(['10']);
    expect(subOnly[0].children[0].children.length).toBe(3);

    // Combined folder + search
    const combined = filterBookmarkTree(tree.roots, {
      selectedFolderIds: ['10'],
      query: 'OpenAI',
    });
    expect(combined[0].children[0].children.map((b) => b.id)).toEqual(['101']);
  });
});

describe('browser-bookmarks storage persistence & stale-ID pruning (F13)', () => {
  it('sanitizes, deduplicates, and round-trips pins, selected folders, and collapsed folders', async () => {
    expect(sanitizeIdList([' 101 ', '', null, '101', '102', 42])).toEqual(['101', '102']);

    expect(await loadPinnedBookmarkIds()).toEqual([]);
    await savePinnedBookmarkIds(['101', '101', ' 102 ']);
    expect(await loadPinnedBookmarkIds()).toEqual(['101', '102']);

    await togglePinnedBookmarkId('102');
    expect(await loadPinnedBookmarkIds()).toEqual(['101']);
    await togglePinnedBookmarkId('11');
    expect(await loadPinnedBookmarkIds()).toEqual(['101', '11']);

    expect(await loadSelectedBookmarkFolders()).toBeNull();
    await saveSelectedBookmarkFolders(['10', '10', '20']);
    expect(await loadSelectedBookmarkFolders()).toEqual(['10', '20']);
    await saveSelectedBookmarkFolders(null);
    expect(await loadSelectedBookmarkFolders()).toBeNull();

    expect(await loadCollapsedFolderIds()).toEqual([]);
    await saveCollapsedFolderIds(['10', '20', '10']);
    expect(await loadCollapsedFolderIds()).toEqual(['10', '20']);
  });

  it('prunes stale/deleted IDs and folder IDs from pins, collapsed, and selected folders', () => {
    const tree = normalizeBookmarkTree(createSampleChromeTree());

    const pinRes = resolvePinnedBookmarks(['101', '10', 'missing-id', '11', '101'], tree.byId);
    expect(pinRes.items.map((i) => i.id)).toEqual(['101', '11']);
    expect(pinRes.validIds).toEqual(['101', '11']);
    expect(pinRes.staleIds).toEqual(['10', 'missing-id']);

    const pruned = pruneStaleBookmarkIds(tree, {
      pinnedIds: ['101', 'deleted-bm'],
      selectedFolderIds: ['deleted-folder'],
      collapsedFolderIds: ['10', 'deleted-folder', '101'], // 101 is bookmark, not folder
    });
    expect(pruned.changed).toBe(true);
    expect(pruned.pinnedIds).toEqual(['101']);
    expect(pruned.selectedFolderIds).toBeNull();
    expect(pruned.collapsedFolderIds).toEqual(['10']);
  });
});

describe('browser-bookmarks CRUD, safe deletion & live sync events (F14)', () => {
  it('creates bookmarks/folders and updates nodes via chrome.bookmarks', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    await createBookmark({ parentId: '10', title: 'Example', url: 'example.com/path' });
    expect(mock.chrome.bookmarks.create).toHaveBeenCalledWith({
      parentId: '10',
      title: 'Example',
      url: 'https://example.com/path',
    });

    await createFolder({ parentId: '1', title: 'Reading List' });
    expect(mock.chrome.bookmarks.create).toHaveBeenCalledWith({
      parentId: '1',
      title: 'Reading List',
    });

    await updateBookmarkNode('101', { title: 'OpenAI Docs', url: 'https://platform.openai.com/' });
    expect(mock.chrome.bookmarks.update).toHaveBeenCalledWith('101', {
      title: 'OpenAI Docs',
      url: 'https://platform.openai.com/',
    });

    await expect(createBookmark({ title: 'Bad', url: 'javascript:alert(1)' })).rejects.toThrow();
    await expect(createFolder({ title: '   ' })).rejects.toThrow();
  });

  it('uses remove for bookmarks/empty folders, requires confirmation for non-empty folders, and guards managed nodes', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    // Bookmark leaf -> direct remove()
    const bmRes = await deleteBookmarkNode('101');
    expect(bmRes).toMatchObject({ deleted: true, requiresConfirmation: false, method: 'remove' });
    expect(mock.chrome.bookmarks.remove).toHaveBeenCalledWith('101');
    expect(mock.chrome.bookmarks.removeTree).not.toHaveBeenCalled();

    // Empty folder -> direct remove()
    const emptyRes = await deleteBookmarkNode('103');
    expect(emptyRes).toMatchObject({ deleted: true, requiresConfirmation: false, method: 'remove' });
    expect(mock.chrome.bookmarks.remove).toHaveBeenCalledWith('103');

    // Non-empty folder without confirmation -> blocked with counts
    const nonEmptyBlocked = await deleteBookmarkNode('10');
    expect(nonEmptyBlocked).toEqual({
      deleted: false,
      requiresConfirmation: true,
      childCount: 3,
      bookmarkCount: 2,
    });
    expect(mock.chrome.bookmarks.removeTree).not.toHaveBeenCalled();

    // Non-empty folder with confirmNonEmpty: true -> removeTree()
    const nonEmptyConfirmed = await deleteBookmarkNode('10', { confirmNonEmpty: true });
    expect(nonEmptyConfirmed).toMatchObject({
      deleted: true,
      requiresConfirmation: false,
      method: 'removeTree',
    });
    expect(mock.chrome.bookmarks.removeTree).toHaveBeenCalledWith('10');

    // Managed / root folders refused
    expect(await deleteBookmarkNode('20')).toMatchObject({
      deleted: false,
      requiresConfirmation: false,
      reason: 'unmodifiable',
    });
    expect(await deleteBookmarkNode('1')).toMatchObject({
      deleted: false,
      requiresConfirmation: false,
      reason: 'unmodifiable',
    });

    // Descendant counter check
    const tree = normalizeBookmarkTree(createSampleChromeTree());
    expect(countDescendants(tree.byId.get('10')!)).toEqual({ folders: 1, bookmarks: 2 });
  });

  it('requires confirmation with authoritative counts when deleting a filtered non-empty folder', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const tree = normalizeBookmarkTree(createSampleChromeTree());

    // Case A: search matches folder title only -> filtered node has childCount 0, bookmarkCount 0
    const titleOnlyFiltered = filterBookmarkTree(tree.roots, { query: 'AI Tools' });
    const filteredFolderZero = titleOnlyFiltered[0].children[0];
    expect(filteredFolderZero.id).toBe('10');
    expect(filteredFolderZero.childCount).toBe(0);
    expect(filteredFolderZero.bookmarkCount).toBe(0);

    // Case B: search matches 1 of 3 children -> filtered node has partial counts
    const partialFiltered = filterBookmarkTree(tree.roots, { query: 'OpenAI' });
    const filteredFolderPartial = partialFiltered[0].children[0];
    expect(filteredFolderPartial.id).toBe('10');
    expect(filteredFolderPartial.childCount).toBe(1);
    expect(filteredFolderPartial.bookmarkCount).toBe(1);

    // Resolving authoritative node from tree.byId preserves true counts and blocks remove()
    const authoritative = tree.byId.get(filteredFolderZero.id)!;
    const withAuthoritative = await deleteBookmarkNode(filteredFolderZero.id, {
      node: authoritative,
    });
    expect(withAuthoritative).toEqual({
      deleted: false,
      requiresConfirmation: true,
      childCount: 3,
      bookmarkCount: 2,
    });

    // Omitting options.node also falls back to chrome.bookmarks.getSubTree with true counts
    const withoutNode = await deleteBookmarkNode(filteredFolderPartial.id);
    expect(withoutNode).toEqual({
      deleted: false,
      requiresConfirmation: true,
      childCount: 3,
      bookmarkCount: 2,
    });

    expect(mock.chrome.bookmarks.remove).not.toHaveBeenCalled();
    expect(mock.chrome.bookmarks.removeTree).not.toHaveBeenCalled();
  });

  it('registers and unregisters all four chrome.bookmarks sync listeners cleanly', () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const onChange = vi.fn();
    const unsub = subscribeBookmarkChanges(onChange);

    mock.events.onCreated.emit('99', makeChromeNode({ id: '99', title: 'New' }));
    mock.events.onRemoved.emit('99', {
      parentId: '1',
      index: 0,
      node: makeChromeNode({ id: '99', title: 'New' }),
    });
    mock.events.onChanged.emit('101', { title: 'Renamed' });
    mock.events.onMoved.emit('101', {
      parentId: '1',
      index: 0,
      oldParentId: '10',
      oldIndex: 0,
    });

    expect(onChange).toHaveBeenCalledTimes(4);

    unsub();
    expect(mock.events.onCreated.listeners.size).toBe(0);
    expect(mock.events.onRemoved.listeners.size).toBe(0);
    expect(mock.events.onChanged.listeners.size).toBe(0);
    expect(mock.events.onMoved.listeners.size).toBe(0);
  });

  it('validates drag-and-drop guards, adjusts same-parent move index, and invokes chrome.bookmarks.move', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const tree = normalizeBookmarkTree(createSampleChromeTree());
    // System root '1' cannot be dragged or placed as sibling
    expect(canDropBookmarkNode(tree, '1', '2', 'before')).toBe(false);
    // Moving bookmark '11' inside system root '2' is allowed
    expect(canDropBookmarkNode(tree, '11', '2', 'inside')).toBe(true);
    // Moving into managed unmodifiable folder '20' is forbidden
    expect(canDropBookmarkNode(tree, '11', '20', 'inside')).toBe(false);
    // Folder '10' cannot be dropped into itself or its own subfolder '103'
    expect(isDescendantFolder(tree, '10', '103')).toBe(true);
    expect(canDropBookmarkNode(tree, '10', '103', 'inside')).toBe(false);
    expect(canDropBookmarkNode(tree, '10', '10', 'inside')).toBe(false);

    // Same-parent downward move: '101' (index 0 in folder '10') after '102' (index 1) -> index 1
    expect(computeMoveDestination(tree, '101', '102', 'after')).toEqual({
      parentId: '10',
      index: 1,
    });
    // Cross-folder inside drop
    const dest = computeMoveDestination(tree, '101', '2', 'inside');
    expect(dest).toEqual({ parentId: '2' });

    await moveBookmarkNode('101', dest!);
    expect(mock.chrome.bookmarks.move).toHaveBeenCalledWith('101', { parentId: '2' });
  });

  it('links Laly Favorites and Chrome Bookmarks with distinct-page keys, folder creation, and URL deduplication', async () => {
    expect(normalizeBookmarkFavoriteKey('https://github.com/a')).toBe('site:github.com/a');
    expect(normalizeBookmarkFavoriteKey('https://github.com/b')).toBe('site:github.com/b');
    expect(normalizeUrlForBookmarkMatch('https://EXAMPLE.com/docs/#sec')).toBe('https://example.com/docs');

    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const createdFolderId = await ensureLalyBookmarksFolder();
    expect(createdFolderId).toBe('999');
    expect(mock.chrome.bookmarks.create).toHaveBeenCalledWith({
      parentId: '1',
      title: LALY_FAVORITES_FOLDER_TITLE,
    });

    // Existing bookmark URL in sample tree ('https://github.com/trending') is deduplicated
    const dupRes = await syncSingleFavoriteToChromeBookmark({
      title: 'GitHub Trending',
      url: 'https://github.com/trending',
    });
    expect(dupRes.created).toBe(false);
    expect(dupRes.alreadyExists).toBe(true);

    const newRes = await syncSingleFavoriteToChromeBookmark(
      { title: 'New Docs', url: 'https://new.example.com/docs' },
      '10'
    );
    expect(newRes.created).toBe(true);

    const batchRes = await syncFavoritesBatchToChromeBookmarks([
      { title: 'Existing', url: 'https://platform.openai.com/docs' },
      { title: 'Fresh 1', url: 'https://fresh1.example.com/' },
      { title: 'Fresh 1 Dup', url: 'https://fresh1.example.com/' },
      { title: 'Bad Scheme', url: 'javascript:alert(1)' },
    ]);
    expect(batchRes.createdCount).toBe(1);
    expect(batchRes.skippedExistingCount).toBe(2);
    expect(batchRes.skippedInvalidCount).toBe(1);

    const html = renderToStaticMarkup(
      React.createElement(BookmarkSavePopover, {
        lang: 'zh',
        open: true,
        target: { title: 'Sample', url: 'https://example.com/' },
        onClose: () => {},
      })
    );
    expect(html).toContain('data-testid="bookmark-save-popover"');
  });

  it('resolves external drop destinations and sequentially inserts dropped links into Chrome Bookmarks', async () => {
    const mock = createChromeMock();
    vi.stubGlobal('chrome', mock.chrome);

    const tree = normalizeBookmarkTree(createSampleChromeTree());
    expect(resolveExternalDropDestination(tree, tree.byId.get('10')!, 'inside')).toEqual({
      parentId: '10',
    });
    expect(resolveExternalDropDestination(tree, tree.byId.get('102')!, 'after')).toEqual({
      parentId: '10',
      index: 2,
    });
    expect(resolveExternalDropDestination(tree, tree.byId.get('20')!, 'inside')).toBeNull();
    expect(pickDefaultBookmarkFolderId(tree, null)).toBe('1');

    const res = await createBookmarksFromDrop(
      {
        sourceKind: 'open_tab',
        items: [
          { url: 'https://drop1.example.com/', title: 'Drop 1', tabId: 51, source: 'open_tab' },
          { url: 'https://drop2.example.com/', title: 'Drop 2', tabId: 52, source: 'open_tab' },
        ],
      },
      { parentId: '10', index: 1 }
    );
    expect(res).toEqual({ created: 2, failed: 0, targetFolderId: '10' });
    expect(mock.chrome.bookmarks.create).toHaveBeenNthCalledWith(1, {
      parentId: '10',
      title: 'Drop 1',
      url: 'https://drop1.example.com/',
      index: 1,
    });
    expect(mock.chrome.bookmarks.create).toHaveBeenNthCalledWith(2, {
      parentId: '10',
      title: 'Drop 2',
      url: 'https://drop2.example.com/',
      index: 2,
    });
  });
});
