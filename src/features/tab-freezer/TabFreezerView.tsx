import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  Shield,
  Snowflake,
  Sun,
  Unlock,
  X,
} from 'lucide-react';
import { formatVendorInitial } from '../../lib/format';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import { BookmarkSavePopover } from '../browser-bookmarks/BookmarkSavePopover';
import {
  AUTO_FREEZE_MINUTES_OPTIONS,
  BrowserToolsPermissionCard,
  DEFAULT_TAB_FREEZER_PREFS,
  checkBrowserToolsPermissions,
  formatIdleDuration,
  hasBrowserToolsPermissionsApi,
  isRestrictedTabUrl,
  loadTabFreezerPrefs,
  requestBrowserToolsPermissions,
  sanitizeTabFaviconUrl,
  subscribeBrowserToolsPermissionChanges,
  type AutoFreezeMinutes,
  type BrowserToolsPermissionState,
  type TabFreezerPrefs,
  type TabProtectionReason,
} from '../browser-tools';
import {
  EMPTY_TAB_FREEZER_SNAPSHOT,
  activateTab,
  addWhitelistDomain,
  freezeAllInactiveTabs,
  freezeGroupTabs,
  freezeSelectedTabs,
  freezeTab,
  moveTabToGroup,
  queryFreezerSnapshot,
  removeWhitelistDomain,
  subscribeTabFreezerEvents,
  toggleTabLock,
  ungroupTab,
  updateAutoFreezeMinutes,
  wakeAllFrozenTabs,
  wakeSelectedTabs,
  wakeTab,
  whitelistActiveTabDomain,
} from './freezerApi';
import type {
  FreezerScope,
  TabFreezerSnapshot,
  TabFreezerTabItem,
  TabGroupColor,
  TabGroupInfo,
} from './types';

export interface TabFreezerViewProps {
  lang: Lang;
  isActive: boolean;
  initialPermissionState?: BrowserToolsPermissionState;
  initialSnapshot?: TabFreezerSnapshot;
  initialPrefs?: TabFreezerPrefs;
  favoritedUrlSet?: Set<string>;
  onSaveToLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
}

interface FreezerCopy {
  loadingLabel: string;
  permUnavailable: string;
  permDenied: string;
  totalLabel: (n: number) => string;
  activeLabel: (n: number) => string;
  frozenLabel: (n: number) => string;
  protectedLabel: (n: number) => string;
  freezeAllBtn: string;
  freezeAllCountBtn: (n: number) => string;
  wakeAllBtn: string;
  scopeCurrent: string;
  scopeAll: string;
  freezeDoneNotice: (succeeded: number, skipped: number) => string;
  wakeDoneNotice: (succeeded: number) => string;
  autoFreezeLabel: string;
  autoOptions: Record<AutoFreezeMinutes, string>;
  whitelistTitle: string;
  whitelistCurrentBtn: string;
  whitelistCurrentDone: string;
  whitelistInputPlaceholder: string;
  whitelistAddBtn: string;
  whitelistEmptyHint: string;
  whitelistEmptyError: string;
  whitelistInvalidError: string;
  emptyTabsTitle: string;
  emptyTabsHint: string;
  statusFrozen: string;
  statusFreezable: string;
  protectionLabels: Record<Exclude<TabProtectionReason, null>, string>;
  freezeBtn: string;
  wakeBtn: string;
  lockTitle: string;
  unlockTitle: string;
  removeWhitelistTitle: (domain: string) => string;
  actionErrorFallback: string;
  retryBtn: string;
  nativeTip: string;
  activateTabTitle: string;
  untitledGroup: string;
  ungroupedTitle: string;
  freezeGroupBtn: string;
  bookmarkBtnTitle: string;
  dragTabTitle: string;
  movedToGroupNotice: (groupTitle: string) => string;
  ungroupedNotice: string;
  bookmarkSavedNotice: string;
  bookmarkAlreadyNotice: string;
  enterMultiSelect: string;
  exitMultiSelect: string;
  selectAllShort: string;
  clearSelectShort: string;
  selectedSummary: (count: number) => string;
  freezeSelectedBtn: (count: number) => string;
  wakeSelectedBtn: (count: number) => string;
  selectTabAria: string;
}

const TAB_GROUP_COLOR_HEX: Record<TabGroupColor, string> = {
  grey: '#5f6368',
  blue: '#1a73e8',
  red: '#d93025',
  yellow: '#f9ab00',
  green: '#1e8e3e',
  pink: '#d01884',
  purple: '#9334e6',
  cyan: '#007b83',
  orange: '#e8710a',
};

