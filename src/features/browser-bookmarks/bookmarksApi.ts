import { extractHostname } from '../../lib/vendorIcons';
import {
  canModifyNode,
  countDescendants,
  createEmptyTree,
  normalizeBookmarkInputUrl,
  normalizeBookmarkTree,
} from './bookmarksTreeHelpers';
import {
  BOOKMARKS_OPTIONAL_PERMISSIONS,
  BOOKMARKS_PERMISSION,
  FAVICON_PERMISSION,
  type BookmarkNode,
  type BookmarkPermissionState,
  type CreateBookmarkInput,
  type CreateFolderInput,
  type DeleteBookmarkResult,
  type MoveBookmarkDestination,
  type NormalizedBookmarksTree,
  type UpdateBookmarkInput,
} from './types';

export {
  buildBookmarkFaviconUrl,
  canDropBookmarkNode,
  canModifyNode,
  collectExpandedFolderIds,
  computeMoveDestination,
  countDescendants,
  filterBookmarkTree,
  isDescendantFolder,
  normalizeBookmarkInputUrl,
  normalizeBookmarkTree,
  pruneStaleBookmarkIds,
  resolvePinnedBookmarks,
} from './bookmarksTreeHelpers';

export function hasBookmarksApi(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.bookmarks?.getTree === 'function';
}

export function hasPermissionsApi(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.permissions?.contains === 'function' &&
    typeof chrome.permissions?.request === 'function'
  );
}

async function containsPermission(
  permissions: chrome.runtime.ManifestPermissions[]
): Promise<boolean> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.contains !== 'function') {
    return false;
  }
  try {
    return Boolean(await chrome.permissions.contains({ permissions }));
  } catch {
    return false;
  }
}

export async function checkBookmarkPermissions(): Promise<BookmarkPermissionState> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.contains !== 'function') {
    return { checked: true, bookmarks: false, favicon: false };
  }
  const hasAll = await containsPermission(BOOKMARKS_OPTIONAL_PERMISSIONS);
  if (hasAll) {
    return { checked: true, bookmarks: true, favicon: true };
  }
  const [bookmarks, favicon] = await Promise.all([
    containsPermission([BOOKMARKS_PERMISSION]),
    containsPermission([FAVICON_PERMISSION]),
  ]);
  return { checked: true, bookmarks, favicon };
}

export async function checkBookmarksPermissions(): Promise<boolean> {
  const state = await checkBookmarkPermissions();
  return state.bookmarks && state.favicon;
}

export async function requestBookmarksPermissions(): Promise<boolean> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
    return false;
  }
  try {
    return Boolean(
      await chrome.permissions.request({ permissions: BOOKMARKS_OPTIONAL_PERMISSIONS })
    );
  } catch {
    return false;
  }
}

export function subscribePermissionChanges(onChange: () => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.permissions) {
    return () => {};
  }
  const matchesTarget = (perms?: chrome.permissions.Permissions): boolean => {
    const list = perms?.permissions;
    if (!Array.isArray(list) || list.length === 0) return true;
    return list.includes(BOOKMARKS_PERMISSION) || list.includes(FAVICON_PERMISSION);
  };
  const handleAdded = (perms: chrome.permissions.Permissions) => {
    if (matchesTarget(perms)) onChange();
  };
  const handleRemoved = (perms: chrome.permissions.Permissions) => {
    if (matchesTarget(perms)) onChange();
  };
  chrome.permissions.onAdded?.addListener(handleAdded);
  chrome.permissions.onRemoved?.addListener(handleRemoved);
  return () => {
    chrome.permissions?.onAdded?.removeListener(handleAdded);
    chrome.permissions?.onRemoved?.removeListener(handleRemoved);
  };
}

export async function fetchBookmarksTree(): Promise<NormalizedBookmarksTree> {
  if (!hasBookmarksApi()) {
    return createEmptyTree();
  }
  const rawTree = await chrome.bookmarks.getTree();
  return normalizeBookmarkTree(rawTree);
}

export async function createBookmark(
  input: CreateBookmarkInput
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  if (!hasBookmarksApi()) {
    throw new Error('Bookmarks API unavailable');
  }
  const normalizedUrl = normalizeBookmarkInputUrl(input.url);
  if (!normalizedUrl.ok) {
    throw new Error(`Invalid bookmark URL (${normalizedUrl.error})`);
  }
  const title = input.title.trim() || extractHostname(normalizedUrl.url) || normalizedUrl.url;
  const details: chrome.bookmarks.CreateDetails = {
    title,
    url: normalizedUrl.url,
  };
  if (input.parentId) details.parentId = input.parentId;
  if (typeof input.index === 'number') details.index = input.index;
  return chrome.bookmarks.create(details);
}

