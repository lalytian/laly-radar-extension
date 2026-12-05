import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import type { Lang } from '../../types/radar';
import {
  checkBrowserToolsPermissions,
  hasBrowserToolsPermissionsApi,
  requestBrowserToolsPermissions,
  subscribeBrowserToolsPermissionChanges,
  type BrowserToolsPermissionState,
} from '../browser-tools';
import type { ExportPreviewState } from './StashExportModal';
import {
  deleteStashGroup,
  deleteStashItem,
  exportStashAsJson,
  exportStashAsOneTabText,
  filterStashGroups,
  importStashPayload,
  listStashableCurrentWindowTabs,
  reconcileHibernatedGroups,
  renameStashGroup,
  restoreAllStashGroups,
  restoreStashGroup,
  restoreStashItem,
  restoreStashItems,
  stashCurrentWindowTabs,
  stashDroppedItems,
  stashSelectedTabs,
  toggleStashGroupLock,
} from './stashApi';
import type { TabDropPayload } from '../browser-tools/tabDropProtocol';
import { downloadStashTextFile } from './stashParsers';
import { STASH_COPY } from './stashCopy';
import {
  DEFAULT_TAB_STASH_PREFS,
  StashStorageError,
  TAB_STASH_GROUPS_STORAGE_KEY,
  TAB_STASH_PREFS_STORAGE_KEY,
  loadStashGroups,
  loadTabStashPrefs,
  saveTabStashPrefs,
} from './storage';
import type { OpenStashableTab, StashGroup, StashMode, TabStashPrefs } from './types';

export interface UseTabStashControllerOptions {
  lang: Lang;
  isActive: boolean;
  initialPermState?: BrowserToolsPermissionState;
  initialGroups?: StashGroup[];
  initialOpenTabs?: OpenStashableTab[];
  initialPrefs?: TabStashPrefs;
  favoritedUrlSet?: Set<string>;
}