const COPY: Record<Lang, FreezerCopy> = {
  zh: {
    loadingLabel: '正在检查浏览器权限…',
    permUnavailable: '当前环境不支持可选权限申请，请在 Chrome 扩展侧边栏中打开。',
    permDenied: '未授予 tabs 与 tabGroups 权限，无法读取或冻结标签页。请点击下方按钮重试授权。',
    totalLabel: (n) => `共 ${n} 页`,
    activeLabel: (n) => `活跃 ${n}`,
    frozenLabel: (n) => `已冻结 ${n}`,
    protectedLabel: (n) => `受保护 ${n}`,
    freezeAllBtn: '一键冻结',
    freezeAllCountBtn: (n) => `一键冻结 (${n})`,
    wakeAllBtn: '全部唤醒',
    scopeCurrent: '当前窗口',
    scopeAll: '全部窗口',
    freezeDoneNotice: (succeeded, skipped) =>
      succeeded > 0
        ? `已一键冻结 ${succeeded} 个非活跃标签页（跳过受保护 ${skipped} 个）`
        : '当前范围暂无可冻结的非活跃标签页',
    wakeDoneNotice: (succeeded) =>
      succeeded > 0 ? `已唤醒 ${succeeded} 个已冻结标签页` : '当前没有需要唤醒的标签页',
    autoFreezeLabel: '后台定时自动冻结',
    autoOptions: {
      0: '关闭',
      5: '空闲 5 分钟',
      15: '空闲 15 分钟',
      30: '空闲 30 分钟',
      60: '空闲 60 分钟',
    },
    whitelistTitle: '域名白名单',
    whitelistCurrentBtn: '加白当前页',
    whitelistCurrentDone: '当前页已加白',
    whitelistInputPlaceholder: '输入域名，如 github.com 或 [::1]',
    whitelistAddBtn: '添加',
    whitelistEmptyHint: '白名单域名下的标签页不会被手动批冻或后台自动冻结。',
    whitelistEmptyError: '请输入需要保护的域名。',
    whitelistInvalidError: '域名格式无效（禁止空白、非 http/https 协议或未加方括号的冒号）。',
    emptyTabsTitle: '当前窗口暂无可展示的标签页',
    emptyTabsHint: '打开网页标签后，将在此实时显示冻结与保护状态。',
    statusFrozen: '已冻结',
    statusFreezable: '可冻结',
    protectionLabels: {
      active: '当前页',
      pinned: '已固定',
      audible: '播放音频',
      system: '系统页',
      locked: '已锁定',
      whitelist: '白名单',
    },
    freezeBtn: '冻结',
    wakeBtn: '唤醒',
    lockTitle: '锁定防冻结',
    unlockTitle: '取消锁定',
    removeWhitelistTitle: (domain) => `移除白名单域名 ${domain}`,
    actionErrorFallback: '读取或保存冻结配置失败，请重试。',
    retryBtn: '重试',
    nativeTip: '点击标签页可立即切换激活（冻结页会自动唤醒）；使用 Chrome 原生 discard 释放内存，卸载扩展不丢标签。',
    activateTabTitle: '点击切换到该标签页（冻结页会自动唤醒）',
    untitledGroup: '未命名标签组',
    ungroupedTitle: '未分组标签页',
    freezeGroupBtn: '冻结本组',
    bookmarkBtnTitle: '收藏到浏览器书签 / Laly 收藏',
    dragTabTitle: '拖拽移动到标签组或未分组区域',
    movedToGroupNotice: (groupTitle) => `已移入标签组「${groupTitle}」`,
    ungroupedNotice: '已移出标签组',
    bookmarkSavedNotice: '已收藏到 Chrome 书签',
    bookmarkAlreadyNotice: '该网页已在目标书签目录中',
    enterMultiSelect: '多选',
    exitMultiSelect: '单选',
    selectAllShort: '全选',
    clearSelectShort: '取消',
    selectedSummary: (count) => `已选 ${count}`,
    freezeSelectedBtn: (count) => (count > 0 ? `冻结选中 (${count})` : '冻结选中'),
    wakeSelectedBtn: (count) => (count > 0 ? `唤醒选中 (${count})` : '唤醒选中'),
    selectTabAria: '选择标签',
  },
  en: {
    loadingLabel: 'Checking browser permissions…',
    permUnavailable: 'Optional permissions API is unavailable in this environment.',
    permDenied: 'tabs and tabGroups permissions were not granted. Click below to retry.',
    totalLabel: (n) => `${n} tabs`,
    activeLabel: (n) => `Active ${n}`,
    frozenLabel: (n) => `Frozen ${n}`,
    protectedLabel: (n) => `Protected ${n}`,
    freezeAllBtn: 'One-Click Freeze',
    freezeAllCountBtn: (n) => `One-Click Freeze (${n})`,
    wakeAllBtn: 'Wake All',
    scopeCurrent: 'Current Window',
    scopeAll: 'All Windows',
    freezeDoneNotice: (succeeded, skipped) =>
      succeeded > 0
        ? `Froze ${succeeded} idle tab${succeeded === 1 ? '' : 's'} (skipped ${skipped} protected)`
        : 'No freezable idle tabs in this scope',
    wakeDoneNotice: (succeeded) =>
      succeeded > 0
        ? `Woke ${succeeded} frozen tab${succeeded === 1 ? '' : 's'}`
        : 'No frozen tabs to wake',
    autoFreezeLabel: 'Auto-freeze idle tabs',
    autoOptions: {
      0: 'Off',
      5: 'After 5 min',
      15: 'After 15 min',
      30: 'After 30 min',
      60: 'After 60 min',
    },
    whitelistTitle: 'Domain Whitelist',
    whitelistCurrentBtn: 'Whitelist Current',
    whitelistCurrentDone: 'Current Whitelisted',
    whitelistInputPlaceholder: 'Domain e.g. github.com or [::1]',
    whitelistAddBtn: 'Add',
    whitelistEmptyHint: 'Tabs matching whitelisted domains are skipped during batch and auto-freeze.',
    whitelistEmptyError: 'Enter a domain to whitelist.',
    whitelistInvalidError: 'Invalid domain (no spaces, restricted schemes, or unbracketed colons).',
    emptyTabsTitle: 'No open tabs in current window',
    emptyTabsHint: 'Open tabs will appear here with live freeze and protection status.',
    statusFrozen: 'Frozen',
    statusFreezable: 'Idle',
    protectionLabels: {
      active: 'Active',
      pinned: 'Pinned',
      audible: 'Audible',
      system: 'System',
      locked: 'Locked',
      whitelist: 'Whitelist',
    },
    freezeBtn: 'Freeze',
    wakeBtn: 'Wake',
    lockTitle: 'Lock from freezing',
    unlockTitle: 'Unlock tab',
    removeWhitelistTitle: (domain) => `Remove ${domain} from whitelist`,
    actionErrorFallback: 'Failed to read or update tab freezer state. Please retry.',
    retryBtn: 'Retry',
    nativeTip: 'Click any tab row to focus it (frozen tabs wake automatically); uses native chrome.tabs.discard.',
    activateTabTitle: 'Click to switch to tab (wakes if frozen)',
    untitledGroup: 'Untitled Group',
    ungroupedTitle: 'Ungrouped Tabs',
    freezeGroupBtn: 'Freeze Group',
    bookmarkBtnTitle: 'Save to Chrome Bookmarks / Laly Favorites',
    dragTabTitle: 'Drag to move into or out of a tab group',
    movedToGroupNotice: (groupTitle) => `Moved into group "${groupTitle}"`,
    ungroupedNotice: 'Removed from tab group',
    bookmarkSavedNotice: 'Saved to Chrome Bookmarks',
    bookmarkAlreadyNotice: 'Already exists in target bookmark folder',
    enterMultiSelect: 'Multi-Select',
    exitMultiSelect: 'Single',
    selectAllShort: 'All',
    clearSelectShort: 'Clear',
    selectedSummary: (count) => `${count} selected`,
    freezeSelectedBtn: (count) => (count > 0 ? `Freeze (${count})` : 'Freeze'),
    wakeSelectedBtn: (count) => (count > 0 ? `Wake (${count})` : 'Wake'),
    selectTabAria: 'Select tab',
  },
};

