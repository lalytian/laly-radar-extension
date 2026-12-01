import { normalizeSearch } from '../../lib/format';
import { extractHostname } from '../../lib/vendorIcons';
import {
  BOOKMARKS_OPTIONAL_PERMISSIONS,
  BOOKMARKS_PERMISSION,
  FAVICON_PERMISSION,
  type BookmarkFilterOptions,
  type BookmarkDropPosition,
  type BookmarkFolderMeta,
  type BookmarkFolderType,
  type BookmarkNode,
  type BookmarkPermissionState,
  type CreateBookmarkInput,
  type CreateFolderInput,
  type DeleteBookmarkResult,
  type MoveBookmarkDestination,
  type NormalizedBookmarksTree,
  type NormalizedUrlResult,
  type PinnedBookmarksResolution,
  type UpdateBookmarkInput,
} from './types';

function createEmptyTree(): NormalizedBookmarksTree {
  return {
    roots: [],
    byId: new Map(),
    flatBookmarks: [],
    flatFolders: [],
    folders: [],
    totalBookmarks: 0,
    totalFolders: 0,
  };
}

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

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function buildBookmarkFaviconUrl(
  url?: string | null,
  hasFaviconPermission: boolean = false,
  size: number = 32
): string | null {
  if (!hasFaviconPermission) return null;
  const trimmed = String(url ?? '').trim();
  if (!trimmed || hasControlChars(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }
  if (typeof chrome === 'undefined' || typeof chrome.runtime?.getURL !== 'function') {
    return null;
  }
  const base = chrome.runtime.getURL('/_favicon/');
  if (!base) return null;
  const safeSize = Number.isFinite(size) ? Math.max(1, Math.round(size)) : 32;
  return `${base}?pageUrl=${encodeURIComponent(trimmed)}&size=${safeSize}`;
}

export function normalizeBookmarkInputUrl(rawUrl: string): NormalizedUrlResult {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'empty' };
  }
  if (hasControlChars(trimmed)) {
    return { ok: false, error: 'invalid_url' };
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'invalid_scheme' };
    }
    if (!parsed.hostname || !/^https?:\/\//i.test(parsed.href)) {
      return { ok: false, error: 'invalid_url' };
    }
    return { ok: true, url: parsed.href };
  } catch {
    return { ok: false, error: 'invalid_url' };
  }
}

export function canModifyNode(
  node: Pick<BookmarkNode | chrome.bookmarks.BookmarkTreeNode, 'id' | 'parentId' | 'unmodifiable'>
): boolean {
  return Boolean(node.id && node.id !== '0' && node.parentId && node.parentId !== '0' && !node.unmodifiable);
}

function isFolderType(value: unknown): value is BookmarkFolderType {
  return value === 'bookmarks-bar' || value === 'other' || value === 'mobile' || value === 'managed';
}

export function countDescendants(node: {
  url?: string;
  children?: ReadonlyArray<{ url?: string; children?: ReadonlyArray<unknown> }>;
}): { folders: number; bookmarks: number } {
  const children = node.children ?? [];
  let folders = 0;
  let bookmarks = 0;
  for (const child of children) {
    if (child.url === undefined) {
      folders += 1;
      const nested = countDescendants(
        child as { url?: string; children?: ReadonlyArray<{ url?: string; children?: ReadonlyArray<unknown> }> }
      );
      folders += nested.folders;
      bookmarks += nested.bookmarks;
    } else {
      bookmarks += 1;
    }
  }
  return { folders, bookmarks };
}

