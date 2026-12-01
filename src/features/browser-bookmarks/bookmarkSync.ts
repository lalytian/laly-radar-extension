import { storageGet, storageSet } from '../../lib/cache';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { extractHostname } from '../../lib/vendorIcons';
import {
  createBookmark,
  createFolder,
  fetchBookmarksTree,
  normalizeBookmarkInputUrl,
} from './bookmarksApi';
import type { BookmarkNode, NormalizedBookmarksTree } from './types';

export const LALY_FAVORITES_FOLDER_TITLE = 'Laly 收藏';
export const BOOKMARK_SAVE_PREFS_KEY = 'laly_radar_bookmark_save_prefs_v1';

export interface BookmarkSavePrefs {
  lastFolderId: string;
  syncToLalyFavorites: boolean;
}

export const DEFAULT_BOOKMARK_SAVE_PREFS: BookmarkSavePrefs = {
  lastFolderId: '',
  syncToLalyFavorites: false,
};

export async function loadBookmarkSavePrefs(): Promise<BookmarkSavePrefs> {
  const raw = await storageGet<unknown>(BOOKMARK_SAVE_PREFS_KEY);
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BOOKMARK_SAVE_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    lastFolderId: typeof obj.lastFolderId === 'string' ? obj.lastFolderId.trim() : '',
    syncToLalyFavorites: Boolean(obj.syncToLalyFavorites),
  };
}

export async function saveBookmarkSavePrefs(
  patch: Partial<BookmarkSavePrefs>
): Promise<BookmarkSavePrefs> {
  const current = await loadBookmarkSavePrefs();
  const next: BookmarkSavePrefs = {
    lastFolderId:
      typeof patch.lastFolderId === 'string'
        ? patch.lastFolderId.trim()
        : current.lastFolderId,
    syncToLalyFavorites:
      typeof patch.syncToLalyFavorites === 'boolean'
        ? patch.syncToLalyFavorites
        : current.syncToLalyFavorites,
  };
  await storageSet(BOOKMARK_SAVE_PREFS_KEY, next);
  return next;
}

export function buildBookmarkedUrlSet(tree: NormalizedBookmarksTree): Set<string> {
  const set = new Set<string>();
  for (const node of tree.flatBookmarks) {
    if (!node.url) continue;
    const normalized = normalizeUrlForBookmarkMatch(node.url);
    if (normalized) {
      set.add(normalized);
    }
  }
  return set;
}

function collectFolderBookmarkUrls(folder: BookmarkNode | undefined): Set<string> {
  const set = new Set<string>();
  if (!folder) return set;
  for (const child of folder.children) {
    if (!child.isFolder && child.url) {
      const key = normalizeUrlForBookmarkMatch(child.url);
      if (key) set.add(key);
    }
  }
  return set;
}

function resolveDefaultCreatableRootId(tree: NormalizedBookmarksTree): string {
  const firstModifiableRoot = tree.roots.find((r) => r.isFolder && !r.unmodifiable);
  const firstModifiableFolder = tree.folders.find((f) => {
    const node = tree.byId.get(f.id);
    return Boolean(node && !node.unmodifiable);
  });
  return firstModifiableRoot?.id ?? firstModifiableFolder?.id ?? '1';
}

export async function ensureLalyBookmarksFolder(
  existingTree?: NormalizedBookmarksTree
): Promise<string> {
  const tree = existingTree ?? (await fetchBookmarksTree());
  const existing = tree.folders.find((folder) => {
    const node = tree.byId.get(folder.id);
    if (!node || node.unmodifiable) return false;
    return (
      folder.title === LALY_FAVORITES_FOLDER_TITLE ||
      folder.title === 'Laly Favorites'
    );
  });
  if (existing) {
    return existing.id;
  }

  const parentId = resolveDefaultCreatableRootId(tree);
  const created = await createFolder({
    parentId,
    title: LALY_FAVORITES_FOLDER_TITLE,
  });
  return created.id;
}

export async function syncSingleFavoriteToChromeBookmark(
  item: { title: string; url: string },
  targetFolderId?: string
): Promise<{
  created: boolean;
  alreadyExists: boolean;
  invalidUrl: boolean;
  folderId: string;
}> {
  const urlCheck = normalizeBookmarkInputUrl(item.url);
  if (!urlCheck.ok) {
    return {
      created: false,
      alreadyExists: false,
      invalidUrl: true,
      folderId: targetFolderId ?? '',
    };
  }

  const tree = await fetchBookmarksTree();
  const explicitFolderValid = Boolean(
    targetFolderId &&
      tree.byId.get(targetFolderId)?.isFolder &&
      !tree.byId.get(targetFolderId)?.unmodifiable
  );
  const folderId = explicitFolderValid
    ? targetFolderId!
    : await ensureLalyBookmarksFolder(tree);

  const matchKey = normalizeUrlForBookmarkMatch(urlCheck.url);
  if (matchKey) {
    if (explicitFolderValid) {
      const folderUrls = collectFolderBookmarkUrls(tree.byId.get(folderId));
      if (folderUrls.has(matchKey)) {
        return { created: false, alreadyExists: true, invalidUrl: false, folderId };
      }
    } else {
      const allUrls = buildBookmarkedUrlSet(tree);
      if (allUrls.has(matchKey)) {
        return { created: false, alreadyExists: true, invalidUrl: false, folderId };
      }
    }
  }

  const title = item.title.trim() || extractHostname(urlCheck.url) || urlCheck.url;
  await createBookmark({
    parentId: folderId,
    title,
    url: urlCheck.url,
  });

  return {
    created: true,
    alreadyExists: false,
    invalidUrl: false,
    folderId,
  };
}

export async function syncFavoritesBatchToChromeBookmarks(
  items: ReadonlyArray<{ title: string; url: string }>
): Promise<{
  createdCount: number;
  skippedExistingCount: number;
  skippedInvalidCount: number;
  folderId: string;
}> {
  const tree = await fetchBookmarksTree();
  const folderId = await ensureLalyBookmarksFolder(tree);
  const existingSet = buildBookmarkedUrlSet(tree);

  let createdCount = 0;
  let skippedExistingCount = 0;
  let skippedInvalidCount = 0;

  for (const item of items) {
    const urlCheck = normalizeBookmarkInputUrl(item.url);
    if (!urlCheck.ok) {
      skippedInvalidCount += 1;
      continue;
    }
    const matchKey = normalizeUrlForBookmarkMatch(urlCheck.url);
    if (matchKey && existingSet.has(matchKey)) {
      skippedExistingCount += 1;
      continue;
    }
    const title = item.title.trim() || extractHostname(urlCheck.url) || urlCheck.url;
    await createBookmark({
      parentId: folderId,
      title,
      url: urlCheck.url,
    });
    if (matchKey) {
      existingSet.add(matchKey);
    }
    createdCount += 1;
  }

  return {
    createdCount,
    skippedExistingCount,
    skippedInvalidCount,
    folderId,
  };
}