const TabFavicon: React.FC<{ title: string; url: string; favIconUrl?: string }> = ({
  title,
  url,
  favIconUrl,
}) => {
  const safeSrc = useMemo(() => sanitizeTabFaviconUrl(favIconUrl) ?? '', [favIconUrl]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-5 w-5 shrink-0 rounded border object-cover"
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(url);
  const palette = getDeterministicBrandColor(host || title);
  const initial = formatVendorInitial(title || host);

  return (
    <span
      className="h-5 w-5 inline-flex shrink-0 items-center justify-center rounded border text-[10px] font-bold select-none"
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

function getProtectionBadgeClass(reason: TabProtectionReason): string {
  switch (reason) {
    case 'active':
      return 'laly-badge laly-badge-accent';
    case 'pinned':
    case 'audible':
    case 'locked':
      return 'laly-badge laly-badge-warn';
    case 'whitelist':
      return 'laly-badge laly-badge-purple';
    case 'system':
      return 'laly-badge laly-badge-muted';
    default:
      return 'laly-badge laly-badge-muted';
  }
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
  const copy = COPY[lang];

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

  const [prefs, setPrefs] = useState<TabFreezerPrefs>(
    () => initialPrefs ?? DEFAULT_TAB_FREEZER_PREFS
  );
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
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(() => new Set());
  const [draggedTab, setDraggedTab] = useState<TabFreezerTabItem | null>(null);
  const [dropZoneTarget, setDropZoneTarget] = useState<number | 'ungrouped' | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<{ title: string; url: string } | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [whitelistInput, setWhitelistInput] = useState('');
  const [whitelistError, setWhitelistError] = useState<string | null>(null);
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
    const unsub = subscribeBrowserToolsPermissionChanges(() => {
      void refreshPermissions();
    });
    return () => {
      unsub();
    };
  }, [refreshPermissions]);

  const formatActionError = useCallback(
    (err: unknown): string => {
      if (err instanceof Error && err.message.trim()) {
        return err.message;
      }
      return copy.actionErrorFallback;
    },
    [copy.actionErrorFallback]
  );

  const showActionNotice = useCallback((message: string) => {
    setActionNotice(message);
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      if (mountedRef.current) {
        setActionNotice(null);
      }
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
      if (mountedRef.current && seq === refreshSeqRef.current) {
        setInitialLoaded(true);
      }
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
        if (initialSnapshot === undefined && initialPrefs === undefined) {
          setInitialLoaded(false);
        }
      }
      return;
    }

    void refreshData();

    const scheduleRefresh = () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshData();
      }, 80);
    };

    const unsubEvents = subscribeTabFreezerEvents(scheduleRefresh, scheduleRefresh);
    const clockId = setInterval(() => {
      setNow(Date.now());
    }, 30_000);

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
      setPermState((prev) => ({
        ...prev,
        checked: true,
        error: copy.permUnavailable,
      }));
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

  const handleFreezeAll = async () => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const result = await freezeAllInactiveTabs(snapshot.tabs, prefs);
      await refreshData();
      if (mountedRef.current) {
        showActionNotice(copy.freezeDoneNotice(result.succeeded, result.skipped));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleWakeAll = async () => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const result = await wakeAllFrozenTabs(snapshot.tabs);
      await refreshData();
      if (mountedRef.current) {
        showActionNotice(copy.wakeDoneNotice(result.succeeded));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleToggleSingleFreeze = async (tab: TabFreezerTabItem) => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      if (tab.discarded) {
        await wakeTab(tab.id);
      } else if (tab.canFreeze) {
        await freezeTab(tab.id);
      }
      await refreshData();
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleActivateTab = async (tab: TabFreezerTabItem) => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      await activateTab(tab.id, tab.windowId);
      await refreshData();
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleFreezeGroup = async (group: TabGroupInfo) => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const result = await freezeGroupTabs(snapshot.tabs, group.id, prefs);
      await refreshData();
      if (mountedRef.current) {
        showActionNotice(copy.freezeDoneNotice(result.succeeded, result.skipped));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleToggleGroupCollapse = (groupId: number) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleTabDragStart = (e: React.DragEvent<HTMLElement>, tab: TabFreezerTabItem) => {
    setDraggedTab(tab);
    setDropZoneTarget(null);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(tab.id));
    } catch {
      // Ignore synthetic DragEvent without writable dataTransfer
    }
  };

  const handleTabDragEnd = () => {
    setDraggedTab(null);
    setDropZoneTarget(null);
  };

  const resolveDraggedTab = (e: React.DragEvent<HTMLElement>): TabFreezerTabItem | null => {
    if (draggedTab) return draggedTab;
    try {
      const rawId = Number(e.dataTransfer?.getData('text/plain'));
      if (Number.isInteger(rawId) && rawId > 0) {
        return snapshot.tabs.find((t) => t.id === rawId) ?? null;
      }
    } catch {
      // Ignore unavailable dataTransfer
    }
    return null;
  };

  const handleGroupDrop = async (e: React.DragEvent<HTMLElement>, group: TabGroupInfo) => {
    e.preventDefault();
    const tab = resolveDraggedTab(e);
    setDraggedTab(null);
    setDropZoneTarget(null);
    if (!tab || tab.groupId === group.id || busyRef.current || !permState.granted) return;

    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const ok = await moveTabToGroup(tab.id, group.id, group.windowId, tab.windowId);
      await refreshData();
      if (mountedRef.current && ok) {
        showActionNotice(copy.movedToGroupNotice(group.title || copy.untitledGroup));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleUngroupDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const tab = resolveDraggedTab(e);
    setDraggedTab(null);
    setDropZoneTarget(null);
    if (!tab || tab.groupId < 0 || busyRef.current || !permState.granted) return;

    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const ok = await ungroupTab(tab.id);
      await refreshData();
      if (mountedRef.current && ok) {
        showActionNotice(copy.ungroupedNotice);
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleToggleLock = async (tabId: number) => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const nextPrefs = await toggleTabLock(prefs, tabId);
      if (!mountedRef.current) return;
      setPrefs(nextPrefs);
      const nextSnapshot = await queryFreezerSnapshot(nextPrefs, undefined, scope);
      if (!mountedRef.current) return;
      setSnapshot(nextSnapshot);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleAutoFreezeChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (busyRef.current || !permState.granted) return;
    const parsed = Number(e.target.value) as AutoFreezeMinutes;
    if (!AUTO_FREEZE_MINUTES_OPTIONS.includes(parsed)) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const nextPrefs = await updateAutoFreezeMinutes(prefs, parsed);
      if (!mountedRef.current) return;
      setPrefs(nextPrefs);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleAddWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const res = await addWhitelistDomain(prefs, whitelistInput);
      if (!mountedRef.current) return;
      if (!res.ok) {
        setWhitelistError(
          res.error === 'empty' ? copy.whitelistEmptyError : copy.whitelistInvalidError
        );
        return;
      }
      setWhitelistInput('');
      setWhitelistError(null);
      setPrefs(res.prefs);
      const nextSnapshot = await queryFreezerSnapshot(res.prefs, undefined, scope);
      if (!mountedRef.current) return;
      setSnapshot(nextSnapshot);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleWhitelistCurrent = async () => {
    if (busyRef.current || !permState.granted || !snapshot.activeTabHostname) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const res = await whitelistActiveTabDomain(prefs, snapshot.activeTabHostname);
      if (!mountedRef.current) return;
      if (!res.ok) {
        setWhitelistError(
          res.error === 'empty' ? copy.whitelistEmptyError : copy.whitelistInvalidError
        );
        return;
      }
      setWhitelistError(null);
      setPrefs(res.prefs);
      const nextSnapshot = await queryFreezerSnapshot(res.prefs, undefined, scope);
      if (!mountedRef.current) return;
      setSnapshot(nextSnapshot);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleRemoveWhitelist = async (domain: string) => {
    if (busyRef.current || !permState.granted) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const nextPrefs = await removeWhitelistDomain(prefs, domain);
      if (!mountedRef.current) return;
      setPrefs(nextPrefs);
      const nextSnapshot = await queryFreezerSnapshot(nextPrefs, undefined, scope);
      if (!mountedRef.current) return;
      setSnapshot(nextSnapshot);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  useEffect(() => {
    const validSet = new Set(
      snapshot.tabs.filter((t) => t.canFreeze || t.discarded).map((t) => t.id)
    );
    setSelectedTabIds((prev) => {
      const next = prev.filter((id) => validSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [snapshot.tabs]);

  const selectableTabs = useMemo(
    () => snapshot.tabs.filter((t) => t.canFreeze || t.discarded),
    [snapshot.tabs]
  );

  const selectedTabSet = useMemo(() => new Set(selectedTabIds), [selectedTabIds]);

  const selectedCounts = useMemo(() => {
    let freezable = 0;
    let frozen = 0;
    for (const tab of snapshot.tabs) {
      if (!selectedTabSet.has(tab.id)) continue;
      if (tab.discarded) frozen += 1;
      else if (tab.canFreeze) freezable += 1;
    }
    return { freezable, frozen };
  }, [snapshot.tabs, selectedTabSet]);

  const allSelectableSelected =
    selectableTabs.length > 0 && selectableTabs.every((t) => selectedTabSet.has(t.id));

  const handleToggleMultiSelectMode = () => {
    setMultiSelectMode((prev) => {
      if (prev) {
        setSelectedTabIds([]);
      }
      return !prev;
    });
  };

  const handleToggleTabSelect = (tabId: number) => {
    setSelectedTabIds((prev) =>
      prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
    );
  };

  const handleToggleSelectAllTabs = () => {
    if (allSelectableSelected) {
      setSelectedTabIds([]);
      return;
    }
    setSelectedTabIds(selectableTabs.map((t) => t.id));
  };

  const handleFreezeSelected = async () => {
    if (busyRef.current || !permState.granted || selectedCounts.freezable === 0) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const result = await freezeSelectedTabs(snapshot.tabs, selectedTabIds, prefs);
      setSelectedTabIds([]);
      await refreshData();
      if (mountedRef.current) {
        showActionNotice(copy.freezeDoneNotice(result.succeeded, result.skipped));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleWakeSelected = async () => {
    if (busyRef.current || !permState.granted || selectedCounts.frozen === 0) return;
    busyRef.current = true;
    refreshSeqRef.current += 1;
    setBusy(true);
    setActionError(null);
    try {
      const result = await wakeSelectedTabs(snapshot.tabs, selectedTabIds);
      setSelectedTabIds([]);
      await refreshData();
      if (mountedRef.current) {
        showActionNotice(copy.wakeDoneNotice(result.succeeded));
      }
    } catch (err) {
      if (mountedRef.current) {
        setActionError(formatActionError(err));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const currentTabWhitelisted = useMemo(() => {
    if (!snapshot.activeTabHostname) return false;
    return prefs.domainWhitelist.some(
      (d) =>
        snapshot.activeTabHostname === d ||
        snapshot.activeTabHostname.endsWith(`.${d}`)
    );
  }, [snapshot.activeTabHostname, prefs.domainWhitelist]);

  const ungroupedTabs = useMemo(
    () => snapshot.tabs.filter((t) => t.groupId < 0),
    [snapshot.tabs]
  );

  const tabsByGroupId = useMemo(() => {
    const map = new Map<number, TabFreezerTabItem[]>();
    for (const tab of snapshot.tabs) {
      if (tab.groupId >= 0) {
        const list = map.get(tab.groupId);
        if (list) list.push(tab);
        else map.set(tab.groupId, [tab]);
      }
    }
    return map;
  }, [snapshot.tabs]);

  const bookmarkTargetAlreadyInLaly = useMemo(() => {
    if (!bookmarkTarget?.url || !favoritedUrlSet) return false;
    const key = normalizeUrlForBookmarkMatch(bookmarkTarget.url);
    return Boolean(key && favoritedUrlSet.has(key));
  }, [bookmarkTarget, favoritedUrlSet]);

  const renderTabRow = (tab: TabFreezerTabItem) => {
    const badgeClass = tab.discarded
      ? 'laly-badge laly-badge-blue'
      : tab.protectionReason
        ? getProtectionBadgeClass(tab.protectionReason)
        : 'laly-badge laly-badge-muted';
    const badgeText = tab.discarded
      ? copy.statusFrozen
      : tab.protectionReason
        ? copy.protectionLabels[tab.protectionReason]
        : copy.statusFreezable;
    const canBookmarkTab = Boolean(tab.url && !isRestrictedTabUrl(tab.url));
    const isDragging = draggedTab?.id === tab.id;
    const isSelectable = tab.canFreeze || tab.discarded;
    const isSelected = selectedTabSet.has(tab.id);

    return (
      <div
        key={tab.id}
        data-testid={`freezer-tab-item-${tab.id}`}
        draggable={snapshot.groups.length > 0}
        data-draggable={snapshot.groups.length > 0 ? 'true' : 'false'}
        onDragStart={(e) => handleTabDragStart(e, tab)}
        onDragEnd={handleTabDragEnd}
        className={`group flex items-center gap-1.5 rounded-lg border px-2 py-2 min-w-0 transition-colors hover:border-[var(--accent)] ${
          isDragging ? 'opacity-50' : ''
        }`}
        style={{
          background: multiSelectMode && isSelected ? 'var(--soft)' : 'var(--paper)',
          borderColor: tab.active ? 'var(--accent)' : 'var(--line)',
          opacity: isDragging ? 0.5 : tab.discarded ? 0.86 : 1,
        }}
      >
        {multiSelectMode && (
          <input
            type="checkbox"
            data-testid={`freezer-tab-checkbox-${tab.id}`}
            checked={isSelected}
            disabled={busy || !isSelectable}
            aria-label={`${copy.selectTabAria}: ${tab.title}`}
            onChange={() => handleToggleTabSelect(tab.id)}
            className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40] disabled:opacity-35 disabled:cursor-not-allowed"
          />
        )}

        {snapshot.groups.length > 0 && (
          <span
            className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-40 group-hover:opacity-80 cursor-grab"
            title={copy.dragTabTitle}
            aria-hidden="true"
          >
            <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
          </span>
        )}

        <button
          type="button"
          data-testid={`freezer-tab-activate-${tab.id}`}
          disabled={busy}
          onClick={() => {
            if (multiSelectMode) {
              if (isSelectable) handleToggleTabSelect(tab.id);
              return;
            }
            void handleActivateTab(tab);
          }}
          title={copy.activateTabTitle}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed"
        >
          <TabFavicon title={tab.title} url={tab.url} favIconUrl={tab.favIconUrl} />

          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="truncate text-[12px] font-medium leading-tight hover:underline">
              {tab.title}
            </p>
            <div
              className="flex flex-wrap items-center gap-1.5 text-[10px] min-w-0"
              style={{ color: 'var(--muted)' }}
            >
              {tab.hostname && <span className="max-w-[130px] truncate">{tab.hostname}</span>}
              <span className="tabular-nums">
                {formatIdleDuration(tab.lastActiveAt, now, lang)}
              </span>
              <span className={badgeClass}>{badgeText}</span>
            </div>
          </div>
        </button>

        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canBookmarkTab && (
            <button
              type="button"
              data-testid={`freezer-tab-bookmark-${tab.id}`}
              disabled={busy}
              onClick={() => setBookmarkTarget({ title: tab.title, url: tab.url })}
              title={copy.bookmarkBtnTitle}
              aria-label={copy.bookmarkBtnTitle}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--muted)',
              }}
            >
              <Bookmark className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            data-testid={`freezer-tab-lock-${tab.id}`}
            disabled={busy}
            onClick={() => handleToggleLock(tab.id)}
            title={tab.locked ? copy.unlockTitle : copy.lockTitle}
            aria-label={tab.locked ? copy.unlockTitle : copy.lockTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
            style={{
              background: tab.locked ? 'var(--warn-bg)' : 'var(--bg)',
              borderColor: 'var(--line)',
              color: tab.locked ? 'var(--warn-fg)' : 'var(--muted)',
            }}
          >
            {tab.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
          </button>

          <button
            type="button"
            data-testid={
              tab.discarded ? `freezer-tab-wake-${tab.id}` : `freezer-tab-freeze-${tab.id}`
            }
            disabled={busy || (!tab.discarded && !tab.canFreeze)}
            onClick={() => handleToggleSingleFreeze(tab)}
            className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              background: tab.discarded ? 'var(--blue-bg)' : 'var(--bg)',
              borderColor: 'var(--line)',
              color: tab.discarded ? 'var(--blue-fg)' : 'var(--ink)',
            }}
          >
            {tab.discarded ? (
              <>
                <Sun className="h-3 w-3 shrink-0" />
                <span>{copy.wakeBtn}</span>
              </>
            ) : (
              <>
                <Snowflake className="h-3 w-3 shrink-0" />
                <span>{copy.freezeBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="tab-freezer-view"
      className="flex flex-col h-full min-h-0 overflow-hidden"
    >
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
          {/* Summary & native freeze controls */}
          <div
            className="shrink-0 border-b px-3 py-2 space-y-2"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="laly-badge laly-badge-muted tabular-nums">
                {copy.totalLabel(snapshot.summary.total)}
              </span>
              <span className="laly-badge laly-badge-accent tabular-nums">
                {copy.activeLabel(snapshot.summary.active)}
              </span>
              <span className="laly-badge laly-badge-blue tabular-nums">
                <Snowflake className="h-2.5 w-2.5" />
                {copy.frozenLabel(snapshot.summary.frozen)}
              </span>
              <span className="laly-badge laly-badge-warn tabular-nums">
                <Shield className="h-2.5 w-2.5" />
                {copy.protectedLabel(snapshot.summary.protectedCount)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="freezer-freeze-all-btn"
                disabled={busy || snapshot.summary.freezable === 0}
                onClick={handleFreezeAll}
                className="inline-flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                <Snowflake className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {snapshot.summary.freezable > 0
                    ? copy.freezeAllCountBtn(snapshot.summary.freezable)
                    : copy.freezeAllBtn}
                </span>
              </button>

              <button
                type="button"
                data-testid="freezer-wake-all-btn"
                disabled={busy || snapshot.summary.frozen === 0}
                onClick={handleWakeAll}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <Sun className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.wakeAllBtn}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="freezer-scope-current"
                  disabled={busy}
                  onClick={() => setScope('current')}
                  className={`laly-chip ${scope === 'current' ? 'active' : ''}`}
                >
                  {copy.scopeCurrent}
                </button>
                <button
                  type="button"
                  data-testid="freezer-scope-all"
                  disabled={busy}
                  onClick={() => setScope('all')}
                  className={`laly-chip ${scope === 'all' ? 'active' : ''}`}
                >
                  {copy.scopeAll}
                </button>
              </div>

              <button
                type="button"
                data-testid="freezer-multiselect-toggle"
                aria-pressed={multiSelectMode}
                disabled={busy}
                onClick={handleToggleMultiSelectMode}
                className={`laly-chip shrink-0 ${multiSelectMode ? 'active' : ''}`}
              >
                <span>{multiSelectMode ? copy.exitMultiSelect : copy.enterMultiSelect}</span>
              </button>
            </div>

            {multiSelectMode && (
              <div
                data-testid="freezer-selection-bar"
                className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[11px]"
                style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
                    {copy.selectedSummary(selectedTabIds.length)}
                  </span>
                  <button
                    type="button"
                    data-testid="freezer-select-all-btn"
                    disabled={busy || selectableTabs.length === 0}
                    onClick={handleToggleSelectAllTabs}
                    className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{
                      background: 'var(--paper)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    {allSelectableSelected ? copy.clearSelectShort : copy.selectAllShort}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="freezer-freeze-selected-btn"
                    disabled={busy || selectedCounts.freezable === 0}
                    onClick={() => void handleFreezeSelected()}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
                    style={
                      selectedCounts.freezable > 0
                        ? { background: '#285a40', color: '#fffefa' }
                        : {
                            background: 'var(--paper)',
                            color: 'var(--muted)',
                            border: '1px solid var(--line)',
                          }
                    }
                  >
                    <Snowflake className="h-3 w-3 shrink-0" />
                    <span>{copy.freezeSelectedBtn(selectedCounts.freezable)}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="freezer-wake-selected-btn"
                    disabled={busy || selectedCounts.frozen === 0}
                    onClick={() => void handleWakeSelected()}
                    className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{
                      background: 'var(--paper)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    <Sun className="h-3 w-3 shrink-0" />
                    <span>{copy.wakeSelectedBtn(selectedCounts.frozen)}</span>
                  </button>
                </div>
              </div>
            )}

            {actionNotice && (
              <div
                data-testid="freezer-action-notice"
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
              >
                <span className="min-w-0 flex-1 truncate">{actionNotice}</span>
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
                  aria-label="Close"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 min-w-0">
              <label
                htmlFor="freezer-auto-select-el"
                className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium"
                style={{ color: 'var(--muted)' }}
              >
                <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="truncate">{copy.autoFreezeLabel}</span>
              </label>

              <select
                id="freezer-auto-select-el"
                data-testid="freezer-auto-select"
                value={String(prefs.autoFreezeMinutes)}
                disabled={busy}
                onChange={handleAutoFreezeChange}
                className="h-7 shrink-0 rounded-md border px-2 text-[11.5px] outline-none cursor-pointer"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {AUTO_FREEZE_MINUTES_OPTIONS.map((minutes) => (
                  <option key={minutes} value={String(minutes)}>
                    {copy.autoOptions[minutes]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Domain whitelist manager */}
          <div
            className="shrink-0 border-b px-3 py-2 space-y-1.5"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-semibold">
                <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="truncate">{copy.whitelistTitle}</span>
                {prefs.domainWhitelist.length > 0 && (
                  <span className="tabular-nums text-[10.5px]" style={{ color: 'var(--muted)' }}>
                    ({prefs.domainWhitelist.length})
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="freezer-whitelist-current-btn"
                disabled={busy || !snapshot.activeTabHostname || currentTabWhitelisted}
                onClick={handleWhitelistCurrent}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
                title={snapshot.activeTabHostname || undefined}
              >
                <Shield className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>
                  {currentTabWhitelisted ? copy.whitelistCurrentDone : copy.whitelistCurrentBtn}
                </span>
              </button>
            </div>

            <form onSubmit={handleAddWhitelist} className="flex items-center gap-1.5 min-w-0">
              <input
                type="text"
                data-testid="freezer-whitelist-input"
                value={whitelistInput}
                onChange={(e) => {
                  setWhitelistInput(e.target.value);
                  if (whitelistError) setWhitelistError(null);
                }}
                placeholder={copy.whitelistInputPlaceholder}
                className="h-7 min-w-0 flex-1 rounded-md border px-2 text-[11.5px] outline-none"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
              <button
                type="submit"
                data-testid="freezer-whitelist-add-btn"
                disabled={busy}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <Plus className="h-3 w-3" />
                <span>{copy.whitelistAddBtn}</span>
              </button>
            </form>

            {whitelistError && (
              <div
                data-testid="freezer-whitelist-error"
                className="rounded-md px-2 py-1 text-[10.5px] font-medium"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                {whitelistError}
              </div>
            )}

            {prefs.domainWhitelist.length === 0 ? (
              <p className="text-[10.5px] leading-snug" style={{ color: 'var(--muted)' }}>
                {copy.whitelistEmptyHint}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {prefs.domainWhitelist.map((domain) => (
                  <span
                    key={domain}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium max-w-full"
                    style={{
                      background: 'var(--paper)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    <span className="max-w-[200px] truncate">{domain}</span>
                    <button
                      type="button"
                      data-testid={`freezer-whitelist-remove-${domain}`}
                      disabled={busy}
                      onClick={() => handleRemoveWhitelist(domain)}
                      title={copy.removeWhitelistTitle(domain)}
                      aria-label={copy.removeWhitelistTitle(domain)}
                      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full cursor-pointer hover:bg-[var(--soft)]"
                      style={{ color: 'var(--muted)' }}
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable tab list with pb-14 bottom clearance for PetMoverOverlay */}
          <div className="flex-1 min-h-0 overflow-y-auto radar-scroll p-2.5 pb-14 space-y-1.5">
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
                  style={{
                    background: 'var(--paper)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                >
                  {copy.retryBtn}
                </button>
              </div>
            )}
            {snapshot.tabs.length === 0 ? (
              <div
                className="rounded-xl border p-4 text-center space-y-1"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                <p className="text-[12px] font-semibold">{copy.emptyTabsTitle}</p>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {copy.emptyTabsHint}
                </p>
              </div>
            ) : snapshot.groups.length === 0 ? (
              snapshot.tabs.map((tab) => renderTabRow(tab))
            ) : (
              <div className="space-y-2">
                {snapshot.groups.map((group) => {
                  const groupTabs = tabsByGroupId.get(group.id) ?? [];
                  const isCollapsed = collapsedGroupIds.has(group.id);
                  const isDropActive = dropZoneTarget === group.id;
                  const groupColorHex = TAB_GROUP_COLOR_HEX[group.color] ?? TAB_GROUP_COLOR_HEX.grey;
                  const freezableInGroup = groupTabs.filter((t) => t.canFreeze).length;

                  return (
                    <section
                      key={group.id}
                      data-testid={`freezer-group-${group.id}`}
                      onDragOver={(e) => {
                        const tab = resolveDraggedTab(e);
                        if (tab && tab.groupId !== group.id) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dropZoneTarget !== group.id) setDropZoneTarget(group.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        const related = e.relatedTarget as Node | null;
                        if (related && e.currentTarget.contains(related)) return;
                        if (dropZoneTarget === group.id) setDropZoneTarget(null);
                      }}
                      onDrop={(e) => void handleGroupDrop(e, group)}
                      className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                        isDropActive ? 'ring-2 ring-[var(--accent)] bg-[var(--soft)]' : ''
                      }`}
                      style={{
                        background: isDropActive ? 'var(--soft)' : 'var(--bg)',
                        borderColor: isDropActive ? 'var(--accent)' : 'var(--line)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleGroupCollapse(group.id)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                          aria-expanded={!isCollapsed}
                        >
                          {isCollapsed ? (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
                          )}
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: groupColorHex }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-[11.5px] font-bold">
                            {group.title || copy.untitledGroup}
                          </span>
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                            style={{ background: 'var(--paper)', color: 'var(--muted)' }}
                          >
                            {groupTabs.length}
                          </span>
                        </button>

                        {freezableInGroup > 0 && (
                          <button
                            type="button"
                            data-testid={`freezer-group-freeze-${group.id}`}
                            disabled={busy}
                            onClick={() => void handleFreezeGroup(group)}
                            className="inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
                            style={{
                              background: 'var(--paper)',
                              borderColor: 'var(--line)',
                              color: 'var(--accent)',
                            }}
                          >
                            <Snowflake className="h-2.5 w-2.5" />
                            <span>{copy.freezeGroupBtn}</span>
                          </button>
                        )}
                      </div>

                      {!isCollapsed && groupTabs.length > 0 && (
                        <div className="space-y-1 pl-1">
                          {groupTabs.map((tab) => renderTabRow(tab))}
                        </div>
                      )}
                    </section>
                  );
                })}

                <section
                  data-testid="freezer-ungrouped-zone"
                  onDragOver={(e) => {
                    const tab = resolveDraggedTab(e);
                    if (tab && tab.groupId >= 0) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dropZoneTarget !== 'ungrouped') setDropZoneTarget('ungrouped');
                    }
                  }}
                  onDragLeave={(e) => {
                    const related = e.relatedTarget as Node | null;
                    if (related && e.currentTarget.contains(related)) return;
                    if (dropZoneTarget === 'ungrouped') setDropZoneTarget(null);
                  }}
                  onDrop={(e) => void handleUngroupDrop(e)}
                  className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                    dropZoneTarget === 'ungrouped'
                      ? 'ring-2 ring-[var(--accent)] bg-[var(--soft)]'
                      : ''
                  }`}
                  style={{
                    background: dropZoneTarget === 'ungrouped' ? 'var(--soft)' : 'var(--bg)',
                    borderColor:
                      dropZoneTarget === 'ungrouped' ? 'var(--accent)' : 'var(--line)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: 'var(--muted)' }}
                    >
                      {copy.ungroupedTitle} ({ungroupedTabs.length})
                    </span>
                  </div>
                  {ungroupedTabs.length > 0 && (
                    <div className="space-y-1">
                      {ungroupedTabs.map((tab) => renderTabRow(tab))}
                    </div>
                  )}
                </section>
              </div>
            )}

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
        onSaved={(summary) => {
          showActionNotice(
            summary.bookmarkCreated
              ? copy.bookmarkSavedNotice
              : copy.bookmarkAlreadyNotice
          );
        }}
      />
    </div>
  );
};
