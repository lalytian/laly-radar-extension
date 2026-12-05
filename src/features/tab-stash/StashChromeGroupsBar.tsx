import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ChevronDown, ChevronRight, Folder, FolderOpen, Layers } from 'lucide-react';
import type { Lang } from '../../types/radar';
import {
  consolidateChromeHibernateGroups,
  listCurrentWindowChromeGroups,
  stashWholeChromeGroup,
  toggleChromeTabGroupCollapsed,
  type WindowChromeTabGroup,
} from './stashChromeGroups';
import type { StashActionMode, StashGroup } from './types';

const CHROME_GROUP_HEX: Record<string, string> = {
  grey: '#6b7280',
  blue: '#2563eb',
  red: '#dc2626',
  yellow: '#d97706',
  green: '#16a34a',
  pink: '#db2777',
  purple: '#9333ea',
  cyan: '#0891b2',
  orange: '#ea580c',
};

export interface StashChromeGroupsBarProps {
  lang: Lang;
  isActive: boolean;
  stashMode: StashActionMode;
  stashBusy: boolean;
  initialChromeGroups?: WindowChromeTabGroup[];
  onGroupsMutated: (nextGroups: StashGroup[], notice: string) => void;
  onError: (msg: string) => void;
}

export const StashChromeGroupsBar: React.FC<StashChromeGroupsBarProps> = ({
  lang,
  isActive,
  stashMode,
  stashBusy,
  initialChromeGroups,
  onGroupsMutated,
  onError,
}) => {
  const [chromeGroups, setChromeGroups] = useState<WindowChromeTabGroup[]>(
    () => initialChromeGroups ?? []
  );
  const [expanded, setExpanded] = useState(true);
  const [busy, setBusy] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshGroups = useCallback(async () => {
    if (initialChromeGroups !== undefined) return;
    const next = await listCurrentWindowChromeGroups();
    setChromeGroups(next);
  }, [initialChromeGroups]);

  useEffect(() => {
    if (!isActive || initialChromeGroups !== undefined) return;
    void refreshGroups();
    if (typeof chrome === 'undefined') return;
    const schedule = () => {
      if (refreshTimerRef.current !== null) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshGroups();
      }, 100);
    };
    const tg = chrome.tabGroups;
    const tabs = chrome.tabs;
    tg?.onCreated?.addListener?.(schedule);
    tg?.onUpdated?.addListener?.(schedule);
    tg?.onRemoved?.addListener?.(schedule);
    tabs?.onCreated?.addListener?.(schedule);
    tabs?.onRemoved?.addListener?.(schedule);
    tabs?.onUpdated?.addListener?.(schedule);
    return () => {
      if (refreshTimerRef.current !== null) clearTimeout(refreshTimerRef.current);
      tg?.onCreated?.removeListener?.(schedule);
      tg?.onUpdated?.removeListener?.(schedule);
      tg?.onRemoved?.removeListener?.(schedule);
      tabs?.onCreated?.removeListener?.(schedule);
      tabs?.onRemoved?.removeListener?.(schedule);
      tabs?.onUpdated?.removeListener?.(schedule);
    };
  }, [isActive, initialChromeGroups, refreshGroups]);

  const savedGroupHint =
    lang === 'zh'
      ? '提示：Chrome 书签栏里已关闭的「已保存分组」受浏览器限制无法直读；点击书签栏打开任一旧分组后，此处会自动识别并支持一键整组收纳。'
      : 'Tip: Closed Chrome Saved Tab Groups cannot be read directly by extensions; click any saved group on the bookmarks bar to open it for 1-click stashing.';

  if (chromeGroups.length === 0) {
    return (
      <p
        data-testid="stash-saved-groups-hint"
        className="px-1 text-[10px] leading-snug"
        style={{ color: 'var(--muted)' }}
      >
        {savedGroupHint}
      </p>
    );
  }

  const hibernateGroups = chromeGroups.filter((g) => g.isLalyHibernate);
  const userGroups = chromeGroups.filter((g) => !g.isLalyHibernate);
  const hibernateUntrackedTotal = hibernateGroups.reduce((acc, g) => acc + g.untrackedCount, 0);
  const showConsolidateBanner = hibernateGroups.length > 1 || hibernateUntrackedTotal > 0;
  const anyBusy = busy || stashBusy;

  const handleConsolidate = async () => {
    if (anyBusy) return;
    setBusy(true);
    try {
      const res = await consolidateChromeHibernateGroups();
      const notice =
        lang === 'zh'
          ? `已合并 ${res.mergedGroupCount} 个休眠组并纳管 ${res.adoptedTabCount} 个标签`
          : `Merged ${res.mergedGroupCount} group(s) & adopted ${res.adoptedTabCount} tab(s)`;
      onGroupsMutated(res.groups, notice);
      await refreshGroups();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Consolidate failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCollapse = async (g: WindowChromeTabGroup) => {
    if (anyBusy) return;
    setBusy(true);
    try {
      await toggleChromeTabGroupCollapsed(g.id, !g.collapsed);
      await refreshGroups();
    } finally {
      setBusy(false);
    }
  };

  const handleStashGroup = async (g: WindowChromeTabGroup) => {
    if (anyBusy) return;
    setBusy(true);
    try {
      const res = await stashWholeChromeGroup(g.id, g.title || 'Chrome Group', stashMode);
      const notice =
        lang === 'zh'
          ? `已整组收纳「${g.title || 'Chrome 分组'}」(${res.stashedCount} 项)`
          : `Stashed group "${g.title || 'Chrome Group'}" (${res.stashedCount})`;
      onGroupsMutated(res.groups, notice);
      await refreshGroups();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Stash group failed');
    } finally {
      setBusy(false);
    }
  };

  const displayGroups = showConsolidateBanner ? userGroups : [...userGroups, ...hibernateGroups];

  return (
    <section
      data-testid="stash-chrome-groups-bar"
      className="rounded-xl border overflow-hidden"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
          expanded ? 'border-b' : ''
        }`}
        style={{ borderColor: 'var(--line)' }}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer hover:opacity-80"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
          )}
          <Layers className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="truncate text-[11.5px] font-semibold">
            {lang === 'zh' ? '浏览器标签组管理' : 'Chrome Tab Groups'}
          </span>
          <span className="laly-badge laly-badge-muted tabular-nums shrink-0">
            {chromeGroups.length}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="p-2 space-y-1.5">
          {showConsolidateBanner && (
            <div
              data-testid="stash-consolidate-hibernate-banner"
              className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10.5px]"
              style={{
                background: 'var(--soft)',
                borderColor: 'rgba(59, 130, 246, 0.35)',
                color: 'var(--ink)',
              }}
            >
              <span className="min-w-0 leading-snug">
                {lang === 'zh'
                  ? `检测到 ${hibernateGroups.length} 个休眠组${
                      hibernateUntrackedTotal > 0 ? `（含 ${hibernateUntrackedTotal} 个未纳管标签）` : ''
                    }`
                  : `${hibernateGroups.length} hibernate group(s) detected${
                      hibernateUntrackedTotal > 0 ? ` (${hibernateUntrackedTotal} untracked)` : ''
                    }`}
              </span>
              <button
                type="button"
                data-testid="stash-consolidate-hibernate-btn"
                disabled={anyBusy}
                onClick={() => void handleConsolidate()}
                className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {lang === 'zh' ? '合并为 1 个并纳管' : 'Merge & Adopt'}
              </button>
            </div>
          )}

          {displayGroups.map((g) => (
            <div
              key={g.id}
              data-testid={`stash-chrome-group-${g.id}`}
              className="flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ background: CHROME_GROUP_HEX[g.color] ?? CHROME_GROUP_HEX.grey }}
                />
                {g.collapsed ? (
                  <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                )}
                <span className="truncate font-medium">
                  {g.title || (lang === 'zh' ? '未命名分组' : 'Untitled group')}
                </span>
                <span className="laly-badge laly-badge-muted tabular-nums shrink-0">
                  {g.tabCount}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid={`stash-chrome-group-toggle-${g.id}`}
                  disabled={anyBusy}
                  onClick={() => void handleToggleCollapse(g)}
                  className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
                  style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                >
                  <FolderOpen className="h-3 w-3 shrink-0" />
                  <span>{g.collapsed ? (lang === 'zh' ? '打开整组' : 'Open') : (lang === 'zh' ? '收起' : 'Collapse')}</span>
                </button>
                {!g.isLalyHibernate && (
                  <button
                    type="button"
                    data-testid={`stash-chrome-group-stash-${g.id}`}
                    disabled={anyBusy || g.eligibleTabIds.length === 0}
                    onClick={() => void handleStashGroup(g)}
                    className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45"
                    style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    <Archive className="h-3 w-3 shrink-0" />
                    <span>{lang === 'zh' ? '整组收纳' : 'Stash'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          <p
            data-testid="stash-saved-groups-hint"
            className="px-0.5 pt-0.5 text-[10px] leading-snug"
            style={{ color: 'var(--muted)' }}
          >
            {savedGroupHint}
          </p>
        </div>
      )}
    </section>
  );
};
