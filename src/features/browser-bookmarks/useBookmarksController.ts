import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractHostname } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import {
  canDropBookmarkNode,
  canModifyNode,
  checkBookmarkPermissions,
  collectExpandedFolderIds,
  computeMoveDestination,
  createBookmark,
  createFolder,
  deleteBookmarkNode,
  fetchBookmarksTree,
  filterBookmarkTree,
  moveBookmarkNode,
  normalizeBookmarkInputUrl,
  pruneStaleBookmarkIds,
  resolvePinnedBookmarks,
  subscribeBookmarkChanges,
  subscribePermissionChanges,
  updateBookmarkNode,
} from './bookmarksApi';
import { BOOKMARKS_COPY, EMPTY_TREE } from './bookmarksCopy';
import {
  loadCollapsedFolderIds,
  loadPinnedBookmarkIds,
  loadSelectedBookmarkFolders,
  saveCollapsedFolderIds,
  savePinnedBookmarkIds,
  saveSelectedBookmarkFolders,
} from './storage';
import {
  BOOKMARKS_OPTIONAL_PERMISSIONS,
  type BookmarkDropPosition,
  type BookmarkFormState,
  type BookmarkNode,
  type BookmarkPermissionState,
  type FolderDeleteConfirmState,
  type NormalizedBookmarksTree,
} from './types';
import {
  LALY_BOOKMARK_MIME,
  clearActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
} from '../browser-tools/tabDropProtocol';
import {
  createBookmarksFromDrop,
  resolveExternalDropDestination,
} from './bookmarksDropOps';

