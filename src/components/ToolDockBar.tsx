import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bookmark,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Globe,
  KeyRound,
  LayoutGrid,
  Pin,
  QrCode,
  Snowflake,
  Star,
  StickyNote,
} from 'lucide-react';
import { hasTabOrUrlDragTypes } from '../features/browser-tools/tabDropProtocol';
import { isToolTab } from '../lib/domainNavigation';
import { MAIN_TAB_LABELS, t } from '../lib/i18n';
import { isLeavingDragTarget, readNavTabDrag, writeNavTabDrag } from '../lib/tabDragUtils';
import { TAB_REGISTRY_MAP } from '../lib/tabRegistry';
import { useHorizontalWheel } from '../lib/useHorizontalWheel';
import type { Lang, MainTabId } from '../types/radar';
import { ToolDockLauncher } from './ToolDockLauncher';

const DROP_HOVER_SWITCH_TABS = new Set<MainTabId>(['tab-stash', 'tab-freezer', 'bookmarks']);

function renderToolIcon(id: MainTabId): React.ReactNode {
  switch (id) {
    case 'bookmarks':
      return <Bookmark className="h-3 w-3 shrink-0" />;
    case 'tab-stash':
      return <Archive className="h-3 w-3 shrink-0" />;
    case 'tab-freezer':
      return <Snowflake className="h-3 w-3 shrink-0" />;
    case 'ip-check':
      return <Globe className="h-3 w-3 shrink-0" />;
    case 'qr-shortlink':
      return <QrCode className="h-3 w-3 shrink-0" />;
    case 'totp-calc':
      return <KeyRound className="h-3 w-3 shrink-0" />;
    case 'notes':
      return <StickyNote className="h-3 w-3 shrink-0" />;
    case 'saved':
      return <Star className="h-3 w-3 shrink-0" />;
    case 'subscriptions':
      return <CreditCard className="h-3 w-3 shrink-0" />;
    default:
      return <LayoutGrid className="h-3 w-3 shrink-0" />;
  }
}

export interface ToolDockBarProps {
  lang: Lang;
  activeTab: MainTabId;
  pinnedToolIds: MainTabId[];
  onSelectTool: (tab: MainTabId) => void;
  onTogglePinTool: (tab: MainTabId) => { limitReached: boolean };
  onReorderPinnedTool: (fromId: MainTabId, toId: MainTabId) => void;
  onResetPinnedTools: () => void;
  onOpenQuickTranslate?: () => void;
  defaultLauncherOpen?: boolean;
  defaultSortMode?: boolean;
}

