import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { formatVendorInitial } from '../../lib/format';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import { BookmarkSavePopover } from '../browser-bookmarks/BookmarkSavePopover';
import {
  BrowserToolsPermissionCard,
  checkBrowserToolsPermissions,
  hasBrowserToolsPermissionsApi,
  requestBrowserToolsPermissions,
  sanitizeTabFaviconUrl,
  subscribeBrowserToolsPermissionChanges,
  type BrowserToolsPermissionState,
} from '../browser-tools';
import {
  deleteStashGroup,
  deleteStashItem,
  exportStashAsJson,
  exportStashAsOneTabText,
  filterStashGroups,
  formatStashGroupDate,
  importStashPayload,
  listStashableCurrentWindowTabs,
  renameStashGroup,
  restoreAllStashGroups,
  restoreStashGroup,
  restoreStashItem,
  restoreStashItems,
  stashCurrentWindowTabs,
  stashSelectedTabs,
  toggleStashGroupLock,
} from './stashApi';
import {
  DEFAULT_TAB_STASH_PREFS,
  loadStashGroups,
  loadTabStashPrefs,
  saveTabStashPrefs,
  StashStorageError,
  TAB_STASH_GROUPS_STORAGE_KEY,
  TAB_STASH_PREFS_STORAGE_KEY,
} from './storage';
import type {
  OpenStashableTab,
  StashedTabItem,
  StashGroup,
  StashMode,
  TabStashPrefs,
} from './types';

export interface TabStashViewProps {
  lang: Lang;
  isActive: boolean;
  initialPermState?: BrowserToolsPermissionState;
  initialGroups?: StashGroup[];
  initialOpenTabs?: OpenStashableTab[];
  initialPrefs?: TabStashPrefs;
  favoritedUrlSet?: Set<string>;
  onSaveToLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
}

interface StashCopy {
  loadingLabel: string;
  permUnavailable: string;
  permDenied: string;
  stashAll: string;
  stashOthers: string;
  restoreAllBtn: string;
  restoreAllCountBtn: (count: number) => string;
  stashing: string;
  restoreRemove: string;
  restoreKeep: string;
  dedupeOn: string;
  dedupeOff: string;
  exportText: string;
  exportJson: string;
  importBtn: string;
  searchPlaceholder: string;
  clearSearchTitle: string;
  emptyTitle: string;
  emptyHint: string;
  emptySearchTitle: string;
  emptySearchHint: string;
  lockedBadge: string;
  restoreGroupTitle: string;
  lockGroupTitle: string;
  unlockGroupTitle: string;
  renameGroupTitle: string;
  deleteGroupTitle: string;
  deleteGroupLockedTitle: string;
  deleteItemTitle: string;
  bookmarkItemTitle: string;
  bookmarkSavedNotice: string;
  bookmarkAlreadyNotice: string;
  saveRenameTitle: string;
  cancelRenameTitle: string;
  renamePlaceholder: string;
  importDialogTitle: string;
  importDialogHint: string;
  importPlaceholder: string;
  importCancel: string;
  importSubmit: string;
  importing: string;
  exportPreviewTextTitle: string;
  exportPreviewJsonTitle: string;
  exportDownloadBtn: string;
  exportCloseBtn: string;
  exportCopiedSuffix: string;
  exportFallbackSuffix: string;
  quotaError: string;
  storageError: string;
  stashEmptyNotice: string;
  stashDoneNotice: (stashed: number, closed: number, dupes: number, safety: boolean) => string;
  importDoneNotice: (groups: number, tabs: number, dupes: number, invalid: number) => string;
  restoreDoneNotice: (count: number, kept: boolean) => string;
  restoreAllDoneNotice: (count: number, kept: boolean, lockedGroups: number) => string;
  noGroupsToExport: string;
  lockedDeleteBlocked: string;
  tabUnit: (count: number) => string;
  openTabsHeader: string;
  openTabsEmpty: string;
  activeTabBadge: string;
  selectAllShort: string;
  clearSelectShort: string;
  stashSelectedBtn: (count: number) => string;
  collapseOpenTabsTitle: string;
  expandOpenTabsTitle: string;
  stashedGroupsHeader: (count: number) => string;
  collapseAllGroups: string;
  expandAllGroups: string;
  collapseGroupTitle: string;
  expandGroupTitle: string;
  groupSelectedSummary: (selected: number, total: number) => string;
  restoreSelectedBtn: (count: number) => string;
  selectItemAria: string;
  enterMultiSelect: string;
  exitMultiSelect: string;
  stashSingleTabTitle: string;
}