export function normalizeBookmarkTree(
  rawTree: chrome.bookmarks.BookmarkTreeNode[]
): NormalizedBookmarksTree {
  if (!Array.isArray(rawTree) || rawTree.length === 0) {
    return createEmptyTree();
  }

  const rootNodes: chrome.bookmarks.BookmarkTreeNode[] = [];
  for (const top of rawTree) {
    if (top.id === '0' && top.url === undefined) {
      if (Array.isArray(top.children)) {
        rootNodes.push(...top.children);
      }
    } else {
      rootNodes.push(top);
    }
  }

  const byId = new Map<string, BookmarkNode>();
  const flatBookmarks: BookmarkNode[] = [];
  const flatFolders: BookmarkNode[] = [];
  const folders: BookmarkFolderMeta[] = [];

  const visit = (
    raw: chrome.bookmarks.BookmarkTreeNode,
    depth: number,
    ancestorPath: string[]
  ): BookmarkNode => {
    const isFolder = raw.url === undefined;
    const title = String(raw.title ?? '').trim() || (isFolder ? 'Untitled Folder' : raw.url || 'Untitled');
    const unmodifiable = raw.unmodifiable === 'managed';
    const nextPath = isFolder ? [...ancestorPath, title] : ancestorPath;

    const children: BookmarkNode[] = isFolder && Array.isArray(raw.children)
      ? raw.children.map((child) => visit(child, depth + 1, nextPath))
      : [];

    const bookmarkCount = isFolder
      ? children.reduce((sum, child) => sum + child.bookmarkCount, 0)
      : 1;

    const node: BookmarkNode = {
      id: raw.id,
      parentId: raw.parentId,
      index: raw.index,
      title,
      url: raw.url,
      isFolder,
      children,
      dateAdded: raw.dateAdded,
      dateGroupModified: raw.dateGroupModified,
      dateLastUsed: raw.dateLastUsed,
      folderType: isFolderType(raw.folderType) ? raw.folderType : undefined,
      unmodifiable,
      depth,
      childCount: children.length,
      bookmarkCount,
    };

    byId.set(node.id, node);
    if (isFolder) {
      flatFolders.push(node);
      folders.push({
        id: node.id,
        parentId: node.parentId,
        title: node.title,
        depth: node.depth,
        pathLabel: nextPath.join(' / '),
        childCount: node.childCount,
        bookmarkCount: node.bookmarkCount,
        modifiable: canModifyNode(node),
      });
    } else {
      flatBookmarks.push(node);
    }
    return node;
  };

  const roots = rootNodes.map((node) => visit(node, 0, []));
  return {
    roots,
    byId,
    flatBookmarks,
    flatFolders,
    folders,
    totalBookmarks: flatBookmarks.length,
    totalFolders: flatFolders.length,
  };
}

export async function fetchBookmarksTree(): Promise<NormalizedBookmarksTree> {
  if (!hasBookmarksApi()) {
    return createEmptyTree();
  }
  const rawTree = await chrome.bookmarks.getTree();
  return normalizeBookmarkTree(rawTree);
}

function recalculateSubtreeCounts(node: BookmarkNode, children: BookmarkNode[]): BookmarkNode {
  const bookmarkCount = node.isFolder
    ? children.reduce((sum, child) => sum + child.bookmarkCount, 0)
    : 1;
  return {
    ...node,
    children,
    childCount: children.length,
    bookmarkCount,
  };
}

function filterBySelectedFolders(nodes: BookmarkNode[], selectedSet: Set<string>): BookmarkNode[] {
  const out: BookmarkNode[] = [];
  for (const node of nodes) {
    if (!node.isFolder) continue;
    if (selectedSet.has(node.id)) {
      out.push(node);
      continue;
    }
    const matchingChildFolders = filterBySelectedFolders(node.children, selectedSet);
    if (matchingChildFolders.length > 0) {
      out.push(recalculateSubtreeCounts(node, matchingChildFolders));
    }
  }
  return out;
}

function filterBySearchQuery(nodes: BookmarkNode[], q: string): BookmarkNode[] {
  const out: BookmarkNode[] = [];
  for (const node of nodes) {
    if (!node.isFolder) {
      const titleMatch = normalizeSearch(node.title).includes(q);
      const urlMatch = normalizeSearch(node.url ?? '').includes(q);
      if (titleMatch || urlMatch) {
        out.push(node);
      }
      continue;
    }

    const matchedChildren = filterBySearchQuery(node.children, q);
    const folderTitleMatch = normalizeSearch(node.title).includes(q);
    if (matchedChildren.length > 0 || folderTitleMatch) {
      out.push(recalculateSubtreeCounts(node, matchedChildren));
    }
  }
  return out;
}

export function filterBookmarkTree(
  roots: BookmarkNode[],
  options?: BookmarkFilterOptions
): BookmarkNode[] {
  let current = roots;
  const selected = options?.selectedFolderIds;
  if (selected !== null && selected !== undefined) {
    if (selected.length === 0) {
      return [];
    }
    current = filterBySelectedFolders(current, new Set(selected));
  }

  const q = normalizeSearch(options?.query ?? '');
  if (!q) {
    return current;
  }
  return filterBySearchQuery(current, q);
}