export const ToolDockBar: React.FC<ToolDockBarProps> = ({
  lang,
  activeTab,
  pinnedToolIds,
  onSelectTool,
  onTogglePinTool,
  onReorderPinnedTool,
  onResetPinnedTools,
  onOpenQuickTranslate,
  defaultLauncherOpen = false,
  defaultSortMode = false,
}) => {
  const labels = MAIN_TAB_LABELS[lang];
  const getToolLabel = (id: MainTabId): string =>
    labels[id] || TAB_REGISTRY_MAP[id]?.labels[lang] || id;
  const navRef = useRef<HTMLElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [launcherOpen, setLauncherOpen] = useState(defaultLauncherOpen);
  const [searchQuery, setSearchQuery] = useState('');
  const [limitHint, setLimitHint] = useState(false);
  const [dragId, setDragId] = useState<MainTabId | null>(null);
  const dragIdRef = useRef<MainTabId | null>(null);
  const [dropTargetId, setDropTargetId] = useState<MainTabId | null>(null);
  const [hoverDropId, setHoverDropId] = useState<MainTabId | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useHorizontalWheel(stripRef, true);

  const clearHover = () => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverDropId(null);
  };

  useEffect(() => clearHover, []);

  useEffect(() => {
    if (!launcherOpen) {
      setLimitHint(false);
      setSearchQuery('');
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setLauncherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLauncherOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [launcherOpen]);

  const pinnedSet = new Set(pinnedToolIds);
  const transientActiveTool: MainTabId | null =
    isToolTab(activeTab) && !pinnedSet.has(activeTab) ? activeTab : null;

  const handlePinToggle = (id: MainTabId) => {
    const res = onTogglePinTool(id);
    if (res.limitReached) {
      setLimitHint(true);
      window.setTimeout(() => setLimitHint(false), 2600);
    } else {
      setLimitHint(false);
    }
  };

  const resetDragState = () => {
    dragIdRef.current = null;
    setDragId(null);
    setDropTargetId(null);
    clearHover();
  };

  return (
    <nav
      ref={navRef}
      aria-label={lang === 'zh' ? '工具固定应用栏' : 'Pinned Tool Dock'}
      data-testid="tool-dock-bar"
      className="relative z-30 shrink-0 flex h-[34px] items-stretch border-b"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        ref={stripRef}
        data-testid="tool-dock-strip"
        className="flex flex-1 min-w-0 items-stretch overflow-x-auto no-scrollbar"
      >
        {pinnedToolIds.map((tabId) => {
          const isActive = tabId === activeTab;
          const isDragging = dragId === tabId;
          const isHoverTarget = hoverDropId === tabId || (dropTargetId === tabId && dragId !== tabId);
          return (
            <button
              key={tabId}
              type="button"
              draggable
              data-testid={`main-tab-${tabId}`}
              onClick={() => {
                setLauncherOpen(false);
                onSelectTool(tabId);
              }}
              onDragStart={(e) => {
                dragIdRef.current = tabId;
                setDragId(tabId);
                setDropTargetId(null);
                writeNavTabDrag(e, tabId);
              }}
              onDragOver={(e) => {
                const activeDrag = dragIdRef.current ?? dragId;
                if (activeDrag && activeDrag !== tabId) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dropTargetId !== tabId) setDropTargetId(tabId);
                  return;
                }
                if (!activeDrag && DROP_HOVER_SWITCH_TABS.has(tabId) && hasTabOrUrlDragTypes(e)) {
                  e.preventDefault();
                  setHoverDropId(tabId);
                  if (hoverTimerRef.current === null && activeTab !== tabId) {
                    hoverTimerRef.current = setTimeout(() => {
                      hoverTimerRef.current = null;
                      onSelectTool(tabId);
                    }, 320);
                  }
                }
              }}
              onDragLeave={(e) => {
                if (!isLeavingDragTarget(e)) return;
                if (dropTargetId === tabId) setDropTargetId(null);
                if (hoverDropId === tabId) clearHover();
              }}
              onDrop={(e) => {
                clearHover();
                const sourceId = readNavTabDrag(e, dragIdRef.current ?? dragId, isToolTab);
                if (sourceId && sourceId !== tabId) {
                  e.preventDefault();
                  e.stopPropagation();
                  onReorderPinnedTool(sourceId, tabId);
                }
                resetDragState();
              }}
              onDragEnd={resetDragState}
              title={`${TAB_REGISTRY_MAP[tabId]?.descriptions[lang] || getToolLabel(tabId)} · ${t(lang, 'tabDrawerDragHint')}`}
              className={`relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-center text-[11.5px] transition-colors cursor-pointer select-none ${
                isHoverTarget ? 'ring-1 ring-inset ring-[var(--accent)]' : ''
              } ${isDragging ? 'opacity-45' : ''}`}
              style={{
                color: isActive || isHoverTarget ? 'var(--accent)' : 'var(--muted)',
                fontWeight: isActive || isHoverTarget ? 700 : 500,
                background: isActive || isHoverTarget ? 'var(--soft)' : 'transparent',
              }}
            >
              {renderToolIcon(tabId)}
              <span>{getToolLabel(tabId)}</span>
              {isActive && (
                <span
                  className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full"
                  style={{ background: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}

        {transientActiveTool && (
          <div
            data-testid="tool-dock-transient"
            className="relative inline-flex shrink-0 items-center gap-1 px-2 text-[11.5px]"
            style={{
              background: 'var(--soft)',
              color: 'var(--accent)',
              fontWeight: 700,
            }}
          >
            {renderToolIcon(transientActiveTool)}
            <span className="whitespace-nowrap">{getToolLabel(transientActiveTool)}</span>
            <button
              type="button"
              data-testid="tool-dock-pin-transient"
              onClick={() => handlePinToggle(transientActiveTool)}
              title={lang === 'zh' ? '固定到应用栏' : 'Pin to dock'}
              aria-label={lang === 'zh' ? '固定到应用栏' : 'Pin to dock'}
              className="inline-flex h-4 w-4 items-center justify-center rounded cursor-pointer hover:bg-[var(--paper)]"
            >
              <Pin className="h-2.5 w-2.5" />
            </button>
            <span
              className="absolute inset-x-1.5 bottom-0 border-b-2 border-dashed"
              style={{ borderColor: 'var(--accent)' }}
            />
          </div>
        )}
      </div>

      <div className="shrink-0 flex items-stretch border-l" style={{ borderColor: 'var(--line)' }}>
        <button
          type="button"
          data-testid="tool-dock-launcher-btn"
          aria-expanded={launcherOpen}
          onClick={() => setLauncherOpen((v) => !v)}
          title={lang === 'zh' ? '全部工具与排序管理' : 'All tools & reorder'}
          className="relative inline-flex items-center gap-0.5 px-2 text-[11px] font-semibold transition-colors cursor-pointer hover:bg-[var(--soft)] whitespace-nowrap"
          style={{
            background: launcherOpen ? 'var(--soft)' : 'transparent',
            color: launcherOpen ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          <span>{launcherOpen ? t(lang, 'moreTabsCollapse') : t(lang, 'moreTabsLabel')}</span>
          {launcherOpen ? (
            <ChevronUp className="h-3 w-3 shrink-0" />
          ) : (
            <ChevronDown className="h-3 w-3 shrink-0" />
          )}
        </button>
      </div>

      {launcherOpen && (
        <ToolDockLauncher
          lang={lang}
          activeTab={activeTab}
          pinnedToolIds={pinnedToolIds}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          limitHint={limitHint}
          onSelectTool={onSelectTool}
          onTogglePinTool={handlePinToggle}
          onReorderPinnedTool={onReorderPinnedTool}
          onResetPinnedTools={() => {
            onResetPinnedTools();
            setLimitHint(false);
          }}
          onOpenQuickTranslate={onOpenQuickTranslate}
          onClose={() => setLauncherOpen(false)}
          renderToolIcon={renderToolIcon}
          getToolLabel={getToolLabel}
          defaultSortMode={defaultSortMode}
        />
      )}
    </nav>
  );
};
