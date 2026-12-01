import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronRight,
  ExternalLink,
  Filter,
  Folder,
  FolderPlus,
  GripVertical,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import { formatVendorInitial, openExternalUrl, safeUrl } from '../../lib/format';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import {
  buildBookmarkFaviconUrl,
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

interface BookmarksCopy {
  permTitle: string;
  permDesc: string;
  permBulletTree: string;
  permBulletFavicon: string;
  permBulletLocal: string;
  permGrantBtn: string;
  permGranting: string;
  permDenied: string;
  permUnavailable: string;
  pinnedTitle: string;
  pinnedEmpty: string;
  unpinLabel: string;
  pinLabel: string;
  newBookmarkBtn: string;
  newFolderBtn: string;
  filterBtn: string;
  filterAllBtn: string;
  filterEmptyFolders: string;
  searchPlaceholder: string;
  clearSearchLabel: string;
  statsSummary: (bookmarks: number, folders: number) => string;
  emptyTree: string;
  emptySearch: string;
  addInsideLabel: string;
  editLabel: string;
  deleteLabel: string;
  openLabel: string;
  modalCreateBookmark: string;
  modalCreateFolder: string;
  modalEditBookmark: string;
  modalEditFolder: string;
  fieldTitle: string;
  fieldTitlePlaceholder: string;
  fieldFolderPlaceholder: string;
  fieldUrl: string;
  fieldUrlPlaceholder: string;
  fieldParent: string;
  btnCancel: string;
  btnSave: string;
  errTitleRequired: string;
  errUrlEmpty: string;
  errUrlScheme: string;
  errUrlInvalid: string;
  errActionFailed: string;
  confirmDeleteTitle: string;
  confirmDeleteDesc: (title: string, children: number, bookmarks: number) => string;
  confirmDeleteBtn: string;
  loadingLabel: string;
  dragHandleLabel: string;
  moveSuccessNotice: string;
  lalyFavAddLabel: string;
  lalyFavRemoveLabel: string;
}

const COPY: Record<Lang, BookmarksCopy> = {
  zh: {
    permTitle: '启用 Chrome 浏览器书签管理',
    permDesc: '按需申请只读/管理书签与网站图标权限，不修改必选权限，所有置顶与筛选配置均保存在本地。',
    permBulletTree: '读取与管理原生 Chrome 书签树，并与书签栏实时双向同步',
    permBulletFavicon: '加载真实网站图标（异常自动降级为域名彩色首字母徽章）',
    permBulletLocal: '随时可在浏览器扩展权限设置中收回授权',
    permGrantBtn: '一键授权启用书签树',
    permGranting: '等待浏览器授权...',
    permDenied: '未获得书签权限，请在弹出的浏览器确认框中点击“允许”后再试。',
    permUnavailable: '当前环境不支持 chrome.permissions.request，请在 Chrome 扩展侧边栏中打开。',
    pinnedTitle: '置顶常用',
    pinnedEmpty: '点击任意书签右侧图钉，即可固定到此处快速直达',
    unpinLabel: '取消置顶',
    pinLabel: '置顶到常用',
    newBookmarkBtn: '新建书签',
    newFolderBtn: '新建文件夹',
    filterBtn: '目录筛选',
    filterAllBtn: '全部目录',
    filterEmptyFolders: '暂无可选文件夹',
    searchPlaceholder: '搜索书签标题或网址...',
    clearSearchLabel: '清除搜索',
    statsSummary: (bookmarks, folders) => `${bookmarks} 个书签 · ${folders} 个文件夹`,
    emptyTree: '暂无书签，可点击上方按钮新建书签或文件夹。',
    emptySearch: '没有匹配的书签或文件夹。',
    addInsideLabel: '在此文件夹下新建书签',
    editLabel: '重命名 / 编辑',
    deleteLabel: '删除',
    openLabel: '打开链接',
    modalCreateBookmark: '新建书签',
    modalCreateFolder: '新建文件夹',
    modalEditBookmark: '编辑书签',
    modalEditFolder: '重命名文件夹',
    fieldTitle: '名称',
    fieldTitlePlaceholder: '输入书签名称（留空则使用域名）',
    fieldFolderPlaceholder: '输入文件夹名称',
    fieldUrl: '网址',
    fieldUrlPlaceholder: 'https://example.com',
    fieldParent: '所在目录',
    btnCancel: '取消',
    btnSave: '保存',
    errTitleRequired: '请输入文件夹名称。',
    errUrlEmpty: '请输入书签网址。',
    errUrlScheme: '仅支持 http:// 或 https:// 网址。',
    errUrlInvalid: '网址格式无效，请检查后重试。',
    errActionFailed: '操作失败，请检查权限或重试。',
    confirmDeleteTitle: '确认删除非空文件夹？',
    confirmDeleteDesc: (title, children, bookmarks) =>
      `文件夹「${title}」内含 ${children} 个直接子项（共 ${bookmarks} 个书签），删除后将同步移除原生书签中的全部内容且不可撤销。`,
    confirmDeleteBtn: '确认删除全部内容',
    loadingLabel: '正在读取书签树...',
    dragHandleLabel: '拖拽移动书签或调整顺序',
    moveSuccessNotice: '已迁移书签位置',
    lalyFavAddLabel: '加入 Laly 收藏',
    lalyFavRemoveLabel: '移出 Laly 收藏',
  },
  en: {
    permTitle: 'Enable Chrome Bookmarks Manager',
    permDesc:
      'Requests optional bookmarks and favicon permissions on demand. Required manifest permissions stay unchanged and pins/filters stay local.',
    permBulletTree: 'Browse, search, and manage Chrome bookmarks with live two-way sync',
    permBulletFavicon: 'Display real site favicons with deterministic initial badge fallback',
    permBulletLocal: 'Revocable anytime from Chrome extension permissions',
    permGrantBtn: 'Authorize Bookmarks Access',
    permGranting: 'Waiting for permission...',
    permDenied: 'Bookmarks permission was not granted. Please allow the prompt to continue.',
    permUnavailable: 'chrome.permissions.request is unavailable in this environment.',
    pinnedTitle: 'Pinned',
    pinnedEmpty: 'Pin frequent bookmarks for quick one-click access',
    unpinLabel: 'Unpin bookmark',
    pinLabel: 'Pin to quick strip',
    newBookmarkBtn: 'New Bookmark',
    newFolderBtn: 'New Folder',
    filterBtn: 'Folders',
    filterAllBtn: 'All Folders',
    filterEmptyFolders: 'No folders available',
    searchPlaceholder: 'Search bookmark title or URL...',
    clearSearchLabel: 'Clear search',
    statsSummary: (bookmarks, folders) => `${bookmarks} bookmarks · ${folders} folders`,
    emptyTree: 'No bookmarks yet. Create a bookmark or folder above.',
    emptySearch: 'No matching bookmarks or folders.',
    addInsideLabel: 'Add bookmark in this folder',
    editLabel: 'Edit',
    deleteLabel: 'Delete',
    openLabel: 'Open link',
    modalCreateBookmark: 'New Bookmark',
    modalCreateFolder: 'New Folder',
    modalEditBookmark: 'Edit Bookmark',
    modalEditFolder: 'Rename Folder',
    fieldTitle: 'Title',
    fieldTitlePlaceholder: 'Bookmark title (defaults to domain)',
    fieldFolderPlaceholder: 'Folder name',
    fieldUrl: 'URL',
    fieldUrlPlaceholder: 'https://example.com',
    fieldParent: 'Parent Folder',
    btnCancel: 'Cancel',
    btnSave: 'Save',
    errTitleRequired: 'Folder title is required.',
    errUrlEmpty: 'Bookmark URL is required.',
    errUrlScheme: 'Only http:// and https:// URLs are supported.',
    errUrlInvalid: 'Invalid URL format.',
    errActionFailed: 'Operation failed. Please try again.',
    confirmDeleteTitle: 'Delete non-empty folder?',
    confirmDeleteDesc: (title, children, bookmarks) =>
      `Folder "${title}" contains ${children} direct item(s) (${bookmarks} bookmark(s) total). Deleting it will permanently remove everything from Chrome bookmarks.`,
    confirmDeleteBtn: 'Delete Folder & Contents',
    loadingLabel: 'Loading bookmarks...',
    dragHandleLabel: 'Drag to move or reorder',
    moveSuccessNotice: 'Bookmark moved',
    lalyFavAddLabel: 'Save to Laly Favorites',
    lalyFavRemoveLabel: 'Remove from Laly Favorites',
  },
};

const EMPTY_TREE: NormalizedBookmarksTree = {
  roots: [],
  byId: new Map(),
  flatBookmarks: [],
  flatFolders: [],
  folders: [],
  totalBookmarks: 0,
  totalFolders: 0,
};

interface BookmarkFaviconProps {
  title: string;
  url?: string;
  hasFaviconPermission: boolean;
  sizeClass?: string;
}

const BookmarkFavicon: React.FC<BookmarkFaviconProps> = ({
  title,
  url,
  hasFaviconPermission,
  sizeClass = 'h-5 w-5',
}) => {
  const faviconUrl = useMemo(
    () => buildBookmarkFaviconUrl(url, hasFaviconPermission, 32),
    [url, hasFaviconPermission]
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [faviconUrl]);

  if (faviconUrl && !failed) {
    return (
      <img
        src={faviconUrl}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded border object-cover`}
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(url);
  const palette = getDeterministicBrandColor(host || title);
  const initial = formatVendorInitial(title || host);

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded border text-[10px] font-bold select-none`}
      style={{
        background: palette.bg,
        color: palette.fg,
        borderColor: palette.ring,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
};

export interface BookmarksViewProps {
  lang: Lang;
  favoritedUrlSet?: Set<string>;
  onToggleLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
}

export function BookmarksView({
  lang,
  favoritedUrlSet,
  onToggleLalyFavorite,
}: BookmarksViewProps): React.JSX.Element {
  const copy = COPY[lang];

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

  const [filterOpen, setFilterOpen] = useState(false);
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

  const { refs: filterRefs, floatingStyles: filterFloatingStyles } = useFloating({
    open: filterOpen,
    onOpenChange: setFilterOpen,
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  const refreshPermissions = useCallback(async () => {
    const next = await checkBookmarkPermissions();
    setPermState(next);
    if (next.bookmarks) {
      setPermError('');
    }
  }, []);

  useEffect(() => {
    void refreshPermissions();
    const unsub = subscribePermissionChanges(() => {
      void refreshPermissions();
    });
    return unsub;
  }, [refreshPermissions]);

  const loadTreeAndState = useCallback(async () => {
    setLoadingTree(true);
    try {
      const [nextTree, basePins, baseFolders, baseCollapsed] = await Promise.all([
        fetchBookmarksTree(),
        prefsLoadedRef.current ? Promise.resolve(pinnedIdsRef.current) : loadPinnedBookmarkIds(),
        prefsLoadedRef.current
          ? Promise.resolve(selectedFoldersRef.current)
          : loadSelectedBookmarkFolders(),
        prefsLoadedRef.current
          ? Promise.resolve(collapsedIdsRef.current)
          : loadCollapsedFolderIds(),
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
      setTree(EMPTY_TREE);
      return;
    }
    void loadTreeAndState();
    const unsub = subscribeBookmarkChanges(() => {
      if (reloadTimerRef.current !== null) {
        clearTimeout(reloadTimerRef.current);
      }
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
  }, [permState.bookmarks, loadTreeAndState]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      const floatingEl = filterRefs.floating.current;
      const refEl = filterRefs.reference.current as Node | null;
      if (floatingEl && target && floatingEl.contains(target)) return;
      if (refEl && target && refEl.contains(target)) return;
      setFilterOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen, filterRefs.floating, filterRefs.reference]);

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
      const requestResult = chrome.permissions.request({
        permissions: BOOKMARKS_OPTIONAL_PERMISSIONS,
      });
      void Promise.resolve(requestResult)
        .then(async (granted) => {
          if (granted) {
            setPermState({ checked: true, bookmarks: true, favicon: true });
            return;
          }
          const next = await checkBookmarkPermissions();
          setPermState(next);
          if (!next.bookmarks) {
            setPermError(copy.permDenied);
          }
        })
        .catch(() => {
          setPermError(copy.permDenied);
        })
        .finally(() => {
          setGrantBusy(false);
        });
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

  const pinnedResolution = useMemo(
    () => resolvePinnedBookmarks(pinnedIds, tree.byId),
    [pinnedIds, tree.byId]
  );

  const pinnedSet = useMemo(() => new Set(pinnedResolution.validIds), [pinnedResolution.validIds]);
  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds]);
  const isSearching = searchQuery.trim().length > 0;

  const filteredRoots = useMemo(
    () =>
      filterBookmarkTree(tree.roots, {
        query: searchQuery,
        selectedFolderIds,
      }),
    [tree.roots, searchQuery, selectedFolderIds]
  );

  const searchExpandedSet = useMemo(
    () => (isSearching ? new Set(collectExpandedFolderIds(filteredRoots)) : new Set<string>()),
    [isSearching, filteredRoots]
  );

  const handleToggleCollapse = (folderId: string) => {
    const prev = collapsedIdsRef.current;
    const exists = prev.includes(folderId);
    const next = exists ? prev.filter((id) => id !== folderId) : [...prev, folderId];
    collapsedIdsRef.current = next;
    setCollapsedIds(next);
    void saveCollapsedFolderIds(next).catch(() => {});
  };

  const handleTogglePin = (bookmarkId: string) => {
    const prev = pinnedIdsRef.current;
    const exists = prev.includes(bookmarkId);
    const next = exists ? prev.filter((id) => id !== bookmarkId) : [...prev, bookmarkId];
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
    if (prev === null) {
      next = [folderId];
    } else if (prev.includes(folderId)) {
      const remaining = prev.filter((id) => id !== folderId);
      next = remaining.length === 0 ? null : remaining;
    } else {
      next = [...prev, folderId];
    }
    selectedFoldersRef.current = next;
    setSelectedFolderIds(next);
    void saveSelectedBookmarkFolders(next).catch(() => {});
  };

  const openCreateBookmark = (parentId?: string) => {
    const resolvedParent =
      parentId && !tree.byId.get(parentId)?.unmodifiable ? parentId : defaultParentId;
    setFormError('');
    setFormState({
      mode: 'create-bookmark',
      parentId: resolvedParent,
      title: '',
      url: '',
    });
  };

  const openCreateFolder = (parentId?: string) => {
    const resolvedParent =
      parentId && !tree.byId.get(parentId)?.unmodifiable ? parentId : defaultParentId;
    setFormError('');
    setFormState({
      mode: 'create-folder',
      parentId: resolvedParent,
      title: '',
      url: '',
    });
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

    const isBookmarkMode =
      formState.mode === 'create-bookmark' || formState.mode === 'edit-bookmark';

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
        await createBookmark({
          parentId: formState.parentId,
          title: formState.title,
          url: normalizedInputUrl,
        });
      } else if (formState.mode === 'create-folder') {
        await createFolder({
          parentId: formState.parentId,
          title: formState.title,
        });
      } else if (formState.mode === 'edit-bookmark' && formState.targetId) {
        await updateBookmarkNode(formState.targetId, {
          title:
            formState.title.trim() ||
            extractHostname(normalizedInputUrl) ||
            normalizedInputUrl,
          url: normalizedInputUrl,
        });
      } else if (formState.mode === 'edit-folder' && formState.targetId) {
        await updateBookmarkNode(formState.targetId, {
          title: formState.title,
        });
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
      if (result.deleted) {
        await loadTreeAndState();
      }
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
      if (result.deleted) {
        setDeleteConfirm(null);
        await loadTreeAndState();
      } else {
        setDeleteConfirm(null);
        setActionError(copy.errActionFailed);
      }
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
    if (node.isFolder && !modifiable) {
      return 'inside';
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    if (node.isFolder) {
      if (relY < 0.25) return 'before';
      if (relY > 0.75) return 'after';
      return 'inside';
    }
    return relY < 0.5 ? 'before' : 'after';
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
    if (!activeSourceId) return;
    const position = resolveDropPosition(e, node, modifiable);
    if (!canDropBookmarkNode(tree, activeSourceId, node.id, position)) {
      if (dropTarget?.id === node.id) {
        setDropTarget(null);
      }
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    if (dropTarget?.id !== node.id || dropTarget.position !== position) {
      setDropTarget({ id: node.id, position });
    }
  };

  const handleRowDragLeave = (e: React.DragEvent<HTMLElement>, nodeId: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dropTarget?.id === nodeId) {
      setDropTarget(null);
    }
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
    if (!sourceId) return;

    const destination = computeMoveDestination(tree, sourceId, node.id, position);
    if (!destination) return;

    setActionError('');
    try {
      await moveBookmarkNode(sourceId, destination);
      if (collapsedIdsRef.current.includes(destination.parentId)) {
        const nextCollapsed = collapsedIdsRef.current.filter((id) => id !== destination.parentId);
        collapsedIdsRef.current = nextCollapsed;
        setCollapsedIds(nextCollapsed);
        void saveCollapsedFolderIds(nextCollapsed).catch(() => {});
      }
      await loadTreeAndState();
      setMoveNotice(copy.moveSuccessNotice);
      if (moveNoticeTimerRef.current !== null) {
        clearTimeout(moveNoticeTimerRef.current);
      }
      moveNoticeTimerRef.current = setTimeout(() => {
        moveNoticeTimerRef.current = null;
        setMoveNotice('');
      }, 2400);
    } catch {
      setActionError(copy.errActionFailed);
    }
  };

  const renderTreeNode = (node: BookmarkNode, depth: number): React.ReactNode => {
    const indentPx = Math.min(depth, 5) * 12;
    const modifiable = canModifyNode(node);

    if (node.isFolder) {
      const isExpanded = isSearching ? searchExpandedSet.has(node.id) : !collapsedSet.has(node.id);
      const activeDrop = dropTarget?.id === node.id ? dropTarget.position : null;
      const isDraggingSelf = draggedId === node.id;
      return (
        <div key={node.id} data-testid={`bookmark-folder-${node.id}`}>
          <div
            data-testid={`bookmark-folder-row-${node.id}`}
            draggable={modifiable}
            data-draggable={modifiable ? 'true' : 'false'}
            data-drop-position={activeDrop ?? undefined}
            onDragStart={(e) => handleRowDragStart(e, node)}
            onDragOver={(e) => handleRowDragOver(e, node, modifiable)}
            onDragLeave={(e) => handleRowDragLeave(e, node.id)}
            onDragEnd={handleRowDragEnd}
            onDrop={(e) => void handleRowDrop(e, node, modifiable)}
            className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-1.5 transition-colors hover:bg-[var(--soft)] ${
              isDraggingSelf ? 'opacity-50' : ''
            } ${
              activeDrop === 'inside'
                ? 'ring-1 ring-[var(--accent)] bg-[var(--soft)]'
                : activeDrop === 'before'
                  ? 'border-t-2 border-t-[var(--accent)]'
                  : activeDrop === 'after'
                    ? 'border-b-2 border-b-[var(--accent)]'
                    : ''
            }`}
            style={{ paddingLeft: `${indentPx + 6}px` }}
          >
            {modifiable && (
              <span
                className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-0 group-hover:opacity-60 cursor-grab"
                title={copy.dragHandleLabel}
                aria-hidden="true"
              >
                <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
              </span>
            )}
            <button
              type="button"
              data-testid={`bookmark-folder-toggle-${node.id}`}
              onClick={() => handleToggleCollapse(node.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
              aria-expanded={isExpanded}
            >
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  isExpanded ? 'rotate-90' : ''
                }`}
                style={{ color: 'var(--muted)' }}
              />
              <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
                {node.title}
              </span>
              <span
                className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
              >
                {node.bookmarkCount}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
              {!node.unmodifiable && (
                <button
                  type="button"
                  data-testid={`bookmark-folder-add-${node.id}`}
                  onClick={() => openCreateBookmark(node.id)}
                  title={copy.addInsideLabel}
                  aria-label={copy.addInsideLabel}
                  className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                  style={{ color: 'var(--muted)' }}
                >
                  <Plus className="h-3 w-3" />
                </button>
              )}
              {modifiable && (
                <>
                  <button
                    type="button"
                    data-testid={`bookmark-folder-edit-${node.id}`}
                    onClick={() => openEditNode(node)}
                    title={copy.editLabel}
                    aria-label={copy.editLabel}
                    className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                    style={{ color: 'var(--muted)' }}
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`bookmark-folder-delete-${node.id}`}
                    onClick={() => void handleRequestDelete(node)}
                    title={copy.deleteLabel}
                    aria-label={copy.deleteLabel}
                    className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)]"
                    style={{ color: 'var(--danger-fg)' }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {isExpanded && node.children.length > 0 && (
            <div className="space-y-0.5">
              {node.children.map((child) => renderTreeNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    const isPinned = pinnedSet.has(node.id);
    const host = extractHostname(node.url);
    const activeDrop = dropTarget?.id === node.id ? dropTarget.position : null;
    const isDraggingSelf = draggedId === node.id;

    return (
      <div
        key={node.id}
        data-testid={`bookmark-item-${node.id}`}
        draggable={modifiable}
        data-draggable={modifiable ? 'true' : 'false'}
        data-drop-position={activeDrop ?? undefined}
        onDragStart={(e) => handleRowDragStart(e, node)}
        onDragOver={(e) => handleRowDragOver(e, node, modifiable)}
        onDragLeave={(e) => handleRowDragLeave(e, node.id)}
        onDragEnd={handleRowDragEnd}
        onDrop={(e) => void handleRowDrop(e, node, modifiable)}
        className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-1.5 transition-colors hover:bg-[var(--soft)] ${
          isDraggingSelf ? 'opacity-50' : ''
        } ${
          activeDrop === 'before'
            ? 'border-t-2 border-t-[var(--accent)]'
            : activeDrop === 'after'
              ? 'border-b-2 border-b-[var(--accent)]'
              : ''
        }`}
        style={{ paddingLeft: `${indentPx + 12}px` }}
      >
        {modifiable && (
          <span
            className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-0 group-hover:opacity-60 cursor-grab"
            title={copy.dragHandleLabel}
            aria-hidden="true"
          >
            <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
          </span>
        )}
        <a
          href={safeUrl(node.url) || '#'}
          onClick={(e) => {
            e.preventDefault();
            openExternalUrl(node.url);
          }}
          title={node.url ? `${node.title}\n${node.url}` : node.title}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <BookmarkFavicon
            title={node.title}
            url={node.url}
            hasFaviconPermission={permState.favicon}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium group-hover:underline">
              {node.title}
            </div>
            {host && (
              <div className="truncate text-[10px]" style={{ color: 'var(--muted)' }}>
                {host}
              </div>
            )}
          </div>
          <ExternalLink
            className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-75"
            style={{ color: 'var(--accent)' }}
          />
        </a>

        <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
          {onToggleLalyFavorite && node.url && (() => {
            const matchKey = normalizeUrlForBookmarkMatch(node.url);
            const isLalyFav = Boolean(matchKey && favoritedUrlSet?.has(matchKey));
            return (
              <button
                type="button"
                data-testid={`bookmark-laly-fav-${node.id}`}
                onClick={() => void onToggleLalyFavorite({ title: node.title || node.url!, url: node.url! })}
                title={isLalyFav ? copy.lalyFavRemoveLabel : copy.lalyFavAddLabel}
                aria-label={isLalyFav ? copy.lalyFavRemoveLabel : copy.lalyFavAddLabel}
                className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                style={{ color: isLalyFav ? '#d97706' : 'var(--muted)' }}
              >
                <Star className={`h-3 w-3 ${isLalyFav ? 'fill-current' : ''}`} />
              </button>
            );
          })()}
          <button
            type="button"
            data-testid={isPinned ? `bookmark-unpin-${node.id}` : `bookmark-pin-${node.id}`}
            onClick={() => handleTogglePin(node.id)}
            title={isPinned ? copy.unpinLabel : copy.pinLabel}
            aria-label={isPinned ? copy.unpinLabel : copy.pinLabel}
            className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
            style={{ color: isPinned ? '#d97706' : 'var(--muted)' }}
          >
            {isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
          </button>
          {modifiable && (
            <>
              <button
                type="button"
                data-testid={`bookmark-edit-${node.id}`}
                onClick={() => openEditNode(node)}
                title={copy.editLabel}
                aria-label={copy.editLabel}
                className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                style={{ color: 'var(--muted)' }}
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                data-testid={`bookmark-delete-${node.id}`}
                onClick={() => void handleRequestDelete(node)}
                title={copy.deleteLabel}
                aria-label={copy.deleteLabel}
                className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)]"
                style={{ color: 'var(--danger-fg)' }}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  if (!permState.checked) {
    return (
      <div
        className="flex h-full items-center justify-center gap-2 p-6 text-[12px]"
        style={{ color: 'var(--muted)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{copy.loadingLabel}</span>
      </div>
    );
  }

  if (!permState.bookmarks) {
    return (
      <div className="flex h-full flex-col justify-center p-4 overflow-y-auto radar-scroll">
        <div
          data-testid="bookmarks-permission-card"
          className="rounded-xl border p-4 space-y-3"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-start gap-2.5">
            <div
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[13px] font-bold leading-snug">{copy.permTitle}</h2>
              <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                {copy.permDesc}
              </p>
            </div>
          </div>

          <ul
            className="space-y-1.5 rounded-lg border p-2.5 text-[11px]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <li className="flex items-start gap-1.5">
              <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{copy.permBulletTree}</span>
            </li>
            <li className="flex items-start gap-1.5">
              <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{copy.permBulletFavicon}</span>
            </li>
            <li className="flex items-start gap-1.5">
              <Check className="mt-0.5 h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{copy.permBulletLocal}</span>
            </li>
          </ul>

          {permError && (
            <div
              data-testid="bookmarks-permission-error"
              className="rounded-lg px-2.5 py-2 text-[11px] font-medium"
              style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
            >
              {permError}
            </div>
          )}

          <button
            type="button"
            data-testid="bookmarks-grant-btn"
            disabled={grantBusy}
            onClick={handleGrantPermissions}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            {grantBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            <span>{grantBusy ? copy.permGranting : copy.permGrantBtn}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Pinned frequent bookmarks quick strip */}
      <div
        data-testid="bookmarks-pinned-strip"
        className="shrink-0 border-b px-3 py-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
            <Pin className="h-3 w-3" style={{ color: '#d97706' }} />
            <span>{copy.pinnedTitle}</span>
            {pinnedResolution.items.length > 0 && (
              <span className="tabular-nums opacity-75">({pinnedResolution.items.length})</span>
            )}
          </div>
          <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {copy.statsSummary(tree.totalBookmarks, tree.totalFolders)}
          </span>
        </div>

        {pinnedResolution.items.length === 0 ? (
          <p className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.pinnedEmpty}
          </p>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto radar-scroll-x pb-0.5">
            {pinnedResolution.items.map((item) => (
              <div
                key={item.id}
                data-testid={`bookmark-pinned-item-${item.id}`}
                className="inline-flex max-w-[160px] shrink-0 items-center gap-1 rounded-full border pl-1.5 pr-1 py-0.5 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => openExternalUrl(item.url)}
                  title={item.url ? `${item.title}\n${item.url}` : item.title}
                  className="flex min-w-0 items-center gap-1 cursor-pointer hover:underline"
                >
                  <BookmarkFavicon
                    title={item.title}
                    url={item.url}
                    hasFaviconPermission={permState.favicon}
                    sizeClass="h-4 w-4"
                  />
                  <span className="truncate font-medium">{item.title}</span>
                </button>
                <button
                  type="button"
                  data-testid={`bookmark-pinned-unpin-${item.id}`}
                  onClick={() => handleTogglePin(item.id)}
                  title={copy.unpinLabel}
                  aria-label={copy.unpinLabel}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full cursor-pointer hover:bg-[var(--soft)]"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action toolbar & search */}
      <div
        className="shrink-0 border-b px-3 py-2 space-y-2"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="bookmarks-new-bookmark-btn"
            onClick={() => openCreateBookmark()}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <Plus className="h-3 w-3" />
            <span>{copy.newBookmarkBtn}</span>
          </button>

          <button
            type="button"
            data-testid="bookmarks-new-folder-btn"
            onClick={() => openCreateFolder()}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--soft)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <FolderPlus className="h-3 w-3" style={{ color: 'var(--accent)' }} />
            <span>{copy.newFolderBtn}</span>
          </button>

          <div className="ml-auto">
            <button
              ref={filterRefs.setReference}
              type="button"
              data-testid="bookmarks-folder-filter-btn"
              onClick={() => setFilterOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                selectedFolderIds !== null ? 'font-semibold' : ''
              }`}
              style={{
                background: selectedFolderIds !== null ? 'var(--soft)' : 'var(--paper)',
                borderColor: selectedFolderIds !== null ? 'var(--accent)' : 'var(--line)',
                color: selectedFolderIds !== null ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <Filter className="h-3 w-3" />
              <span>{copy.filterBtn}</span>
              {selectedFolderIds !== null && (
                <span className="tabular-nums">({selectedFolderIds.length})</span>
              )}
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            data-testid="bookmarks-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="h-7 w-full rounded-md border pl-7 pr-6 text-[11.5px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          {searchQuery && (
            <button
              type="button"
              data-testid="bookmarks-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label={copy.clearSearchLabel}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Folder filter floating popover */}
      {filterOpen && (
        <div
          ref={filterRefs.setFloating}
          style={{
            ...filterFloatingStyles,
            zIndex: 45,
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
          data-testid="bookmarks-folder-filter-popover"
          className="w-64 rounded-xl border p-2 shadow-lg"
          role="region"
          aria-label={copy.filterBtn}
        >
          <div
            className="rounded-lg p-1"
            style={{ background: 'var(--paper)', color: 'var(--ink)' }}
          >
            <button
              type="button"
              data-testid="bookmarks-filter-all-btn"
              onClick={handleSelectAllFolders}
              className="mb-1.5 flex w-full items-center justify-between rounded-md border px-2 py-1 text-[11.5px] font-semibold cursor-pointer"
              style={{
                background: selectedFolderIds === null ? 'var(--soft)' : 'var(--bg)',
                borderColor: selectedFolderIds === null ? 'var(--accent)' : 'var(--line)',
                color: selectedFolderIds === null ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <span>{copy.filterAllBtn}</span>
              {selectedFolderIds === null && <Check className="h-3.5 w-3.5" />}
            </button>

            <div className="max-h-56 space-y-0.5 overflow-y-auto radar-scroll pr-0.5">
              {tree.folders.length === 0 ? (
                <div className="p-2 text-center text-[11px]" style={{ color: 'var(--muted)' }}>
                  {copy.filterEmptyFolders}
                </div>
              ) : (
                tree.folders.map((folder) => {
                  const checked =
                    selectedFolderIds !== null && selectedFolderIds.includes(folder.id);
                  return (
                    <label
                      key={folder.id}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11.5px] cursor-pointer hover:bg-[var(--soft)]"
                      style={{ paddingLeft: `${Math.min(folder.depth, 4) * 10 + 6}px` }}
                    >
                      <input
                        type="checkbox"
                        data-testid={`bookmarks-filter-folder-${folder.id}`}
                        checked={checked}
                        onChange={() => handleToggleFolderFilter(folder.id)}
                        className="h-3.5 w-3.5 shrink-0 accent-[#285a40]"
                      />
                      <span className="min-w-0 flex-1 truncate">{folder.title}</span>
                      <span className="shrink-0 text-[10px] tabular-nums" style={{ color: 'var(--muted)' }}>
                        {folder.bookmarkCount}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {moveNotice && !actionError && (
        <div
          data-testid="bookmarks-move-notice"
          className="mx-2.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
        >
          <span className="min-w-0 flex-1">{moveNotice}</span>
          <button
            type="button"
            onClick={() => setMoveNotice('')}
            aria-label={copy.btnCancel}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          data-testid="bookmarks-action-error"
          role="alert"
          className="mx-2.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
        >
          <span className="min-w-0 flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label={copy.btnCancel}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Collapsible bookmarks tree */}
      <div className="flex-1 overflow-y-auto radar-scroll p-2.5 space-y-1">
        {loadingTree && tree.roots.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-8 text-[12px]" style={{ color: 'var(--muted)' }}>
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{copy.loadingLabel}</span>
          </div>
        ) : filteredRoots.length === 0 ? (
          <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
            {isSearching || selectedFolderIds !== null ? copy.emptySearch : copy.emptyTree}
          </div>
        ) : (
          filteredRoots.map((root) => (
            <div
              key={root.id}
              className="rounded-xl border p-1.5"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              {renderTreeNode(root, 0)}
            </div>
          ))
        )}
      </div>

      {/* Create / Edit dialog */}
      {formState && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="bookmark-form-dialog"
          onClick={() => {
            if (!formBusy) setFormState(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
        >
          <form
            onSubmit={(e) => void handleFormSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border p-3.5 space-y-3 shadow-xl"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold">
                {formState.mode === 'create-bookmark'
                  ? copy.modalCreateBookmark
                  : formState.mode === 'create-folder'
                    ? copy.modalCreateFolder
                    : formState.mode === 'edit-bookmark'
                      ? copy.modalEditBookmark
                      : copy.modalEditFolder}
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!formBusy) setFormState(null);
                }}
                aria-label={copy.btnCancel}
                className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                  {copy.fieldTitle}
                </label>
                <input
                  type="text"
                  data-testid="bookmark-form-title"
                  autoFocus
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  placeholder={
                    formState.mode === 'create-folder' || formState.mode === 'edit-folder'
                      ? copy.fieldFolderPlaceholder
                      : copy.fieldTitlePlaceholder
                  }
                  className="h-8 w-full rounded-md border px-2.5 text-[12px] outline-none"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>

              {(formState.mode === 'create-bookmark' || formState.mode === 'edit-bookmark') && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                    {copy.fieldUrl}
                  </label>
                  <input
                    type="text"
                    data-testid="bookmark-form-url"
                    value={formState.url}
                    onChange={(e) => setFormState({ ...formState, url: e.target.value })}
                    placeholder={copy.fieldUrlPlaceholder}
                    className="h-8 w-full rounded-md border px-2.5 text-[12px] outline-none"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                </div>
              )}

              {(formState.mode === 'create-bookmark' || formState.mode === 'create-folder') && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                    {copy.fieldParent}
                  </label>
                  <select
                    data-testid="bookmark-form-parent"
                    value={formState.parentId}
                    onChange={(e) => setFormState({ ...formState, parentId: e.target.value })}
                    className="h-8 w-full rounded-md border px-2 text-[12px] outline-none"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    {creatableFolders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.pathLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formError && (
                <div
                  data-testid="bookmark-form-error"
                  className="rounded-md px-2.5 py-1.5 text-[11px] font-medium"
                  style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
                >
                  {formError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="bookmark-form-cancel"
                disabled={formBusy}
                onClick={() => setFormState(null)}
                className="rounded-md border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {copy.btnCancel}
              </button>
              <button
                type="submit"
                data-testid="bookmark-form-submit"
                disabled={formBusy}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {formBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{copy.btnSave}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Non-empty folder 2nd confirmation dialog */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="bookmark-delete-confirm-dialog"
          onClick={() => {
            if (!deleteBusy) setDeleteConfirm(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border p-3.5 space-y-3 shadow-xl"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <div className="flex items-start gap-2.5">
              <div
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[13px] font-bold">{copy.confirmDeleteTitle}</h3>
                <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {copy.confirmDeleteDesc(
                    deleteConfirm.title,
                    deleteConfirm.childCount,
                    deleteConfirm.bookmarkCount
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="bookmark-delete-cancel-btn"
                disabled={deleteBusy}
                onClick={() => setDeleteConfirm(null)}
                className="rounded-md border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {copy.btnCancel}
              </button>
              <button
                type="button"
                data-testid="bookmark-delete-confirm-btn"
                disabled={deleteBusy}
                onClick={() => void handleConfirmFolderDelete()}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                style={{ background: '#b91c1c', color: '#fffefa' }}
              >
                {deleteBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{copy.confirmDeleteBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BookmarksView;