const COPY: Record<Lang, StashCopy> = {
  zh: {
    loadingLabel: '正在检查标签页权限…',
    permUnavailable: '当前环境不支持 Chrome 可选权限接口，请在扩展侧边栏中重试。',
    permDenied: '未授予 tabs 与 tabGroups 权限，无法收纳或恢复标签页。',
    stashAll: '收纳全部',
    stashOthers: '收纳非活跃',
    restoreAllBtn: '一键全部恢复',
    restoreAllCountBtn: (count) => `一键全部恢复 (${count})`,
    stashing: '收纳中…',
    restoreRemove: '恢复后移除',
    restoreKeep: '恢复保留副本',
    dedupeOn: '去重: 开',
    dedupeOff: '去重: 关',
    exportText: '导出文本',
    exportJson: '导出 JSON',
    importBtn: '导入',
    searchPlaceholder: '搜索分组名、标题或网址…',
    clearSearchTitle: '清空搜索',
    emptyTitle: '暂无已收纳标签组',
    emptyHint: '点击上方「收纳全部」或「收纳非活跃」整理当前窗口标签页，也可导入 OneTab 列表。',
    emptySearchTitle: '没有匹配的收纳标签',
    emptySearchHint: '请尝试更换搜索关键词或清空搜索条件。',
    lockedBadge: '已锁定',
    restoreGroupTitle: '恢复整组标签页',
    lockGroupTitle: '锁定分组（防删除且恢复保留）',
    unlockGroupTitle: '解锁分组',
    renameGroupTitle: '重命名分组',
    deleteGroupTitle: '删除分组',
    deleteGroupLockedTitle: '分组已锁定，解锁后才可删除',
    deleteItemTitle: '移除该条标签',
    bookmarkItemTitle: '收藏到浏览器书签 / Laly 收藏',
    bookmarkSavedNotice: '已收藏到浏览器书签',
    bookmarkAlreadyNotice: '该网页已在目标书签目录中',
    saveRenameTitle: '保存名称',
    cancelRenameTitle: '取消重命名',
    renamePlaceholder: '输入分组名称…',
    importDialogTitle: '导入 OneTab 文本或 JSON',
    importDialogHint: '支持 OneTab「URL | 标题」行格式（空行分组）或导出的 JSON 备份。',
    importPlaceholder: 'https://example.com | 示例网页\nhttps://docs.example.com | 文档',
    importCancel: '取消',
    importSubmit: '确认导入',
    importing: '导入中…',
    exportPreviewTextTitle: 'OneTab 文本导出结果',
    exportPreviewJsonTitle: 'JSON 导出结果',
    exportDownloadBtn: '下载文件',
    exportCloseBtn: '关闭',
    exportCopiedSuffix: '（已复制到剪贴板）',
    exportFallbackSuffix: '（剪贴板不可用，可在下方预览或下载）',
    quotaError: '本地存储空间已满，无法保存更多收纳标签，请先清理部分旧分组。',
    storageError: '写入本地存储失败，请稍后重试。',
    stashEmptyNotice: '当前窗口没有可收纳的普通网页标签（已跳过固定页和系统内置页）。',
    stashDoneNotice: (stashed, closed, dupes, safety) => {
      const parts: string[] = [];
      if (stashed > 0) parts.push(`已收纳 ${stashed} 个标签`);
      else if (closed > 0) parts.push(`已关闭 ${closed} 个重复标签`);
      if (dupes > 0) parts.push(`去重跳过 ${dupes} 个`);
      if (safety) parts.push('已新建防关窗空白页');
      return parts.join('，') || '操作已完成';
    },
    importDoneNotice: (groups, tabs, dupes, invalid) => {
      const parts = [`已导入 ${groups} 组 / ${tabs} 个标签`];
      if (dupes > 0) parts.push(`跳过重复 ${dupes}`);
      if (invalid > 0) parts.push(`跳过无效 ${invalid}`);
      return parts.join('，');
    },
    restoreDoneNotice: (count, kept) =>
      kept ? `已恢复 ${count} 个标签（列表中保留副本）` : `已恢复 ${count} 个标签`,
    restoreAllDoneNotice: (count, kept, lockedGroups) => {
      if (count === 0) return '当前没有可恢复的收纳标签';
      const base = kept ? `已全部恢复 ${count} 个标签（保留收纳副本）` : `已全部恢复 ${count} 个标签`;
      return lockedGroups > 0 && !kept ? `${base}（已保留 ${lockedGroups} 个锁定分组）` : base;
    },
    noGroupsToExport: '当前没有可导出的收纳标签。',
    lockedDeleteBlocked: '该分组已锁定，无法删除。',
    tabUnit: (count) => `${count} 项`,
    openTabsHeader: '当前窗口标签页',
    openTabsEmpty: '当前窗口暂无可收纳网页标签',
    activeTabBadge: '当前',
    selectAllShort: '全选',
    clearSelectShort: '取消',
    stashSelectedBtn: (count) => (count > 0 ? `收纳选中 (${count})` : '收纳选中'),
    collapseOpenTabsTitle: '收起当前标签页列表',
    expandOpenTabsTitle: '展开当前标签页列表',
    stashedGroupsHeader: (count) => `已收纳分组 (${count})`,
    collapseAllGroups: '全部收起',
    expandAllGroups: '全部展开',
    collapseGroupTitle: '收起分组内容',
    expandGroupTitle: '展开分组内容',
    groupSelectedSummary: (selected, total) => `已选 ${selected}/${total}`,
    restoreSelectedBtn: (count) => `恢复选中 (${count})`,
    selectItemAria: '选择标签',
    enterMultiSelect: '多选',
    exitMultiSelect: '单选',
    stashSingleTabTitle: '点击收纳该标签页',
  },
  en: {
    loadingLabel: 'Checking browser tab permissions…',
    permUnavailable: 'Chrome permissions API is unavailable in this context.',
    permDenied: 'tabs & tabGroups permissions were not granted. Tab Stash remains disabled.',
    stashAll: 'Stash All',
    stashOthers: 'Stash Others',
    restoreAllBtn: 'Restore All',
    restoreAllCountBtn: (count) => `Restore All (${count})`,
    stashing: 'Stashing…',
    restoreRemove: 'Remove on restore',
    restoreKeep: 'Keep copy',
    dedupeOn: 'Dedupe: On',
    dedupeOff: 'Dedupe: Off',
    exportText: 'Text',
    exportJson: 'JSON',
    importBtn: 'Import',
    searchPlaceholder: 'Search group, title, or URL…',
    clearSearchTitle: 'Clear search',
    emptyTitle: 'No stashed tab groups yet',
    emptyHint: 'Use "Stash All" or "Stash Others" above to declutter this window, or import a OneTab list.',
    emptySearchTitle: 'No matching stashed tabs',
    emptySearchHint: 'Try another keyword or clear the search box.',
    lockedBadge: 'Locked',
    restoreGroupTitle: 'Restore entire group',
    lockGroupTitle: 'Lock group (blocks delete & keeps on restore)',
    unlockGroupTitle: 'Unlock group',
    renameGroupTitle: 'Rename group',
    deleteGroupTitle: 'Delete group',
    deleteGroupLockedTitle: 'Unlock group before deleting',
    deleteItemTitle: 'Remove item',
    bookmarkItemTitle: 'Save to Chrome Bookmarks / Laly Favorites',
    bookmarkSavedNotice: 'Saved to Chrome Bookmarks',
    bookmarkAlreadyNotice: 'Already exists in target bookmark folder',
    saveRenameTitle: 'Save name',
    cancelRenameTitle: 'Cancel rename',
    renamePlaceholder: 'Enter group name…',
    importDialogTitle: 'Import OneTab Text or JSON',
    importDialogHint: 'Supports OneTab "URL | Title" lines (blank line splits groups) or exported JSON.',
    importPlaceholder: 'https://example.com | Example Site\nhttps://docs.example.com | Docs',
    importCancel: 'Cancel',
    importSubmit: 'Import',
    importing: 'Importing…',
    exportPreviewTextTitle: 'OneTab Text Export',
    exportPreviewJsonTitle: 'JSON Export',
    exportDownloadBtn: 'Download',
    exportCloseBtn: 'Close',
    exportCopiedSuffix: ' (copied to clipboard)',
    exportFallbackSuffix: ' (clipboard unavailable — preview/download below)',
    quotaError: 'Extension storage quota exceeded. Delete older groups before stashing more tabs.',
    storageError: 'Failed to write to extension local storage.',
    stashEmptyNotice: 'No eligible tabs to stash in this window (pinned and system tabs are skipped).',
    stashDoneNotice: (stashed, closed, dupes, safety) => {
      const parts: string[] = [];
      if (stashed > 0) parts.push(`Stashed ${stashed} tab${stashed === 1 ? '' : 's'}`);
      else if (closed > 0) parts.push(`Closed ${closed} duplicate tab${closed === 1 ? '' : 's'}`);
      if (dupes > 0) parts.push(`${dupes} duplicate${dupes === 1 ? '' : 's'} skipped`);
      if (safety) parts.push('created safety tab');
      return parts.join(', ') || 'Done';
    },
    importDoneNotice: (groups, tabs, dupes, invalid) => {
      const parts = [`Imported ${groups} group${groups === 1 ? '' : 's'} / ${tabs} tab${tabs === 1 ? '' : 's'}`];
      if (dupes > 0) parts.push(`${dupes} duplicate${dupes === 1 ? '' : 's'} skipped`);
      if (invalid > 0) parts.push(`${invalid} invalid skipped`);
      return parts.join(', ');
    },
    restoreDoneNotice: (count, kept) =>
      kept
        ? `Restored ${count} tab${count === 1 ? '' : 's'} (kept in stash)`
        : `Restored ${count} tab${count === 1 ? '' : 's'}`,
    restoreAllDoneNotice: (count, kept, lockedGroups) => {
      if (count === 0) return 'No restorable tabs found';
      const base = kept
        ? `Restored all ${count} tab${count === 1 ? '' : 's'} (kept copy)`
        : `Restored all ${count} tab${count === 1 ? '' : 's'}`;
      return lockedGroups > 0 && !kept
        ? `${base} (${lockedGroups} locked group${lockedGroups === 1 ? '' : 's'} kept)`
        : base;
    },
    noGroupsToExport: 'There are no stashed tabs to export.',
    lockedDeleteBlocked: 'Locked groups cannot be deleted.',
    tabUnit: (count) => `${count} ${count === 1 ? 'tab' : 'tabs'}`,
    openTabsHeader: 'Current Window Tabs',
    openTabsEmpty: 'No stashable web tabs open in this window',
    activeTabBadge: 'Active',
    selectAllShort: 'All',
    clearSelectShort: 'Clear',
    stashSelectedBtn: (count) => (count > 0 ? `Stash (${count})` : 'Stash Selected'),
    collapseOpenTabsTitle: 'Collapse open tabs',
    expandOpenTabsTitle: 'Expand open tabs',
    stashedGroupsHeader: (count) => `Stashed Groups (${count})`,
    collapseAllGroups: 'Collapse All',
    expandAllGroups: 'Expand All',
    collapseGroupTitle: 'Collapse group',
    expandGroupTitle: 'Expand group',
    groupSelectedSummary: (selected, total) => `${selected}/${total} selected`,
    restoreSelectedBtn: (count) => `Restore (${count})`,
    selectItemAria: 'Select tab',
    enterMultiSelect: 'Multi-Select',
    exitMultiSelect: 'Single',
    stashSingleTabTitle: 'Click to stash this tab',
  },
};

