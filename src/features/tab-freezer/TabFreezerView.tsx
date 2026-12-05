import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import type { Lang } from '../../types/radar';
import { BookmarkSavePopover } from '../browser-bookmarks/BookmarkSavePopover';
import {
  DEFAULT_TAB_FREEZER_PREFS,
  checkBrowserToolsPermissions,
  hasBrowserToolsPermissionsApi,
  loadTabFreezerPrefs,
  requestBrowserToolsPermissions,
  subscribeBrowserToolsPermissionChanges,
  type BrowserToolsPermissionState,
  type TabFreezerPrefs,
} from '../browser-tools';
import { BrowserToolsPermissionCard } from '../browser-tools/BrowserToolsPermissionCard';
import {
  clearActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
  type TabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { FreezerGroupSection } from './FreezerGroupSection';
import { FreezerHeader } from './FreezerHeader';
import { executeFreezerDrop } from './freezerDropOps';
import {
  EMPTY_TAB_FREEZER_SNAPSHOT,
  activateTab,
  freezeAllInactiveTabs,
  freezeGroupTabs,
  freezeSelectedTabs,
  freezeTab,
  moveTabToGroup,
  queryFreezerSnapshot,
  subscribeTabFreezerEvents,
  toggleTabLock,
  ungroupTab,
  wakeAllFrozenTabs,
  wakeSelectedTabs,
  wakeTab,
} from './freezerApi';
import { FREEZER_COPY } from './freezerCopy';
import { deriveFreezerViewData } from './freezerGroupOps';
import type { FreezerScope, TabFreezerSnapshot, TabFreezerTabItem, TabGroupInfo } from './types';

export interface TabFreezerViewProps {
  lang: Lang;
  isActive: boolean;
  initialPermissionState?: BrowserToolsPermissionState;
  initialSnapshot?: TabFreezerSnapshot;
  initialPrefs?: TabFreezerPrefs;
  favoritedUrlSet?: Set<string>;
  onSaveToLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
}

export const TabFreezerView: React.FC<TabFreezerViewProps> = ({
  lang,
  isActive,
  initialPermissionState,
  initialSnapshot,
  initialPrefs,
  favoritedUrlSet,
  onSaveToLalyFavorite,
}) => {
  const copy = FREEZER_COPY[lang];
  const [permState, setPermState] = useState<BrowserToolsPermissionState>(
    () =>
      initialPermissionState ?? {
        checked: false,
        tabs: false,
        tabGroups: false,
        granted: false,
        error: null,
      }
  );
  const [grantBusy, setGrantBusy] = useState(false);
  const [prefs, setPrefs] = useState<TabFreezerPrefs>(() => initialPrefs ?? DEFAULT_TAB_FREEZER_PREFS);
  const [snapshot, setSnapshot] = useState<TabFreezerSnapshot>(
    () => initialSnapshot ?? EMPTY_TAB_FREEZER_SNAPSHOT
  );
  const [initialLoaded, setInitialLoaded] = useState<boolean>(() =>
    Boolean(initialSnapshot || initialPrefs)
  );
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState<FreezerScope>('current');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedTabIds, setSelectedTabIds] = useState<number[]>([]);
  const [bookmarkTarget, setBookmarkTarget] = useState<{ title: string; url: string } | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [externalDropOver, setExternalDropOver] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const mountedRef = useRef(true);
  const refreshSeqRef = useRef(0);
  const grantBusyRef = useRef(false);
  const busyRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      refreshSeqRef.current += 1;
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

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
    void refreshPermissions();
    return subscribeBrowserToolsPermissionChanges(() => void refreshPermissions());
  }, [refreshPermissions]);

  const formatActionError = useCallback(
    (err: unknown): string =>
      err instanceof Error && err.message.trim() ? err.message : copy.actionErrorFallback,
    [copy.actionErrorFallback]
  );

  const showActionNotice = useCallback((message: string) => {
    setActionNotice(message);
    if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      if (mountedRef.current) setActionNotice(null);
    }, 3500);
  }, []);

  const refreshData = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const nextPrefs = await loadTabFreezerPrefs();
      const nextSnapshot = await queryFreezerSnapshot(nextPrefs, undefined, scope);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setPrefs(nextPrefs);
      setSnapshot(nextSnapshot);
      setNow(Date.now());
      setActionError(null);
    } catch (err) {
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setActionError(formatActionError(err));
    } finally {
      if (mountedRef.current && seq === refreshSeqRef.current) setInitialLoaded(true);
    }
  }, [formatActionError, scope]);

  useEffect(() => {
    if (!permState.granted || !isActive) {
      refreshSeqRef.current += 1;
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      if (!permState.granted) {
        setActionError(null);
        if (initialSnapshot === undefined && initialPrefs === undefined) setInitialLoaded(false);
      }
      return;
    }

    void refreshData();
    const scheduleRefresh = () => {
      if (refreshTimerRef.current !== null) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshData();
      }, 80);
    };

    const unsubEvents = subscribeTabFreezerEvents(scheduleRefresh, scheduleRefresh);
    const clockId = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      refreshSeqRef.current += 1;
      unsubEvents();
      clearInterval(clockId);
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, [permState.granted, isActive, refreshData, initialSnapshot, initialPrefs]);

  const handleGrantPermissions = () => {
    if (grantBusyRef.current) return;
    if (!hasBrowserToolsPermissionsApi()) {
      setPermState((prev) => ({ ...prev, checked: true, error: copy.permUnavailable }));
      return;
    }
    grantBusyRef.current = true;
    const pendingRequest = requestBrowserToolsPermissions();
    setGrantBusy(true);
    setPermState((prev) => ({ ...prev, error: null }));
    void pendingRequest
      .then((result) => {
        if (!mountedRef.current) return;
        setPermState({
          checked: true,
          tabs: result.tabs,
          tabGroups: result.tabGroups,
          granted: result.granted,
          error: result.granted ? null : copy.permDenied,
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

  const runBusyTask = async <T,>(task: () => Promise<T>, fallback: T): Promise<T> => {
    if (busyRef.current || !permState.granted) return fallback;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      return await task();
    } catch (err) {
      if (mountedRef.current) setActionError(formatActionError(err));
      return fallback;
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleApplyPrefs = async (nextPrefs: TabFreezerPrefs, requerySnapshot: boolean) => {
    if (!mountedRef.current) return;
    setPrefs(nextPrefs);
    if (!requerySnapshot) return;
    const nextSnapshot = await queryFreezerSnapshot(nextPrefs, undefined, scope);
    if (mountedRef.current) setSnapshot(nextSnapshot);
  };

  useEffect(() => {
    const validSet = new Set(snapshot.tabs.filter((t) => t.canFreeze || t.discarded).map((t) => t.id));
    setSelectedTabIds((prev) => {
      const next = prev.filter((id) => validSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [snapshot.tabs]);

  const {
    selectableTabs,
    selectedTabSet,
    selectedCounts,
    allSelectableSelected,
    currentTabWhitelisted,
    ungroupedTabs,
    tabsByGroupId,
  } = useMemo(
    () => deriveFreezerViewData(snapshot, prefs, selectedTabIds),
    [snapshot, prefs, selectedTabIds]
  );

  const handleToggleMultiSelectMode = () => {
    setMultiSelectMode((prev) => {
      if (prev) setSelectedTabIds([]);
      return !prev;
    });
  };

  const handleToggleTabSelect = (tabId: number) => {
    setSelectedTabIds((prev) =>
      prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
    );
  };

  const handleToggleSelectAllTabs = () => {
    setSelectedTabIds(allSelectableSelected ? [] : selectableTabs.map((t) => t.id));
  };

  const bookmarkTargetAlreadyInLaly = useMemo(() => {
    if (!bookmarkTarget?.url || !favoritedUrlSet) return false;
    const key = normalizeUrlForBookmarkMatch(bookmarkTarget.url);
    return Boolean(key && favoritedUrlSet.has(key));
  }, [bookmarkTarget, favoritedUrlSet]);

  if (!permState.checked && !isActive) return null;
  if (!permState.granted && !isActive) return null;

  return (
    <div data-testid="tab-freezer-view" className="flex flex-col h-full min-h-0 overflow-hidden">
      {!permState.checked ? (
        <div
          className="flex flex-1 items-center justify-center gap-2 p-6 text-[12px]"
          style={{ color: 'var(--muted)' }}
        >
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{copy.loadingLabel}</span>
        </div>
      ) : !permState.granted ? (
        <BrowserToolsPermissionCard
          lang={lang}
          busy={grantBusy}
          error={permState.error}
          onGrant={handleGrantPermissions}
          featureFocus="freezer"
        />
      ) : isActive && !initialLoaded ? (
        <div
          className="flex flex-1 items-center justify-center gap-2 p-6 text-[12px]"
          style={{ color: 'var(--muted)' }}
        >
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{copy.loadingLabel}</span>
        </div>
      ) : (
        <>
          <FreezerHeader
            copy={copy}
            snapshot={snapshot}
            prefs={prefs}
            busy={busy}
            scope={scope}
            multiSelectMode={multiSelectMode}
            selectedCount={selectedTabIds.length}
            selectableCount={selectableTabs.length}
            allSelectableSelected={allSelectableSelected}
            selectedCounts={selectedCounts}
            actionNotice={actionNotice}
            currentTabWhitelisted={currentTabWhitelisted}
            onScopeChange={setScope}
            onFreezeAll={() =>
              void runBusyTask(async () => {
                const res = await freezeAllInactiveTabs(snapshot.tabs, prefs);
                await refreshData();
                if (mountedRef.current) showActionNotice(copy.freezeDoneNotice(res.succeeded, res.skipped));
              }, undefined)
            }
            onWakeAll={() =>
              void runBusyTask(async () => {
                const res = await wakeAllFrozenTabs(snapshot.tabs);
                await refreshData();
                if (mountedRef.current) showActionNotice(copy.wakeDoneNotice(res.succeeded));
              }, undefined)
            }
            onToggleMultiSelectMode={handleToggleMultiSelectMode}
            onToggleSelectAllTabs={handleToggleSelectAllTabs}
            onFreezeSelected={() => {
              if (selectedCounts.freezable === 0) return;
              void runBusyTask(async () => {
                const res = await freezeSelectedTabs(snapshot.tabs, selectedTabIds, prefs);
                setSelectedTabIds([]);
                await refreshData();
                if (mountedRef.current) showActionNotice(copy.freezeDoneNotice(res.succeeded, res.skipped));
              }, undefined);
            }}
            onWakeSelected={() => {
              if (selectedCounts.frozen === 0) return;
              void runBusyTask(async () => {
                const res = await wakeSelectedTabs(snapshot.tabs, selectedTabIds);
                setSelectedTabIds([]);
                await refreshData();
                if (mountedRef.current) showActionNotice(copy.wakeDoneNotice(res.succeeded));
              }, undefined);
            }}
            onDismissNotice={() => setActionNotice(null)}
            runBusyTask={runBusyTask}
            onApplyPrefs={handleApplyPrefs}
          />

          <div
            data-testid="freezer-drop-surface"
            onDragOver={(e) => {
              if (!busy && hasTabOrUrlDragTypes(e)) {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                if (!externalDropOver) setExternalDropOver(true);
              }
            }}
            onDragLeave={(e) => {
              const related = e.relatedTarget as Node | null;
              if (related && e.currentTarget.contains(related)) return;
              if (externalDropOver) setExternalDropOver(false);
            }}
            onDrop={(e) => {
              setExternalDropOver(false);
              if (e.defaultPrevented || busy) return;
              const payload = readTabDropPayload(e);
              clearActiveInternalDrag();
              if (!payload) return;
              e.preventDefault();
              void runBusyTask(async () => {
                const res = await executeFreezerDrop(payload, snapshot, prefs);
                await refreshData();
                if (mountedRef.current) {
                  showActionNotice(
                    res.totalMatched === 0
                      ? copy.dropUnmatchedNotice
                      : copy.dropFreezeNotice(res.frozen, res.skippedProtected, res.unmatched)
                  );
                }
              }, undefined);
            }}
            className={`flex-1 min-h-0 overflow-y-auto radar-scroll p-2.5 pb-14 space-y-1.5 transition-all ${
              externalDropOver ? 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--soft)]/40' : ''
            }`}
          >
            {externalDropOver && (
              <div
                data-testid="freezer-drop-banner"
                className="rounded-lg border border-dashed px-2.5 py-1.5 text-center text-[11px] font-semibold"
                style={{
                  borderColor: 'var(--accent)',
                  background: 'var(--soft)',
                  color: 'var(--accent)',
                }}
              >
                {copy.dropHint}
              </div>
            )}
            {actionError && (
              <div
                data-testid="freezer-action-error"
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                <span className="min-w-0 flex-1 break-words">{actionError}</span>
                <button
                  type="button"
                  data-testid="freezer-retry-btn"
                  disabled={busy}
                  onClick={() => void refreshData()}
                  className="shrink-0 rounded border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
                  style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  {copy.retryBtn}
                </button>
              </div>
            )}

            <FreezerGroupSection
              snapshot={snapshot}
              tabsByGroupId={tabsByGroupId}
              ungroupedTabs={ungroupedTabs}
              lang={lang}
              copy={copy}
              now={now}
              busy={busy}
              multiSelectMode={multiSelectMode}
              selectedTabSet={selectedTabSet}
              onToggleSelect={handleToggleTabSelect}
              onActivateTab={(tab: TabFreezerTabItem) =>
                void runBusyTask(async () => {
                  await activateTab(tab.id, tab.windowId);
                  await refreshData();
                }, undefined)
              }
              onBookmarkTab={setBookmarkTarget}
              onToggleLock={(tabId: number) =>
                void runBusyTask(async () => {
                  const nextPrefs = await toggleTabLock(prefs, tabId);
                  await handleApplyPrefs(nextPrefs, true);
                }, undefined)
              }
              onToggleSingleFreeze={(tab: TabFreezerTabItem) =>
                void runBusyTask(async () => {
                  if (tab.discarded) await wakeTab(tab.id);
                  else if (tab.canFreeze) await freezeTab(tab.id);
                  await refreshData();
                }, undefined)
              }
              onFreezeGroup={(group: TabGroupInfo) =>
                void runBusyTask(async () => {
                  const res = await freezeGroupTabs(snapshot.tabs, group.id, prefs);
                  await refreshData();
                  if (mountedRef.current) showActionNotice(copy.freezeDoneNotice(res.succeeded, res.skipped));
                }, undefined)
              }
              onMoveTabToGroup={(tab: TabFreezerTabItem, group: TabGroupInfo) =>
                void runBusyTask(async () => {
                  const ok = await moveTabToGroup(tab.id, group.id, group.windowId, tab.windowId);
                  await refreshData();
                  if (mountedRef.current && ok) {
                    showActionNotice(copy.movedToGroupNotice(group.title || copy.untitledGroup));
                  }
                }, undefined)
              }
              onUngroupTab={(tab: TabFreezerTabItem) =>
                void runBusyTask(async () => {
                  const ok = await ungroupTab(tab.id);
                  await refreshData();
                  if (mountedRef.current && ok) showActionNotice(copy.ungroupedNotice);
                }, undefined)
              }
              onDropExternalToGroup={(payload: TabDropPayload, group: TabGroupInfo) =>
                void runBusyTask(async () => {
                  const res = await executeFreezerDrop(payload, snapshot, prefs, group);
                  await refreshData();
                  if (mountedRef.current) {
                    showActionNotice(
                      res.totalMatched === 0
                        ? copy.dropUnmatchedNotice
                        : copy.dropGroupFreezeNotice(
                            group.title || copy.untitledGroup,
                            res.movedToGroup,
                            res.frozen,
                            res.skippedProtected
                          )
                    );
                  }
                }, undefined)
              }
            />

            <p className="pt-1 text-center text-[10px] leading-snug" style={{ color: 'var(--muted)' }}>
              {copy.nativeTip}
            </p>
          </div>
        </>
      )}

      <BookmarkSavePopover
        lang={lang}
        open={bookmarkTarget !== null}
        target={bookmarkTarget}
        alreadyInLalyFavorites={bookmarkTargetAlreadyInLaly}
        onClose={() => setBookmarkTarget(null)}
        onSaveToLalyFavorite={onSaveToLalyFavorite}
        onSaved={(summary) =>
          showActionNotice(summary.bookmarkCreated ? copy.bookmarkSavedNotice : copy.bookmarkAlreadyNotice)
        }
      />
    </div>
  );
};