export async function createFolder(
  input: CreateFolderInput
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  if (!hasBookmarksApi()) {
    throw new Error('Bookmarks API unavailable');
  }
  const title = input.title.trim();
  if (!title) {
    throw new Error('Folder title is required');
  }
  const details: chrome.bookmarks.CreateDetails = { title };
  if (input.parentId) details.parentId = input.parentId;
  if (typeof input.index === 'number') details.index = input.index;
  return chrome.bookmarks.create(details);
}

export async function updateBookmarkNode(
  id: string,
  changes: UpdateBookmarkInput
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  if (!hasBookmarksApi()) {
    throw new Error('Bookmarks API unavailable');
  }
  const payload: chrome.bookmarks.UpdateChanges = {};
  if (changes.title !== undefined) {
    const trimmed = changes.title.trim();
    if (!trimmed) {
      throw new Error('Title cannot be empty');
    }
    payload.title = trimmed;
  }
  if (changes.url !== undefined) {
    const normalizedUrl = normalizeBookmarkInputUrl(changes.url);
    if (!normalizedUrl.ok) {
      throw new Error(`Invalid bookmark URL (${normalizedUrl.error})`);
    }
    payload.url = normalizedUrl.url;
  }
  return chrome.bookmarks.update(id, payload);
}

export async function deleteBookmarkNode(
  id: string,
  options?: { confirmNonEmpty?: boolean; node?: BookmarkNode }
): Promise<DeleteBookmarkResult> {
  if (!hasBookmarksApi()) {
    return { deleted: false, requiresConfirmation: false, reason: 'not_found' };
  }
  let target: BookmarkNode | chrome.bookmarks.BookmarkTreeNode | undefined = options?.node;
  if (!target) {
    try {
      const subTree = await chrome.bookmarks.getSubTree(id);
      target = subTree[0];
    } catch {
      target = undefined;
    }
  }
  if (!target) {
    return { deleted: false, requiresConfirmation: false, reason: 'not_found' };
  }
  if (!canModifyNode(target)) {
    return { deleted: false, requiresConfirmation: false, reason: 'unmodifiable' };
  }

  const isFolder = target.url === undefined;
  const children = target.children ?? [];
  const childCount = children.length;

  if (!isFolder || childCount === 0) {
    await chrome.bookmarks.remove(id);
    return {
      deleted: true,
      requiresConfirmation: false,
      method: 'remove',
      childCount: 0,
      bookmarkCount: 0,
    };
  }

  const counts =
    'bookmarkCount' in target
      ? { folders: childCount, bookmarks: target.bookmarkCount }
      : countDescendants(target);

  if (!options?.confirmNonEmpty) {
    return {
      deleted: false,
      requiresConfirmation: true,
      childCount,
      bookmarkCount: counts.bookmarks,
    };
  }

  await chrome.bookmarks.removeTree(id);
  return {
    deleted: true,
    requiresConfirmation: false,
    method: 'removeTree',
    childCount,
    bookmarkCount: counts.bookmarks,
  };
}

export async function moveBookmarkNode(
  id: string,
  destination: MoveBookmarkDestination
): Promise<chrome.bookmarks.BookmarkTreeNode> {
  if (!hasBookmarksApi() || typeof chrome.bookmarks.move !== 'function') {
    throw new Error('Bookmarks move API unavailable');
  }
  const payload: chrome.bookmarks.MoveDestination = {
    parentId: destination.parentId,
  };
  if (typeof destination.index === 'number' && Number.isFinite(destination.index) && destination.index >= 0) {
    payload.index = Math.floor(destination.index);
  }
  return chrome.bookmarks.move(id, payload);
}

export function subscribeBookmarkChanges(onChange: () => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.bookmarks) {
    return () => {};
  }
  const handleCreated = () => onChange();
  const handleRemoved = () => onChange();
  const handleChanged = () => onChange();
  const handleMoved = () => onChange();

  chrome.bookmarks.onCreated?.addListener(handleCreated);
  chrome.bookmarks.onRemoved?.addListener(handleRemoved);
  chrome.bookmarks.onChanged?.addListener(handleChanged);
  chrome.bookmarks.onMoved?.addListener(handleMoved);

  return () => {
    chrome.bookmarks?.onCreated?.removeListener(handleCreated);
    chrome.bookmarks?.onRemoved?.removeListener(handleRemoved);
    chrome.bookmarks?.onChanged?.removeListener(handleChanged);
    chrome.bookmarks?.onMoved?.removeListener(handleMoved);
  };
}