interface StashTabFaviconProps {
  item: Pick<StashedTabItem, 'url' | 'title' | 'favIconUrl'>;
}

const StashTabFavicon: React.FC<StashTabFaviconProps> = ({ item }) => {
  const safeFavicon = useMemo(
    () => sanitizeTabFaviconUrl(item.favIconUrl) ?? '',
    [item.favIconUrl]
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeFavicon]);

  if (safeFavicon && !failed) {
    return (
      <img
        src={safeFavicon}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-4 w-4 shrink-0 rounded border object-cover"
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(item.url);
  const palette = getDeterministicBrandColor(host || item.title);
  const initial = formatVendorInitial(item.title || host);

  return (
    <span
      className="h-4 w-4 inline-flex shrink-0 items-center justify-center rounded border text-[9px] font-bold select-none"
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

interface ExportPreviewState {
  format: 'text' | 'json';
  content: string;
}

export const TabStashView: React.FC<TabStashViewProps> = ({
  lang,
  isActive,
  initialPermState,
  initialGroups,
  initialOpenTabs,
  initialPrefs,
  favoritedUrlSet,
  onSaveToLalyFavorite,
}) => {
  const copy = COPY[lang];

  const [permState, setPermState] = useState<BrowserToolsPermissionState>(
    () =>
      initialPermState ?? {
        checked: false,
        tabs: false,
        tabGroups: false,
        granted: false,
        error: null,
      }
  );
  const [grantBusy, setGrantBusy] = useState(false);

  const [groups, setGroups] = useState<StashGroup[]>(() => initialGroups ?? []);
  const [openTabs, setOpenTabs] = useState<OpenStashableTab[]>(() => initialOpenTabs ?? []);
  const [openTabsExpanded, setOpenTabsExpanded] = useState(true);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedOpenTabIds, setSelectedOpenTabIds] = useState<number[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedGroupItems, setSelectedGroupItems] = useState<Record<string, string[]>>({});
  const [prefs, setPrefs] = useState<TabStashPrefs>(
    () => initialPrefs ?? DEFAULT_TAB_STASH_PREFS
  );
  const [loadingData, setLoadingData] = useState(false);
  const [stashBusy, setStashBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [importBusy, setImportBusy] = useState(false);

  const [exportPreview, setExportPreview] = useState<ExportPreviewState | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<{ title: string; url: string } | null>(null);

  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const grantBusyRef = useRef(false);
  const stashBusyRef = useRef(false);
  const importBusyRef = useRef(false);
  const groupActionBusyRef = useRef(false);
  const openTabsRefreshTimerRef = useRef<number | null>(null);
  const openTabsSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      openTabsSeqRef.current += 1;
      if (openTabsRefreshTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(openTabsRefreshTimerRef.current);
      }
    };
  }, []);

  const formatErrMessage = useCallback(
    (err: unknown): string => {
      if (err instanceof StashStorageError) {
        return err.code === 'quota_exceeded' ? copy.quotaError : copy.storageError;
      }
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return copy.storageError;
    },
    [copy.quotaError, copy.storageError]
  );

  const refreshPermissions = useCallback(async () => {
    const res = await checkBrowserToolsPermissions();
    if (!mountedRef.current) return;
    setPermState((prev) => ({
      checked: true,
      tabs: res.tabs,
      tabGroups: res.tabGroups,
      granted: res.granted,
      error: res.granted ? null : prev.error,
    }));
  }, []);

  useEffect(() => {
    if (initialPermState?.checked) return;
    void refreshPermissions();
    return subscribeBrowserToolsPermissionChanges(() => {
      void refreshPermissions();
    });
  }, [initialPermState?.checked, refreshPermissions]);

  const loadWorkspaceData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoadingData(true);
    try {
      const [loadedGroups, loadedPrefs] = await Promise.all([
        loadStashGroups(),
        loadTabStashPrefs(),
      ]);
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setGroups(loadedGroups);
      setPrefs(loadedPrefs);
    } catch (err) {
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setActionError(formatErrMessage(err));
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) {
        setLoadingData(false);
      }
    }
  }, [formatErrMessage]);

  useEffect(() => {
    if (!permState.granted) {
      loadSeqRef.current += 1;
      setLoadingData(false);
      setImportOpen(false);
      setImportText('');
      setImportError('');
      setExportPreview(null);
      setRenamingGroupId(null);
      setRenameDraft('');
      return;
    }
    if (!isActive) {
      loadSeqRef.current += 1;
      setLoadingData(false);
      return;
    }
    if (initialGroups !== undefined && initialPrefs !== undefined) return;
    void loadWorkspaceData();
  }, [
    permState.granted,
    isActive,
    initialGroups,
    initialPrefs,
    loadWorkspaceData,
  ]);

  const loadOpenTabs = useCallback(async () => {
    if (initialOpenTabs !== undefined) return;
    const seq = ++openTabsSeqRef.current;
    try {
      const nextTabs = await listStashableCurrentWindowTabs();
      if (!mountedRef.current || seq !== openTabsSeqRef.current) return;
      setOpenTabs(nextTabs);
    } catch {
      // Ignore transient chrome.tabs query errors
    }
  }, [initialOpenTabs]);

  useEffect(() => {
    if (!permState.granted || !isActive || initialOpenTabs !== undefined) return;
    void loadOpenTabs();
    if (typeof chrome === 'undefined' || !chrome.tabs) return;

    const scheduleRefresh = () => {
      if (typeof window === 'undefined') {
        void loadOpenTabs();
        return;
      }
      if (openTabsRefreshTimerRef.current !== null) {
        window.clearTimeout(openTabsRefreshTimerRef.current);
      }
      openTabsRefreshTimerRef.current = window.setTimeout(() => {
        openTabsRefreshTimerRef.current = null;
        void loadOpenTabs();
      }, 80);
    };

    const events = [
      chrome.tabs.onCreated,
      chrome.tabs.onRemoved,
      chrome.tabs.onUpdated,
      chrome.tabs.onMoved,
      chrome.tabs.onActivated,
    ];
    for (const ev of events) {
      ev?.addListener?.(scheduleRefresh);
    }
    return () => {
      if (openTabsRefreshTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(openTabsRefreshTimerRef.current);
        openTabsRefreshTimerRef.current = null;
      }
      for (const ev of events) {
        ev?.removeListener?.(scheduleRefresh);
      }
    };
  }, [permState.granted, isActive, initialOpenTabs, loadOpenTabs]);

  // Prune stale open-tab checkboxes whenever live open tabs update
  useEffect(() => {
    const validIds = new Set(openTabs.map((t) => t.id));
    setSelectedOpenTabIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [openTabs]);

  // Prune stale in-group item checkboxes whenever groups update
  useEffect(() => {
    const groupMap = new Map(groups.map((g) => [g.id, new Set(g.tabs.map((t) => t.id))]));
    setSelectedGroupItems((prev) => {
      let changed = false;
      const next: Record<string, string[]> = {};
      for (const [gid, ids] of Object.entries(prev)) {
        const validSet = groupMap.get(gid);
        if (!validSet || ids.length === 0) {
          changed = true;
          continue;
        }
        const kept = ids.filter((id) => validSet.has(id));
        if (kept.length !== ids.length) changed = true;
        if (kept.length > 0) next[gid] = kept;
      }
      return changed ? next : prev;
    });
  }, [groups]);

  useEffect(() => {
    if (!permState.granted) return;
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (
        TAB_STASH_GROUPS_STORAGE_KEY in changes ||
        TAB_STASH_PREFS_STORAGE_KEY in changes
      ) {
        void loadWorkspaceData();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      chrome.storage?.onChanged?.removeListener(handleStorageChange);
    };
  }, [permState.granted, loadWorkspaceData]);

  const handleGrant = () => {
    if (grantBusyRef.current) return;
    if (!hasBrowserToolsPermissionsApi()) {
      setPermState((prev) => ({
        ...prev,
        checked: true,
        granted: false,
        error: copy.permUnavailable,
      }));
      return;
    }

    grantBusyRef.current = true;
    // Preserve synchronous user-gesture stack before any await.
    const pendingRequest = requestBrowserToolsPermissions();
    setGrantBusy(true);
    setPermState((prev) => ({ ...prev, error: null }));

    void pendingRequest
      .then((res) => {
        if (!mountedRef.current) return;
        setPermState({
          checked: true,
          tabs: res.tabs,
          tabGroups: res.tabGroups,
          granted: res.granted,
          error: res.granted ? null : copy.permDenied,
        });
      })
      .catch(() => {
        if (!mountedRef.current) return;
        setPermState((prev) => ({
          ...prev,
          checked: true,
          granted: false,
          error: copy.permDenied,
        }));
      })
      .finally(() => {
        grantBusyRef.current = false;
        if (mountedRef.current) {
          setGrantBusy(false);
        }
      });
  };

  const handleStash = async (mode: StashMode) => {
    if (stashBusyRef.current) return;
    stashBusyRef.current = true;
    loadSeqRef.current += 1;
    openTabsSeqRef.current += 1;
    setStashBusy(true);
    setActionError('');
    setStatusMessage('');
    if (mode === 'all') {
      setOpenTabs([]);
      setSelectedOpenTabIds([]);
    } else {
      setOpenTabs((prev) => prev.filter((t) => t.active));
      setSelectedOpenTabIds((prev) => {
        const activeIds = new Set(openTabs.filter((t) => t.active).map((t) => t.id));
        return prev.filter((id) => activeIds.has(id));
      });
    }
    try {
      const result = await stashCurrentWindowTabs(mode, { dedupe: prefs.dedupeOnStash });
      const refreshed = await loadStashGroups();
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(refreshed);
      if (result.closedCount === 0 && result.stashedCount === 0) {
        setStatusMessage(copy.stashEmptyNotice);
      } else {
        setStatusMessage(
          copy.stashDoneNotice(
            result.stashedCount,
            result.closedCount,
            result.skippedDuplicateCount,
            result.createdSafetyTab
          )
        );
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      stashBusyRef.current = false;
      if (mountedRef.current) {
        setStashBusy(false);
        void loadOpenTabs();
      }
    }
  };

  const handleToggleOpenTabSelect = (tabId: number) => {
    setSelectedOpenTabIds((prev) =>
      prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
    );
  };

  const handleToggleMultiSelectMode = () => {
    setMultiSelectMode((prev) => {
      if (prev) {
        setSelectedOpenTabIds([]);
        setSelectedGroupItems({});
      }
      return !prev;
    });
  };

  const stashSpecificTabIds = async (tabIds: number[]) => {
    if (stashBusyRef.current || tabIds.length === 0) return;
    const idSet = new Set(tabIds);
    const targetIds = openTabs.filter((t) => idSet.has(t.id)).map((t) => t.id);
    if (targetIds.length === 0) return;

    stashBusyRef.current = true;
    loadSeqRef.current += 1;
    openTabsSeqRef.current += 1;
    setStashBusy(true);
    setActionError('');
    setStatusMessage('');
    setOpenTabs((prev) => prev.filter((t) => !idSet.has(t.id)));
    setSelectedOpenTabIds((prev) => prev.filter((id) => !idSet.has(id)));
    try {
      const result = await stashSelectedTabs(targetIds, { dedupe: prefs.dedupeOnStash });
      const refreshed = await loadStashGroups();
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(refreshed);
      if (result.closedCount === 0 && result.stashedCount === 0) {
        setStatusMessage(copy.stashEmptyNotice);
      } else {
        setStatusMessage(
          copy.stashDoneNotice(
            result.stashedCount,
            result.closedCount,
            result.skippedDuplicateCount,
            result.createdSafetyTab
          )
        );
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      stashBusyRef.current = false;
      if (mountedRef.current) {
        setStashBusy(false);
        void loadOpenTabs();
      }
    }
  };

  const handleStashSelected = async () => {
    await stashSpecificTabIds(selectedOpenTabIds);
  };

  const handleStashSingleOpenTab = async (tabId: number) => {
    await stashSpecificTabIds([tabId]);
  };

  const handleToggleRestorePolicy = async () => {
    loadSeqRef.current += 1;
    setActionError('');
    try {
      const next = await saveTabStashPrefs({
        removeOnRestore: !prefs.removeOnRestore,
      });
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setPrefs(next);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    }
  };

  const handleToggleDedupe = async () => {
    loadSeqRef.current += 1;
    setActionError('');
    try {
      const next = await saveTabStashPrefs({
        dedupeOnStash: !prefs.dedupeOnStash,
      });
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setPrefs(next);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    }
  };

  const handleRestoreItem = async (groupId: string, itemId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await restoreStashItem(groupId, itemId, prefs.removeOnRestore);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      if (res.restoredCount > 0) {
        setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleToggleGroupItemSelect = (groupId: string, itemId: string) => {
    setSelectedGroupItems((prev) => {
      const current = prev[groupId] ?? [];
      const next = current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];
      if (next.length === 0) {
        const rest = { ...prev };
        delete rest[groupId];
        return rest;
      }
      return { ...prev, [groupId]: next };
    });
  };

  const handleSelectAllGroupItems = (group: StashGroup) => {
    setSelectedGroupItems((prev) => ({
      ...prev,
      [group.id]: group.tabs.map((t) => t.id),
    }));
  };

  const handleClearGroupSelection = (groupId: string) => {
    setSelectedGroupItems((prev) => {
      if (!(groupId in prev)) return prev;
      const rest = { ...prev };
      delete rest[groupId];
      return rest;
    });
  };

  const handleRestoreSelectedItems = async (groupId: string) => {
    const ids = selectedGroupItems[groupId] ?? [];
    if (groupActionBusyRef.current || ids.length === 0) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await restoreStashItems(groupId, ids, prefs.removeOnRestore);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      handleClearGroupSelection(groupId);
      if (res.restoredCount > 0) {
        setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
        void loadOpenTabs();
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleRestoreGroup = async (groupId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await restoreStashGroup(groupId, prefs.removeOnRestore);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      if (res.restoredCount > 0) {
        setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleRestoreAll = async () => {
    if (groupActionBusyRef.current || stashBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await restoreAllStashGroups(prefs.removeOnRestore);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      setStatusMessage(
        copy.restoreAllDoneNotice(res.restoredCount, res.keptInStash, res.keptLockedGroups)
      );
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleToggleLock = async (groupId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    try {
      const next = await toggleStashGroupLock(groupId);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(next);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleStartRename = (group: StashGroup) => {
    setRenamingGroupId(group.id);
    setRenameDraft(group.name || formatStashGroupDate(group.createdAt, lang));
  };

  const handleCommitRename = async (groupId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    const trimmed = renameDraft.trim();
    setRenamingGroupId(null);
    if (!trimmed) {
      groupActionBusyRef.current = false;
      return;
    }
    try {
      const next = await renameStashGroup(groupId, trimmed);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(next);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await deleteStashGroup(groupId);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      if (!res.deleted && res.reason === 'locked') {
        setActionError(copy.lockedDeleteBlocked);
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleDeleteItem = async (groupId: string, itemId: string) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await deleteStashItem(groupId, itemId);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(res.groups);
      if (!res.deleted && res.reason === 'locked') {
        setActionError(copy.lockedDeleteBlocked);
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatErrMessage(err));
      }
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleExport = async (format: 'text' | 'json') => {
    setActionError('');
    setStatusMessage('');
    if (groups.length === 0) {
      setStatusMessage(copy.noGroupsToExport);
      return;
    }

    const content =
      format === 'text' ? exportStashAsOneTabText(groups) : exportStashAsJson(groups);
    setExportPreview({ format, content });

    let copied = false;
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.clipboard?.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(content);
        copied = true;
      } catch {
        copied = false;
      }
    }

    const baseTitle =
      format === 'text' ? copy.exportPreviewTextTitle : copy.exportPreviewJsonTitle;
    setStatusMessage(
      `${baseTitle}${copied ? copy.exportCopiedSuffix : copy.exportFallbackSuffix}`
    );
  };

  const handleDownloadExport = () => {
    if (!exportPreview || typeof document === 'undefined') return;
    const isJson = exportPreview.format === 'json';
    const blob = new Blob([exportPreview.content], {
      type: isJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isJson ? 'laly-tab-stash.json' : 'laly-tab-stash.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleOpenImport = () => {
    setImportError('');
    setImportText('');
    setImportOpen(true);
  };

  const handleSubmitImport = async () => {
    if (importBusyRef.current) return;
    importBusyRef.current = true;
    loadSeqRef.current += 1;
    setImportBusy(true);
    setImportError('');
    setActionError('');
    setStatusMessage('');
    try {
      const res = await importStashPayload(importText, {
        dedupe: prefs.dedupeOnStash,
      });
      if (!mountedRef.current) return;
      if (!res.ok) {
        setImportError(lang === 'zh' ? res.messageZh : res.messageEn);
        return;
      }
      loadSeqRef.current += 1;
      setGroups(res.groups);
      setImportOpen(false);
      setImportText('');
      setStatusMessage(
        copy.importDoneNotice(
          res.addedGroups,
          res.addedTabs,
          res.skippedDuplicates,
          res.skippedInvalid
        )
      );
    } catch (err) {
      if (mountedRef.current) {
        setImportError(formatErrMessage(err));
      }
    } finally {
      importBusyRef.current = false;
      if (mountedRef.current) {
        setImportBusy(false);
      }
    }
  };

  const totalStashedItems = useMemo(
    () => groups.reduce((acc, g) => acc + g.tabs.length, 0),
    [groups]
  );

  const filteredGroups = useMemo(
    () => filterStashGroups(groups, searchQuery),
    [groups, searchQuery]
  );

  const filteredOpenTabs = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) return openTabs;
    return openTabs.filter(
      (tab) =>
        tab.title.toLowerCase().includes(needle) || tab.url.toLowerCase().includes(needle)
    );
  }, [openTabs, searchQuery]);

  const hasSearchQuery = searchQuery.trim().length > 0;
  const effectiveOpenTabsExpanded = hasSearchQuery || openTabsExpanded;
  const allFilteredOpenSelected =
    filteredOpenTabs.length > 0 &&
    filteredOpenTabs.every((tab) => selectedOpenTabIds.includes(tab.id));
  const selectedOpenCount = selectedOpenTabIds.length;
  const areAllFilteredGroupsCollapsed =
    filteredGroups.length > 0 && filteredGroups.every((g) => Boolean(collapsedGroups[g.id]));

  const handleToggleAllFilteredOpen = () => {
    if (allFilteredOpenSelected) {
      const visibleIds = new Set(filteredOpenTabs.map((t) => t.id));
      setSelectedOpenTabIds((prev) => prev.filter((id) => !visibleIds.has(id)));
      return;
    }
    const merged = new Set(selectedOpenTabIds);
    for (const tab of filteredOpenTabs) {
      merged.add(tab.id);
    }
    setSelectedOpenTabIds(Array.from(merged));
  };

  const handleToggleAllGroupsCollapsed = () => {
    const collapseNext = !areAllFilteredGroupsCollapsed;
    setCollapsedGroups((prev) => {
      const next = { ...prev };
      for (const g of filteredGroups) {
        next[g.id] = collapseNext;
      }
      return next;
    });
  };

  const bookmarkTargetAlreadyInLaly = useMemo(() => {
    if (!bookmarkTarget?.url || !favoritedUrlSet) return false;
    const key = normalizeUrlForBookmarkMatch(bookmarkTarget.url);
    return Boolean(key && favoritedUrlSet.has(key));
  }, [bookmarkTarget, favoritedUrlSet]);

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

  if (!permState.granted) {
    return (
      <BrowserToolsPermissionCard
        lang={lang}
        busy={grantBusy}
        error={permState.error}
        onGrant={handleGrant}
        featureFocus="stash"
      />
    );
  }

  return (
    <div
      data-testid="tab-stash-view"
      className="flex flex-col h-full min-h-0 overflow-hidden"
    >
      {/* Fixed top controls toolbar */}
      <div
        className="shrink-0 border-b px-3 py-2 space-y-2"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        {/* Row 1: One-click stash actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="stash-all-btn"
            disabled={stashBusy}
            onClick={() => void handleStash('all')}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            {stashBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            <span>{stashBusy ? copy.stashing : copy.stashAll}</span>
          </button>

          <button
            type="button"
            data-testid="stash-others-btn"
            disabled={stashBusy}
            onClick={() => void handleStash('others')}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-60"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{copy.stashOthers}</span>
          </button>

          <button
            type="button"
            data-testid="stash-restore-all-btn"
            disabled={stashBusy || totalStashedItems === 0}
            onClick={() => void handleRestoreAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--accent)',
            }}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>
              {totalStashedItems > 0
                ? copy.restoreAllCountBtn(totalStashedItems)
                : copy.restoreAllBtn}
            </span>
          </button>
        </div>

        {/* Row 2: Policy toggles + Import/Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="stash-restore-policy-toggle"
            aria-pressed={prefs.removeOnRestore}
            onClick={() => void handleToggleRestorePolicy()}
            className={`laly-chip ${prefs.removeOnRestore ? 'active' : ''}`}
          >
            <span>{prefs.removeOnRestore ? copy.restoreRemove : copy.restoreKeep}</span>
          </button>

          <button
            type="button"
            data-testid="stash-dedupe-toggle"
            aria-pressed={prefs.dedupeOnStash}
            onClick={() => void handleToggleDedupe()}
            className={`laly-chip ${prefs.dedupeOnStash ? 'active' : ''}`}
          >
            <span>{prefs.dedupeOnStash ? copy.dedupeOn : copy.dedupeOff}</span>
          </button>

          <button
            type="button"
            data-testid="stash-multiselect-toggle"
            aria-pressed={multiSelectMode}
            onClick={handleToggleMultiSelectMode}
            className={`laly-chip ${multiSelectMode ? 'active' : ''}`}
          >
            <span>{multiSelectMode ? copy.exitMultiSelect : copy.enterMultiSelect}</span>
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-testid="stash-export-text-btn"
              onClick={() => void handleExport('text')}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <FileText className="h-3 w-3" />
              <span>{copy.exportText}</span>
            </button>

            <button
              type="button"
              data-testid="stash-export-json-btn"
              onClick={() => void handleExport('json')}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <FileJson className="h-3 w-3" />
              <span>{copy.exportJson}</span>
            </button>

            <button
              type="button"
              data-testid="stash-import-btn"
              onClick={handleOpenImport}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <Upload className="h-3 w-3" />
              <span>{copy.importBtn}</span>
            </button>
          </div>
        </div>

        {/* Row 3: Keyword search */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            data-testid="stash-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="h-7 w-full rounded-md border pl-7 pr-6 text-[11.5px] outline-none focus:border-[var(--accent)]"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              data-testid="stash-search-clear"
              title={copy.clearSearchTitle}
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 inline-flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {actionError && (
          <div
            data-testid="stash-action-error"
            className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
          >
            {actionError}
          </div>
        )}

        {statusMessage && (
          <div
            data-testid="stash-status-banner"
            className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {statusMessage}
          </div>
        )}

        {exportPreview && (
          <div
            data-testid="stash-export-preview"
            className="rounded-lg border p-2 space-y-1.5"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold truncate">
                {exportPreview.format === 'text'
                  ? copy.exportPreviewTextTitle
                  : copy.exportPreviewJsonTitle}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="stash-export-download-btn"
                  onClick={handleDownloadExport}
                  className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer hover:border-[var(--accent)]"
                  style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <Download className="h-3 w-3" />
                  <span>{copy.exportDownloadBtn}</span>
                </button>
                <button
                  type="button"
                  data-testid="stash-export-close-btn"
                  onClick={() => setExportPreview(null)}
                  className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer hover:bg-[var(--soft)]"
                  style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                >
                  {copy.exportCloseBtn}
                </button>
              </div>
            </div>
            <textarea
              readOnly
              rows={3}
              value={exportPreview.content}
              className="w-full rounded border p-1.5 text-[10.5px] font-mono outline-none resize-none"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>
        )}
      </div>

      {/* Scrollable open tabs + group list with pb-14 PetMoverOverlay clearance */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden radar-scroll p-2.5 pb-14 space-y-2.5">
        {/* Live current window tabs section (expanded by default) */}
        <section
          data-testid="stash-open-tabs-section"
          className="rounded-xl border overflow-hidden"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div
            className={`flex flex-wrap items-center gap-1.5 px-2.5 py-2 ${
              effectiveOpenTabsExpanded ? 'border-b' : ''
            }`}
            style={{ borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              data-testid="stash-open-tabs-toggle"
              aria-expanded={effectiveOpenTabsExpanded}
              title={
                effectiveOpenTabsExpanded
                  ? copy.collapseOpenTabsTitle
                  : copy.expandOpenTabsTitle
              }
              onClick={() => setOpenTabsExpanded((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer hover:opacity-80"
            >
              {effectiveOpenTabsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
              )}
              <span className="min-w-0 truncate text-[12px] font-semibold">
                {copy.openTabsHeader}
              </span>
              <span
                data-testid="stash-open-tabs-count"
                className="laly-badge laly-badge-muted tabular-nums shrink-0"
              >
                {filteredOpenTabs.length}
              </span>
            </button>

            {multiSelectMode && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid="stash-open-select-all-btn"
                  disabled={filteredOpenTabs.length === 0 || stashBusy}
                  onClick={handleToggleAllFilteredOpen}
                  className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    background: 'var(--bg)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                >
                  {allFilteredOpenSelected ? copy.clearSelectShort : copy.selectAllShort}
                </button>

                <button
                  type="button"
                  data-testid="stash-selected-open-btn"
                  disabled={selectedOpenCount === 0 || stashBusy}
                  onClick={() => void handleStashSelected()}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
                  style={
                    selectedOpenCount > 0
                      ? { background: '#285a40', color: '#fffefa' }
                      : {
                          background: 'var(--soft)',
                          color: 'var(--muted)',
                          border: '1px solid var(--line)',
                        }
                  }
                >
                  {copy.stashSelectedBtn(selectedOpenCount)}
                </button>
              </div>
            )}
          </div>

          {effectiveOpenTabsExpanded && (
            <div
              data-testid="stash-open-tabs-list"
              className="max-h-56 overflow-y-auto overflow-x-hidden radar-scroll p-1 space-y-0.5"
            >
              {filteredOpenTabs.length === 0 ? (
                <div
                  className="px-2 py-2.5 text-center text-[11px]"
                  style={{ color: 'var(--muted)' }}
                >
                  {copy.openTabsEmpty}
                </div>
              ) : (
                filteredOpenTabs.map((tab) => {
                  const host = extractHostname(tab.url);
                  const checked = selectedOpenTabIds.includes(tab.id);
                  if (!multiSelectMode) {
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`stash-open-tab-${tab.id}`}
                        disabled={stashBusy}
                        title={`${copy.stashSingleTabTitle} · ${tab.url}`}
                        onClick={() => void handleStashSingleOpenTab(tab.id)}
                        className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left cursor-pointer hover:bg-[var(--soft)] disabled:opacity-50"
                      >
                        <StashTabFavicon item={tab} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium leading-tight">
                            {tab.title}
                          </div>
                          <div
                            className="truncate text-[10px] leading-tight"
                            style={{ color: 'var(--muted)' }}
                          >
                            {host || tab.url}
                          </div>
                        </div>
                        {tab.active && (
                          <span
                            className="laly-badge laly-badge-accent shrink-0"
                            style={{ fontSize: '9.5px', padding: '1px 5px' }}
                          >
                            {copy.activeTabBadge}
                          </span>
                        )}
                        <Archive
                          className="h-3 w-3 shrink-0 opacity-60"
                          style={{ color: 'var(--accent)' }}
                        />
                      </button>
                    );
                  }
                  return (
                    <label
                      key={tab.id}
                      data-testid={`stash-open-tab-${tab.id}`}
                      title={tab.url}
                      className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 cursor-pointer hover:bg-[var(--soft)]"
                    >
                      <input
                        type="checkbox"
                        data-testid={`stash-open-tab-checkbox-${tab.id}`}
                        checked={checked}
                        aria-label={`${copy.selectItemAria}: ${tab.title}`}
                        onChange={() => handleToggleOpenTabSelect(tab.id)}
                        className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40]"
                      />
                      <StashTabFavicon item={tab} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium leading-tight">
                          {tab.title}
                        </div>
                        <div
                          className="truncate text-[10px] leading-tight"
                          style={{ color: 'var(--muted)' }}
                        >
                          {host || tab.url}
                        </div>
                      </div>
                      {tab.active && (
                        <span
                          className="laly-badge laly-badge-accent shrink-0"
                          style={{ fontSize: '9.5px', padding: '1px 5px' }}
                        >
                          {copy.activeTabBadge}
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>
          )}
        </section>

        {filteredGroups.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
            <span
              className="text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--muted)' }}
            >
              {copy.stashedGroupsHeader(filteredGroups.length)}
            </span>
            {!hasSearchQuery && (
              <button
                type="button"
                data-testid="stash-toggle-all-groups-btn"
                onClick={handleToggleAllGroupsCollapsed}
                className="text-[10.5px] font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                {areAllFilteredGroupsCollapsed ? copy.expandAllGroups : copy.collapseAllGroups}
              </button>
            )}
          </div>
        )}

        {loadingData && groups.length === 0 ? (
          <div
            className="flex items-center justify-center gap-2 py-8 text-[12px]"
            style={{ color: 'var(--muted)' }}
          >
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{copy.loadingLabel}</span>
          </div>
        ) : filteredGroups.length === 0 ? (
          <div
            data-testid="stash-empty-state"
            className="rounded-xl border p-5 text-center space-y-1.5"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <FolderOpen
              className="mx-auto h-6 w-6 opacity-70"
              style={{ color: 'var(--muted)' }}
            />
            <div className="text-[12.5px] font-semibold">
              {searchQuery.trim() ? copy.emptySearchTitle : copy.emptyTitle}
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
              {searchQuery.trim() ? copy.emptySearchHint : copy.emptyHint}
            </p>
          </div>
        ) : (
          filteredGroups.map((group) => {
            const isRenaming = renamingGroupId === group.id;
            const isGroupExpanded = hasSearchQuery || !collapsedGroups[group.id];
            const groupSelectedIds = selectedGroupItems[group.id] ?? [];
            const selectedInGroupSet = new Set(groupSelectedIds);
            const allGroupSelected =
              group.tabs.length > 0 && group.tabs.every((t) => selectedInGroupSet.has(t.id));
            const displayName =
              group.name || formatStashGroupDate(group.createdAt, lang);

            return (
              <section
                key={group.id}
                data-testid={`stash-group-${group.id}`}
                className="rounded-xl border overflow-hidden"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                {/* Group Header */}
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-2 ${
                    isGroupExpanded ? 'border-b' : ''
                  }`}
                  style={{ borderColor: 'var(--line)' }}
                >
                  {isRenaming ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <input
                        type="text"
                        data-testid={`stash-group-rename-input-${group.id}`}
                        value={renameDraft}
                        placeholder={copy.renamePlaceholder}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCommitRename(group.id);
                          } else if (e.key === 'Escape') {
                            setRenamingGroupId(null);
                          }
                        }}
                        className="h-6 min-w-0 flex-1 rounded border px-1.5 text-[11.5px] outline-none focus:border-[var(--accent)]"
                        style={{
                          background: 'var(--bg)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      />
                      <button
                        type="button"
                        data-testid={`stash-group-rename-save-${group.id}`}
                        title={copy.saveRenameTitle}
                        onClick={() => void handleCommitRename(group.id)}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                        style={{ color: 'var(--accent)' }}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`stash-group-rename-cancel-${group.id}`}
                        title={copy.cancelRenameTitle}
                        onClick={() => setRenamingGroupId(null)}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                        style={{ color: 'var(--muted)' }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid={`stash-group-toggle-${group.id}`}
                      aria-expanded={isGroupExpanded}
                      title={isGroupExpanded ? copy.collapseGroupTitle : copy.expandGroupTitle}
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [group.id]: !prev[group.id],
                        }))
                      }
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer hover:opacity-85"
                    >
                      {isGroupExpanded ? (
                        <ChevronDown
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--muted)' }}
                        />
                      ) : (
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--muted)' }}
                        />
                      )}
                      <span
                        className="min-w-0 truncate text-[12px] font-semibold"
                        title={displayName}
                      >
                        {displayName}
                      </span>
                      <span
                        data-testid={`stash-group-count-${group.id}`}
                        className="laly-badge laly-badge-muted tabular-nums shrink-0"
                      >
                        {copy.tabUnit(group.tabs.length)}
                      </span>
                      {group.locked && (
                        <span
                          data-testid={`stash-group-locked-badge-${group.id}`}
                          className="laly-badge laly-badge-warn shrink-0"
                        >
                          <Lock className="h-2.5 w-2.5" />
                          <span>{copy.lockedBadge}</span>
                        </span>
                      )}
                    </button>
                  )}

                  {!isRenaming && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        data-testid={`stash-group-restore-${group.id}`}
                        title={copy.restoreGroupTitle}
                        onClick={() => void handleRestoreGroup(group.id)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                        style={{ color: 'var(--accent)' }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        data-testid={`stash-group-lock-${group.id}`}
                        title={group.locked ? copy.unlockGroupTitle : copy.lockGroupTitle}
                        onClick={() => void handleToggleLock(group.id)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                        style={{
                          color: group.locked ? 'var(--warn-fg)' : 'var(--muted)',
                        }}
                      >
                        {group.locked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid={`stash-group-rename-${group.id}`}
                        title={copy.renameGroupTitle}
                        onClick={() => handleStartRename(group)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                        style={{ color: 'var(--muted)' }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        data-testid={`stash-group-delete-${group.id}`}
                        disabled={group.locked}
                        title={
                          group.locked
                            ? copy.deleteGroupLockedTitle
                            : copy.deleteGroupTitle
                        }
                        onClick={() => void handleDeleteGroup(group.id)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)] disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ color: 'var(--danger-fg)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Group Multi-Select Batch Action Bar & Items (collapsible) */}
                {isGroupExpanded && (
                  <>
                    {multiSelectMode && groupSelectedIds.length > 0 && (
                      <div
                        data-testid={`stash-group-selection-bar-${group.id}`}
                        className="flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5 text-[11px]"
                        style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
                            {copy.groupSelectedSummary(groupSelectedIds.length, group.tabs.length)}
                          </span>
                          <button
                            type="button"
                            data-testid={`stash-group-select-all-${group.id}`}
                            onClick={() =>
                              allGroupSelected
                                ? handleClearGroupSelection(group.id)
                                : handleSelectAllGroupItems(group)
                            }
                            className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
                            style={{
                              background: 'var(--paper)',
                              borderColor: 'var(--line)',
                              color: 'var(--ink)',
                            }}
                          >
                            {allGroupSelected ? copy.clearSelectShort : copy.selectAllShort}
                          </button>
                          <button
                            type="button"
                            data-testid={`stash-group-clear-select-${group.id}`}
                            onClick={() => handleClearGroupSelection(group.id)}
                            className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:bg-[var(--paper)]"
                            style={{
                              background: 'var(--bg)',
                              borderColor: 'var(--line)',
                              color: 'var(--muted)',
                            }}
                          >
                            {copy.clearSelectShort}
                          </button>
                        </div>

                        <button
                          type="button"
                          data-testid={`stash-group-restore-selected-${group.id}`}
                          onClick={() => void handleRestoreSelectedItems(group.id)}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer hover:opacity-90"
                          style={{ background: '#285a40', color: '#fffefa' }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{copy.restoreSelectedBtn(groupSelectedIds.length)}</span>
                        </button>
                      </div>
                    )}

                    <div className="space-y-0.5 p-1">
                      {group.tabs.map((item) => {
                        const host = extractHostname(item.url);
                        const checked = selectedInGroupSet.has(item.id);
                        return (
                          <div
                            key={item.id}
                            data-testid={`stash-item-${item.id}`}
                            className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-[var(--soft)]"
                          >
                            {multiSelectMode && (
                              <input
                                type="checkbox"
                                data-testid={`stash-item-checkbox-${item.id}`}
                                checked={checked}
                                aria-label={`${copy.selectItemAria}: ${item.title}`}
                                onChange={() => handleToggleGroupItemSelect(group.id, item.id)}
                                className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40]"
                              />
                            )}
                            <button
                              type="button"
                              data-testid={`stash-item-restore-${item.id}`}
                              onClick={() =>
                                multiSelectMode
                                  ? handleToggleGroupItemSelect(group.id, item.id)
                                  : void handleRestoreItem(group.id, item.id)
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                              title={item.url}
                            >
                              <StashTabFavicon item={item} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[12px] font-medium leading-tight">
                                  {item.title}
                                </div>
                                <div
                                  className="truncate text-[10px] leading-tight"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  {host || item.url}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              data-testid={`stash-item-bookmark-${item.id}`}
                              title={copy.bookmarkItemTitle}
                              aria-label={copy.bookmarkItemTitle}
                              onClick={() =>
                                setBookmarkTarget({ title: item.title, url: item.url })
                              }
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                              style={{ color: 'var(--muted)' }}
                            >
                              <Bookmark className="h-3 w-3" />
                            </button>

                            {!group.locked && (
                              <button
                                type="button"
                                data-testid={`stash-item-delete-${item.id}`}
                                title={copy.deleteItemTitle}
                                onClick={() => void handleDeleteItem(group.id, item.id)}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)]"
                                style={{ color: 'var(--danger-fg)' }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            );
          })
        )}
      </div>

      {/* Inline React Import Dialog (zero window.prompt/alert) */}
      {importOpen && (
        <div
          data-testid="stash-import-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
        >
          <div
            className="w-full max-w-sm rounded-xl border p-3.5 space-y-2.5 shadow-lg"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold truncate">
                {copy.importDialogTitle}
              </h3>
              <button
                type="button"
                disabled={importBusy}
                onClick={() => setImportOpen(false)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
              {copy.importDialogHint}
            </p>

            <textarea
              data-testid="stash-import-textarea"
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={copy.importPlaceholder}
              className="w-full rounded-lg border p-2 text-[11px] font-mono outline-none focus:border-[var(--accent)]"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />

            {importError && (
              <div
                data-testid="stash-import-error"
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                {importError}
              </div>
            )}

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                data-testid="stash-import-cancel-btn"
                disabled={importBusy}
                onClick={() => setImportOpen(false)}
                className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {copy.importCancel}
              </button>
              <button
                type="button"
                data-testid="stash-import-submit-btn"
                disabled={importBusy}
                onClick={() => void handleSubmitImport()}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {importBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{importBusy ? copy.importing : copy.importSubmit}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <BookmarkSavePopover
        lang={lang}
        open={bookmarkTarget !== null}
        target={bookmarkTarget}
        alreadyInLalyFavorites={bookmarkTargetAlreadyInLaly}
        onClose={() => setBookmarkTarget(null)}
        onSaveToLalyFavorite={onSaveToLalyFavorite}
        onSaved={(summary) => {
          setStatusMessage(
            summary.bookmarkCreated
              ? copy.bookmarkSavedNotice
              : copy.bookmarkAlreadyNotice
          );
        }}
      />
    </div>
  );
};

export default TabStashView;