export function collectExpandedFolderIds(nodes: BookmarkNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: BookmarkNode[]) => {
    for (const node of list) {
      if (node.isFolder) {
        ids.push(node.id);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return ids;
}

export function resolvePinnedBookmarks(
  pinnedIds: string[],
  byId: Map<string, BookmarkNode>
): PinnedBookmarksResolution {
  const items: BookmarkNode[] = [];
  const validIds: string[] = [];
  const staleIds: string[] = [];
  const seen = new Set<string>();

  for (const id of pinnedIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (node && !node.isFolder && Boolean(node.url)) {
      items.push(node);
      validIds.push(id);
    } else {
      staleIds.push(id);
    }
  }

  return { items, validIds, staleIds };
}

export function pruneStaleBookmarkIds(
  tree: NormalizedBookmarksTree,
  state: {
    pinnedIds: string[];
    selectedFolderIds: string[] | null;
    collapsedFolderIds: string[];
  }
): {
  pinnedIds: string[];
  selectedFolderIds: string[] | null;
  collapsedFolderIds: string[];
  changed: boolean;
} {
  const pinnedRes = resolvePinnedBookmarks(state.pinnedIds, tree.byId);
  const validCollapsed = state.collapsedFolderIds.filter((id) => {
    const node = tree.byId.get(id);
    return Boolean(node && node.isFolder);
  });

  let validSelected: string[] | null = state.selectedFolderIds;
  if (Array.isArray(state.selectedFolderIds)) {
    const filtered = state.selectedFolderIds.filter((id) => {
      const node = tree.byId.get(id);
      return Boolean(node && node.isFolder);
    });
    if (state.selectedFolderIds.length > 0 && filtered.length === 0) {
      validSelected = null;
    } else {
      validSelected = filtered;
    }
  }

  const changed =
    pinnedRes.staleIds.length > 0 ||
    validCollapsed.length !== state.collapsedFolderIds.length ||
    (Array.isArray(state.selectedFolderIds) &&
      (validSelected === null || validSelected.length !== state.selectedFolderIds.length));

  return {
    pinnedIds: pinnedRes.validIds,
    selectedFolderIds: validSelected,
    collapsedFolderIds: validCollapsed,
    changed,
  };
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

export function isDescendantFolder(
  tree: NormalizedBookmarksTree,
  ancestorId: string,
  candidateId: string
): boolean {
  if (!ancestorId || !candidateId) return false;
  if (ancestorId === candidateId) return true;
  const visited = new Set<string>();
  let cursor = tree.byId.get(candidateId);
  while (cursor && cursor.parentId && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    if (cursor.parentId === ancestorId) {
      return true;
    }
    cursor = tree.byId.get(cursor.parentId);
  }
  return false;
}

export function canDropBookmarkNode(
  tree: NormalizedBookmarksTree,
  sourceId: string,
  targetId: string,
  position: BookmarkDropPosition
): boolean {
  if (!sourceId || !targetId || sourceId === targetId) return false;
  const source = tree.byId.get(sourceId);
  const target = tree.byId.get(targetId);
  if (!source || !target) return false;
  if (!canModifyNode(source)) return false;

  if (source.isFolder && isDescendantFolder(tree, sourceId, targetId)) {
    return false;
  }

  if (position === 'inside') {
    return target.isFolder && !target.unmodifiable;
  }

  if (!canModifyNode(target) || !target.parentId) {
    return false;
  }
  const parent = tree.byId.get(target.parentId);
  if (parent?.unmodifiable) {
    return false;
  }
  return true;
}

export function computeMoveDestination(
  tree: NormalizedBookmarksTree,
  sourceId: string,
  targetId: string,
  position: BookmarkDropPosition
): MoveBookmarkDestination | null {
  if (!canDropBookmarkNode(tree, sourceId, targetId, position)) {
    return null;
  }
  const source = tree.byId.get(sourceId);
  const target = tree.byId.get(targetId);
  if (!source || !target) return null;

  if (position === 'inside') {
    return { parentId: targetId };
  }

  const parentId = target.parentId!;
  const siblings = tree.byId.get(parentId)?.children ?? [];
  const foundTargetIdx = siblings.findIndex((child) => child.id === targetId);
  const targetIdx = foundTargetIdx >= 0 ? foundTargetIdx : (target.index ?? 0);
  let desiredIndex = position === 'before' ? targetIdx : targetIdx + 1;

  if (source.parentId === parentId) {
    const foundSourceIdx = siblings.findIndex((child) => child.id === sourceId);
    const sourceIdx = foundSourceIdx >= 0 ? foundSourceIdx : (source.index ?? -1);
    if (sourceIdx >= 0 && sourceIdx < desiredIndex) {
      desiredIndex -= 1;
    }
  }

  return {
    parentId,
    index: Math.max(0, desiredIndex),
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