export function useBookmarksController(lang: Lang, isActive = true) {
  const copy = BOOKMARKS_COPY[lang];
  const [permState, setPermState] = useState<BookmarkPermissionState>({
    checked: false,
    bookmarks: false,
    favicon: false,
  });
  const [grantBusy, setGrantBusy] = useState(false);
  const [permError, setPermError] = useState('');
  const [tree, setTree] = useState<NormalizedBookmarksTree>(EMPTY_TREE);
  const [loadingTree, setLoadingTree] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[] | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);
  const [formState, setFormState] = useState<BookmarkFormState | null>(null);
  const [formError, setFormError] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<FolderDeleteConfirmState | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: BookmarkDropPosition;
  } | null>(null);
  const [moveNotice, setMoveNotice] = useState('');

  const prefsLoadedRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);
  const dirtyRef = useRef(false);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const pinnedIdsRef = useRef<string[]>([]);
  const selectedFoldersRef = useRef<string[] | null>(null);
  const collapsedIdsRef = useRef<string[]>([]);
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moveNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (moveNoticeTimerRef.current !== null) {
        clearTimeout(moveNoticeTimerRef.current);
        moveNoticeTimerRef.current = null;
      }
    };
  }, []);

  const refreshPermissions = useCallback(async () => {
    const next = await checkBookmarkPermissions();
    setPermState(next);
    if (next.bookmarks) setPermError('');
  }, []);

  useEffect(() => {
    void refreshPermissions();
    return subscribePermissionChanges(() => void refreshPermissions());
  }, [refreshPermissions]);

  const loadTreeAndState = useCallback(async () => {
    if (!hasLoadedOnceRef.current) setLoadingTree(true);
    try {
      const [nextTree, basePins, baseFolders, baseCollapsed] = await Promise.all([
        fetchBookmarksTree(),
        prefsLoadedRef.current ? Promise.resolve(pinnedIdsRef.current) : loadPinnedBookmarkIds(),
        prefsLoadedRef.current
          ? Promise.resolve(selectedFoldersRef.current)
          : loadSelectedBookmarkFolders(),
        prefsLoadedRef.current ? Promise.resolve(collapsedIdsRef.current) : loadCollapsedFolderIds(),
      ]);

      const pruned = pruneStaleBookmarkIds(nextTree, {
        pinnedIds: basePins,
        selectedFolderIds: baseFolders,
        collapsedFolderIds: baseCollapsed,
      });

      pinnedIdsRef.current = pruned.pinnedIds;
      selectedFoldersRef.current = pruned.selectedFolderIds;
      collapsedIdsRef.current = pruned.collapsedFolderIds;
      prefsLoadedRef.current = true;
      hasLoadedOnceRef.current = true;
      dirtyRef.current = false;

      setTree(nextTree);
      setPinnedIds(pruned.pinnedIds);
      setSelectedFolderIds(pruned.selectedFolderIds);
      setCollapsedIds(pruned.collapsedFolderIds);
      setActionError('');

      if (pruned.changed) {
        void savePinnedBookmarkIds(pruned.pinnedIds).catch(() => {});
        void saveSelectedBookmarkFolders(pruned.selectedFolderIds).catch(() => {});
        void saveCollapsedFolderIds(pruned.collapsedFolderIds).catch(() => {});
      }
    } catch {
      setActionError(copy.errActionFailed);
    } finally {
      setLoadingTree(false);
    }
  }, [copy.errActionFailed]);

  useEffect(() => {
    if (!permState.bookmarks) {
      hasLoadedOnceRef.current = false;
      dirtyRef.current = false;
      setTree(EMPTY_TREE);
      return;
    }
    if (!isActive) return;
    if (!hasLoadedOnceRef.current || dirtyRef.current) {
      void loadTreeAndState();
    }
    const unsub = subscribeBookmarkChanges(() => {
      if (!isActiveRef.current) {
        dirtyRef.current = true;
        return;
      }
      if (reloadTimerRef.current !== null) clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = setTimeout(() => {
        reloadTimerRef.current = null;
        void loadTreeAndState();
      }, 60);
    });
    return () => {
      unsub();
      if (reloadTimerRef.current !== null) {
        clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
    };
  }, [permState.bookmarks, isActive, loadTreeAndState]);

  useEffect(() => {
    if (!formState && !deleteConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteConfirm && !deleteBusy) setDeleteConfirm(null);
        else if (formState && !formBusy) setFormState(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [formState, formBusy, deleteConfirm, deleteBusy]);

  const handleGrantPermissions = () => {
    if (grantBusy) return;
    if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
      setPermError(copy.permUnavailable);
      return;
    }
    setGrantBusy(true);
    setPermError('');
    try {
      const requestResult = chrome.permissions.request({ permissions: BOOKMARKS_OPTIONAL_PERMISSIONS });
      void Promise.resolve(requestResult)
        .then(async (granted) => {
          if (granted) {
            setPermState({ checked: true, bookmarks: true, favicon: true });
            return;
          }
          const next = await checkBookmarkPermissions();
          setPermState(next);
          if (!next.bookmarks) setPermError(copy.permDenied);
        })
        .catch(() => setPermError(copy.permDenied))
        .finally(() => setGrantBusy(false));
    } catch {
      setPermError(copy.permDenied);
      setGrantBusy(false);
    }
  };

  const creatableFolders = useMemo(
    () => tree.folders.filter((f) => !tree.byId.get(f.id)?.unmodifiable),
    [tree.folders, tree.byId]
  );

  const defaultParentId = useMemo(() => {
    const firstCreatableRoot = tree.roots.find((r) => r.isFolder && !r.unmodifiable);
    const firstModifiable = creatableFolders.find((f) => f.modifiable);
    return firstCreatableRoot?.id ?? firstModifiable?.id ?? creatableFolders[0]?.id ?? '1';
  }, [tree.roots, creatableFolders]);

  const pinnedResolution = useMemo(() => resolvePinnedBookmarks(pinnedIds, tree.byId), [pinnedIds, tree.byId]);
  const pinnedSet = useMemo(() => new Set(pinnedResolution.validIds), [pinnedResolution.validIds]);
  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds]);
  const isSearching = searchQuery.trim().length > 0;
  const filteredRoots = useMemo(
    () => filterBookmarkTree(tree.roots, { query: searchQuery, selectedFolderIds }),
    [tree.roots, searchQuery, selectedFolderIds]
  );
  const searchExpandedSet = useMemo(
    () => (isSearching ? new Set(collectExpandedFolderIds(filteredRoots)) : new Set<string>()),
    [isSearching, filteredRoots]
  );

  const handleToggleCollapse = (folderId: string) => {
    const prev = collapsedIdsRef.current;
    const next = prev.includes(folderId) ? prev.filter((id) => id !== folderId) : [...prev, folderId];
    collapsedIdsRef.current = next;
    setCollapsedIds(next);
    void saveCollapsedFolderIds(next).catch(() => {});
  };

  const handleTogglePin = (bookmarkId: string) => {
    const prev = pinnedIdsRef.current;
    const next = prev.includes(bookmarkId) ? prev.filter((id) => id !== bookmarkId) : [...prev, bookmarkId];
    pinnedIdsRef.current = next;
    setPinnedIds(next);
    void savePinnedBookmarkIds(next).catch(() => {});
  };

  const handleSelectAllFolders = () => {
    selectedFoldersRef.current = null;
    setSelectedFolderIds(null);
    void saveSelectedBookmarkFolders(null).catch(() => {});
  };

  const handleToggleFolderFilter = (folderId: string) => {
    const prev = selectedFoldersRef.current;
    let next: string[] | null;
    if (prev === null) next = [folderId];
    else if (prev.includes(folderId)) {
      const remaining = prev.filter((id) => id !== folderId);
      next = remaining.length === 0 ? null : remaining;
    } else next = [...prev, folderId];
    selectedFoldersRef.current = next;
    setSelectedFolderIds(next);
    void saveSelectedBookmarkFolders(next).catch(() => {});
  };

  const openCreateBookmark = (parentId?: string) => {
    const resolvedParent = parentId && !tree.byId.get(parentId)?.unmodifiable ? parentId : defaultParentId;
    setFormError('');
    setFormState({ mode: 'create-bookmark', parentId: resolvedParent, title: '', url: '' });
  };

  const openCreateFolder = (parentId?: string) => {
    const resolvedParent = parentId && !tree.byId.get(parentId)?.unmodifiable ? parentId : defaultParentId;
    setFormError('');
    setFormState({ mode: 'create-folder', parentId: resolvedParent, title: '', url: '' });
  };

  const openEditNode = (node: BookmarkNode) => {
    if (!canModifyNode(node)) return;
    setFormError('');
    setFormState({
      mode: node.isFolder ? 'edit-folder' : 'edit-bookmark',
      targetId: node.id,
      parentId: node.parentId || defaultParentId,
      title: node.title,
      url: node.url ?? '',
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState || formBusy) return;
    const isBookmarkMode = formState.mode === 'create-bookmark' || formState.mode === 'edit-bookmark';
    if (!isBookmarkMode && !formState.title.trim()) {
      setFormError(copy.errTitleRequired);
      return;
    }
    let normalizedInputUrl = formState.url;
    if (isBookmarkMode) {
      const check = normalizeBookmarkInputUrl(formState.url);
      if (!check.ok) {
        setFormError(
          check.error === 'empty'
            ? copy.errUrlEmpty
            : check.error === 'invalid_scheme'
              ? copy.errUrlScheme
              : copy.errUrlInvalid
        );
        return;
      }
      normalizedInputUrl = check.url;
    }
    setFormBusy(true);
    setFormError('');
    try {
      if (formState.mode === 'create-bookmark') {
        await createBookmark({ parentId: formState.parentId, title: formState.title, url: normalizedInputUrl });
      } else if (formState.mode === 'create-folder') {
        await createFolder({ parentId: formState.parentId, title: formState.title });
      } else if (formState.mode === 'edit-bookmark' && formState.targetId) {
        await updateBookmarkNode(formState.targetId, {
          title: formState.title.trim() || extractHostname(normalizedInputUrl) || normalizedInputUrl,
          url: normalizedInputUrl,
        });
      } else if (formState.mode === 'edit-folder' && formState.targetId) {
        await updateBookmarkNode(formState.targetId, { title: formState.title });
      }
      setFormState(null);
      await loadTreeAndState();
    } catch {
      setFormError(copy.errActionFailed);
    } finally {
      setFormBusy(false);
    }
  };

  const handleRequestDelete = async (node: BookmarkNode) => {
    const targetNode = tree.byId.get(node.id) ?? node;
    if (!canModifyNode(targetNode)) return;
    setActionError('');
    if (targetNode.isFolder && targetNode.childCount > 0) {
      setDeleteConfirm({
        id: targetNode.id,
        title: targetNode.title,
        childCount: targetNode.childCount,
        bookmarkCount: targetNode.bookmarkCount,
      });
      return;
    }
    try {
      const result = await deleteBookmarkNode(targetNode.id, { node: targetNode });
      if (result.requiresConfirmation) {
        setDeleteConfirm({
          id: targetNode.id,
          title: targetNode.title,
          childCount: result.childCount ?? targetNode.childCount,
          bookmarkCount: result.bookmarkCount ?? targetNode.bookmarkCount,
        });
        return;
      }
      if (result.deleted) await loadTreeAndState();
    } catch {
      setActionError(copy.errActionFailed);
    }
  };

  const handleConfirmFolderDelete = async () => {
    if (!deleteConfirm || deleteBusy) return;
    setDeleteBusy(true);
    setActionError('');
    try {
      const result = await deleteBookmarkNode(deleteConfirm.id, { confirmNonEmpty: true });
      setDeleteConfirm(null);
      if (result.deleted) await loadTreeAndState();
      else setActionError(copy.errActionFailed);
    } catch {
      setDeleteConfirm(null);
      setActionError(copy.errActionFailed);
    } finally {
      setDeleteBusy(false);
    }
  };

  const resolveDropPosition = (
    e: React.DragEvent<HTMLElement>,
    node: BookmarkNode,
    modifiable: boolean
  ): BookmarkDropPosition => {
    if (node.isFolder && !modifiable) return 'inside';
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    if (node.isFolder) {
      if (relY < 0.25) return 'before';
      if (relY > 0.75) return 'after';
      return 'inside';
    }
    return relY < 0.5 ? 'before' : 'after';
  };

  const showTimedNotice = (message: string) => {
    setMoveNotice(message);
    if (moveNoticeTimerRef.current !== null) clearTimeout(moveNoticeTimerRef.current);
    moveNoticeTimerRef.current = setTimeout(() => {
      moveNoticeTimerRef.current = null;
      setMoveNotice('');
    }, 2400);
  };

  const handleRowDragStart = (e: React.DragEvent<HTMLElement>, node: BookmarkNode) => {
    if (!canModifyNode(node)) {
      e.preventDefault();
      return;
    }
    setDraggedId(node.id);
    setDropTarget(null);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData(LALY_BOOKMARK_MIME, node.id);
      e.dataTransfer.setData('text/plain', node.id);
    } catch {
      // Ignore synthetic dragEvent without writable dataTransfer
    }
  };

  const handleRowDragOver = (
    e: React.DragEvent<HTMLElement>,
    node: BookmarkNode,
    modifiable: boolean
  ) => {
    const activeSourceId = draggedId || e.dataTransfer?.getData('text/plain') || '';
    const isInternalBookmark = Boolean(activeSourceId && tree.byId.has(activeSourceId));
    const position = resolveDropPosition(e, node, modifiable);
    if (isInternalBookmark) {
      if (!canDropBookmarkNode(tree, activeSourceId, node.id, position)) {
        if (dropTarget?.id === node.id) setDropTarget(null);
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      if (dropTarget?.id !== node.id || dropTarget.position !== position) {
        setDropTarget({ id: node.id, position });
      }
      return;
    }

    if (!hasTabOrUrlDragTypes(e)) return;
    if (!resolveExternalDropDestination(tree, node, position)) {
      if (dropTarget?.id === node.id) setDropTarget(null);
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    if (dropTarget?.id !== node.id || dropTarget.position !== position) {
      setDropTarget({ id: node.id, position });
    }
  };

  const handleRowDragLeave = (e: React.DragEvent<HTMLElement>, nodeId: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dropTarget?.id === nodeId) setDropTarget(null);
  };

  const handleRowDragEnd = () => {
    setDraggedId(null);
    setDropTarget(null);
  };

  const handleRowDrop = async (
    e: React.DragEvent<HTMLElement>,
    node: BookmarkNode,
    modifiable: boolean
  ) => {
    e.preventDefault();
    const sourceId = draggedId || e.dataTransfer?.getData('text/plain') || '';
    const position = resolveDropPosition(e, node, modifiable);
    setDraggedId(null);
    setDropTarget(null);

    const expandFolder = (folderId: string) => {
      if (!collapsedIdsRef.current.includes(folderId)) return;
      const nextCollapsed = collapsedIdsRef.current.filter((id) => id !== folderId);
      collapsedIdsRef.current = nextCollapsed;
      setCollapsedIds(nextCollapsed);
      void saveCollapsedFolderIds(nextCollapsed).catch(() => {});
    };

    if (sourceId && tree.byId.has(sourceId)) {
      const destination = computeMoveDestination(tree, sourceId, node.id, position);
      if (!destination) return;
      setActionError('');
      try {
        await moveBookmarkNode(sourceId, destination);
        expandFolder(destination.parentId);
        await loadTreeAndState();
        showTimedNotice(copy.moveSuccessNotice);
      } catch {
        setActionError(copy.errActionFailed);
      }
      return;
    }

    const payload = readTabDropPayload(e);
    clearActiveInternalDrag();
    const externalDest = payload ? resolveExternalDropDestination(tree, node, position) : null;
    if (!payload || !externalDest) return;
    setActionError('');
    try {
      const res = await createBookmarksFromDrop(payload, externalDest);
      expandFolder(externalDest.parentId);
      await loadTreeAndState();
      if (res.created > 0) showTimedNotice(copy.dropSavedNotice(res.created));
      else setActionError(copy.errActionFailed);
    } catch {
      setActionError(copy.errActionFailed);
    }
  };

  return {
    copy, permState, grantBusy, permError, tree, loadingTree, searchQuery, setSearchQuery,
    selectedFolderIds, formState, setFormState, formError, formBusy, deleteConfirm, setDeleteConfirm,
    deleteBusy, actionError, setActionError, draggedId, dropTarget, moveNotice, setMoveNotice,
    creatableFolders, pinnedResolution, pinnedSet, collapsedSet, isSearching, filteredRoots,
    searchExpandedSet, handleGrantPermissions, handleToggleCollapse, handleTogglePin,
    handleSelectAllFolders, handleToggleFolderFilter, openCreateBookmark, openCreateFolder,
    openEditNode, handleFormSubmit, handleRequestDelete, handleConfirmFolderDelete,
    handleRowDragStart, handleRowDragOver, handleRowDragLeave, handleRowDragEnd, handleRowDrop,
  };
}