export function useTabStashController({
  lang,
  isActive,
  initialPermState,
  initialGroups,
  initialOpenTabs,
  initialPrefs,
  favoritedUrlSet,
}: UseTabStashControllerOptions) {
  const copy = STASH_COPY[lang];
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
  const [prefs, setPrefs] = useState<TabStashPrefs>(() => initialPrefs ?? DEFAULT_TAB_STASH_PREFS);
  const [loadingData, setLoadingData] = useState(false);
  const [stashBusy, setStashBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [exportPreview, setExportPreview] = useState<ExportPreviewState | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<{ title: string; url: string } | null>(null);

  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const hasLoadedOnceRef = useRef(Boolean(initialGroups !== undefined && initialPrefs !== undefined));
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
      if (err instanceof Error && err.message) return err.message;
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
    return subscribeBrowserToolsPermissionChanges(() => void refreshPermissions());
  }, [initialPermState?.checked, refreshPermissions]);

  const loadWorkspaceData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!hasLoadedOnceRef.current) setLoadingData(true);
    try {
      const [loadedGroups, loadedPrefs] = await Promise.all([loadStashGroups(), loadTabStashPrefs()]);
      const reconciled = await reconcileHibernatedGroups(loadedGroups);
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      hasLoadedOnceRef.current = true;
      setGroups(reconciled.groups);
      setPrefs(loadedPrefs);
    } catch (err) {
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setActionError(formatErrMessage(err));
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) setLoadingData(false);
    }
  }, [formatErrMessage]);

  useEffect(() => {
    if (!permState.granted) {
      loadSeqRef.current += 1;
      setLoadingData(false);
      setImportOpen(false);
      setExportPreview(null);
      return;
    }
    if (!isActive) {
      loadSeqRef.current += 1;
      setLoadingData(false);
      return;
    }
    if (initialGroups !== undefined && initialPrefs !== undefined) return;
    void loadWorkspaceData();
  }, [permState.granted, isActive, initialGroups, initialPrefs, loadWorkspaceData]);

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
    for (const ev of events) ev?.addListener?.(scheduleRefresh);
    return () => {
      if (openTabsRefreshTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(openTabsRefreshTimerRef.current);
        openTabsRefreshTimerRef.current = null;
      }
      for (const ev of events) ev?.removeListener?.(scheduleRefresh);
    };
  }, [permState.granted, isActive, initialOpenTabs, loadOpenTabs]);

  useEffect(() => {
    const validIds = new Set(openTabs.map((t) => t.id));
    setSelectedOpenTabIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [openTabs]);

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
    if (!permState.granted || typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (TAB_STASH_GROUPS_STORAGE_KEY in changes || TAB_STASH_PREFS_STORAGE_KEY in changes) {
        void loadWorkspaceData();
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage?.onChanged?.removeListener(handleStorageChange);
  }, [permState.granted, loadWorkspaceData]);

  const handleGrant = () => {
    if (grantBusyRef.current) return;
    if (!hasBrowserToolsPermissionsApi()) {
      setPermState((prev) => ({ ...prev, checked: true, granted: false, error: copy.permUnavailable }));
      return;
    }
    grantBusyRef.current = true;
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
        setPermState((prev) => ({ ...prev, checked: true, granted: false, error: copy.permDenied }));
      })
      .finally(() => {
        grantBusyRef.current = false;
        if (mountedRef.current) setGrantBusy(false);
      });
  };

  const runStashTask = async (
    fn: () => Promise<{
      stashedCount: number;
      closedCount: number;
      hibernatedCount?: number;
      skippedDuplicateCount: number;
      createdSafetyTab: boolean;
    }>
  ) => {
    stashBusyRef.current = true;
    loadSeqRef.current += 1;
    openTabsSeqRef.current += 1;
    setStashBusy(true);
    setActionError('');
    setStatusMessage('');
    try {
      const result = await fn();
      const refreshed = await loadStashGroups();
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setGroups(refreshed);
      const hibCount = result.hibernatedCount ?? 0;
      setStatusMessage(
        result.closedCount === 0 && result.stashedCount === 0 && hibCount === 0
          ? copy.stashEmptyNotice
          : copy.stashDoneNotice(
              result.stashedCount,
              result.closedCount,
              result.skippedDuplicateCount,
              result.createdSafetyTab,
              hibCount
            )
      );
    } catch (err) {
      if (mountedRef.current) setActionError(formatErrMessage(err));
    } finally {
      stashBusyRef.current = false;
      if (mountedRef.current) {
        setStashBusy(false);
        void loadOpenTabs();
      }
    }
  };

  const handleStash = (mode: StashMode) => {
    if (stashBusyRef.current) return;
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
    void runStashTask(() =>
      stashCurrentWindowTabs(mode, { dedupe: prefs.dedupeOnStash, stashMode: prefs.stashMode })
    );
  };

  const stashSpecificTabIds = (tabIds: number[]) => {
    if (stashBusyRef.current || tabIds.length === 0) return;
    const idSet = new Set(tabIds);
    const targetIds = openTabs.filter((t) => idSet.has(t.id)).map((t) => t.id);
    if (targetIds.length === 0) return;
    setOpenTabs((prev) => prev.filter((t) => !idSet.has(t.id)));
    setSelectedOpenTabIds((prev) => prev.filter((id) => !idSet.has(id)));
    void runStashTask(() =>
      stashSelectedTabs(targetIds, { dedupe: prefs.dedupeOnStash, stashMode: prefs.stashMode })
    );
  };

  const handleDropItems = (payload: TabDropPayload, targetGroupId?: string) => {
    if (stashBusyRef.current || payload.items.length === 0) return;
    void runStashTask(async () => {
      const res = await stashDroppedItems(payload.items, {
        targetGroupId,
        stashMode: prefs.stashMode,
        dedupe: prefs.dedupeOnStash,
      });
      if (!res.ok && res.reason === 'locked') throw new Error(copy.lockedDeleteBlocked);
      return {
        stashedCount: res.addedCount,
        closedCount: res.closedCount,
        hibernatedCount: res.hibernatedCount,
        skippedDuplicateCount: res.skippedDuplicateCount,
        createdSafetyTab: res.createdSafetyTab,
      };
    });
  };

  const runGroupAction = async (task: () => Promise<void>) => {
    if (groupActionBusyRef.current) return;
    groupActionBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    try {
      await task();
    } catch (err) {
      if (mountedRef.current) setActionError(formatErrMessage(err));
    } finally {
      groupActionBusyRef.current = false;
    }
  };

  const handleTogglePref = async (patch: Partial<TabStashPrefs>) => {
    loadSeqRef.current += 1;
    setActionError('');
    try {
      const next = await saveTabStashPrefs(patch);
      if (!mountedRef.current) return;
      loadSeqRef.current += 1;
      setPrefs(next);
    } catch (err) {
      if (mountedRef.current) setActionError(formatErrMessage(err));
    }
  };

  const handleClearGroupSelection = (groupId: string) => {
    setSelectedGroupItems((prev) => {
      if (!(groupId in prev)) return prev;
      const rest = { ...prev };
      delete rest[groupId];
      return rest;
    });
  };

  const handleExport = async (format: 'text' | 'json') => {
    setActionError('');
    setStatusMessage('');
    if (groups.length === 0) {
      setStatusMessage(copy.noGroupsToExport);
      return;
    }
    const content = format === 'text' ? exportStashAsOneTabText(groups) : exportStashAsJson(groups);
    setExportPreview({ format, content });
    let copied = false;
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(content);
        copied = true;
      } catch {
        copied = false;
      }
    }
    const baseTitle = format === 'text' ? copy.exportPreviewTextTitle : copy.exportPreviewJsonTitle;
    setStatusMessage(`${baseTitle}${copied ? copy.exportCopiedSuffix : copy.exportFallbackSuffix}`);
  };

  const handleDownloadExport = () => {
    if (!exportPreview) return;
    downloadStashTextFile(exportPreview.format, exportPreview.content);
  };

  const handleSubmitImport = async (rawText: string): Promise<{ ok: boolean; error?: string }> => {
    if (importBusyRef.current) return { ok: false };
    importBusyRef.current = true;
    loadSeqRef.current += 1;
    setActionError('');
    setStatusMessage('');
    try {
      const res = await importStashPayload(rawText, { dedupe: prefs.dedupeOnStash });
      if (!mountedRef.current) return { ok: false };
      if (!res.ok) {
        return { ok: false, error: lang === 'zh' ? res.messageZh : res.messageEn };
      }
      loadSeqRef.current += 1;
      setGroups(res.groups);
      setStatusMessage(
        copy.importDoneNotice(res.addedGroups, res.addedTabs, res.skippedDuplicates, res.skippedInvalid)
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrMessage(err) };
    } finally {
      importBusyRef.current = false;
    }
  };

  const totalStashedItems = useMemo(() => groups.reduce((acc, g) => acc + g.tabs.length, 0), [groups]);
  const filteredGroups = useMemo(() => filterStashGroups(groups, searchQuery), [groups, searchQuery]);
  const filteredOpenTabs = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) return openTabs;
    return openTabs.filter(
      (tab) => tab.title.toLowerCase().includes(needle) || tab.url.toLowerCase().includes(needle)
    );
  }, [openTabs, searchQuery]);

  const hasSearchQuery = searchQuery.trim().length > 0;
  const effectiveOpenTabsExpanded = hasSearchQuery || openTabsExpanded;
  const allFilteredOpenSelected =
    filteredOpenTabs.length > 0 && filteredOpenTabs.every((tab) => selectedOpenTabIds.includes(tab.id));
  const areAllFilteredGroupsCollapsed =
    filteredGroups.length > 0 && filteredGroups.every((g) => Boolean(collapsedGroups[g.id]));
  const bookmarkTargetAlreadyInLaly = useMemo(() => {
    if (!bookmarkTarget?.url || !favoritedUrlSet) return false;
    const key = normalizeUrlForBookmarkMatch(bookmarkTarget.url);
    return Boolean(key && favoritedUrlSet.has(key));
  }, [bookmarkTarget, favoritedUrlSet]);

  return {
    copy, permState, grantBusy, groups, loadingData, stashBusy, prefs, multiSelectMode,
    searchQuery, setSearchQuery, statusMessage, setStatusMessage, actionError, setActionError,
    importOpen, setImportOpen, exportPreview, setExportPreview, bookmarkTarget, setBookmarkTarget,
    openTabsExpanded, setOpenTabsExpanded, selectedOpenTabIds, collapsedGroups, setCollapsedGroups,
    selectedGroupItems, setSelectedGroupItems, totalStashedItems, filteredGroups, filteredOpenTabs,
    hasSearchQuery, effectiveOpenTabsExpanded, allFilteredOpenSelected, areAllFilteredGroupsCollapsed,
    bookmarkTargetAlreadyInLaly, handleGrant, handleStash, stashSpecificTabIds, handleDropItems, runGroupAction,
    handleTogglePref, handleClearGroupSelection, handleExport, handleDownloadExport, handleSubmitImport,
    loadOpenTabs, setGroups, setMultiSelectMode, setSelectedOpenTabIds,
    handleRestoreAll: () => {
      if (stashBusyRef.current) return;
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await restoreAllStashGroups(prefs.removeOnRestore);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        setStatusMessage(copy.restoreAllDoneNotice(res.restoredCount, res.keptInStash, res.keptLockedGroups));
      });
    },
    handleRestoreGroup: (groupId: string) => {
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await restoreStashGroup(groupId, prefs.removeOnRestore);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        if (res.restoredCount > 0) setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
      });
    },
    handleRestoreItem: (groupId: string, itemId: string) => {
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await restoreStashItem(groupId, itemId, prefs.removeOnRestore);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        if (res.restoredCount > 0) setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
      });
    },
    handleRestoreSelectedItems: (groupId: string) => {
      const ids = selectedGroupItems[groupId] ?? [];
      if (ids.length === 0) return;
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await restoreStashItems(groupId, ids, prefs.removeOnRestore);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        handleClearGroupSelection(groupId);
        if (res.restoredCount > 0) {
          setStatusMessage(copy.restoreDoneNotice(res.restoredCount, res.keptInStash));
          void loadOpenTabs();
        }
      });
    },
    handleToggleLock: (groupId: string) =>
      void runGroupAction(async () => {
        const next = await toggleStashGroupLock(groupId);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(next);
      }),
    handleCommitRename: (groupId: string, name: string) =>
      void runGroupAction(async () => {
        const next = await renameStashGroup(groupId, name);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(next);
      }),
    handleDeleteGroup: (groupId: string) => {
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await deleteStashGroup(groupId);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        if (!res.deleted && res.reason === 'locked') setActionError(copy.lockedDeleteBlocked);
      });
    },
    handleDeleteItem: (groupId: string, itemId: string) => {
      setStatusMessage('');
      void runGroupAction(async () => {
        const res = await deleteStashItem(groupId, itemId);
        if (!mountedRef.current) return;
        loadSeqRef.current += 1;
        setGroups(res.groups);
        if (!res.deleted && res.reason === 'locked') setActionError(copy.lockedDeleteBlocked);
      });
    },
  };
}
