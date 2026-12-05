import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpToLine, Check, ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { MAIN_TAB_LABELS, t } from '../lib/i18n';
import type { DynamicChannelDef } from '../lib/channelMarket';
import { ALL_MAIN_TAB_IDS, DEFAULT_ENABLED_TABS } from '../lib/tabRegistry';
import { isLeavingDragTarget, readNavTabDrag, writeNavTabDrag } from '../lib/tabDragUtils';
import { useHorizontalWheel } from '../lib/useHorizontalWheel';
import { hasTabOrUrlDragTypes } from '../features/browser-tools/tabDropProtocol';
import type { Lang, MainTabId } from '../types/radar';

export const MAIN_TAB_IDS: MainTabId[] = [...ALL_MAIN_TAB_IDS];
const DROP_HOVER_SWITCH_TABS = new Set<MainTabId>(['tab-stash', 'tab-freezer', 'bookmarks']);

interface MainTabBarProps {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  dynamicTabs?: DynamicChannelDef[];
  activeDynamicTabId?: string | null;
  onSelectTab: (tab: MainTabId) => void;
  onSelectDynamicTab?: (tabId: string) => void;
  onMoveTab?: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onReorderTab?: (fromTabId: MainTabId, toTabId: MainTabId) => void;
  onPinTabTop?: (tabId: MainTabId) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  allowEmpty?: boolean;
}

export const MainTabBar: React.FC<MainTabBarProps> = ({
  lang,
  activeTab,
  enabledTabs,
  dynamicTabs = [],
  activeDynamicTabId = null,
  onSelectTab,
  onSelectDynamicTab,
  onMoveTab,
  onReorderTab,
  onPinTabTop,
  collapsed,
  onToggleCollapsed,
  allowEmpty = false,
}) => {
  const labels = MAIN_TAB_LABELS[lang];
  const tabs =
    enabledTabs.length > 0
      ? enabledTabs
      : allowEmpty
        ? []
        : [...DEFAULT_ENABLED_TABS];

  const navRef = useRef<HTMLElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sortMode, setSortMode] = useState(false);
  const [dragTabId, setDragTabId] = useState<MainTabId | null>(null);
  const dragTabRef = useRef<MainTabId | null>(null);
  const [dropTargetTabId, setDropTargetTabId] = useState<MainTabId | null>(null);
  const [hoverDropTabId, setHoverDropTabId] = useState<MainTabId | null>(null);
  const hoverSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverSwitchTargetRef = useRef<MainTabId | null>(null);

  const clearHoverSwitch = () => {
    if (hoverSwitchTimerRef.current !== null) {
      clearTimeout(hoverSwitchTimerRef.current);
      hoverSwitchTimerRef.current = null;
    }
    hoverSwitchTargetRef.current = null;
    setHoverDropTabId(null);
  };

  useEffect(() => clearHoverSwitch, []);

  useHorizontalWheel(stripRef, !collapsed);

  useEffect(() => {
    const el = stripRef.current;
    if (!el || collapsed) return;

    const measure = () => {
      const next = el.scrollWidth > el.clientWidth + 2;
      setIsOverflowing((prev) => (prev === next ? prev : next));
    };
    measure();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [collapsed, tabs.length, dynamicTabs.length]);

  // Keep the active tab comfortably visible inside the horizontal scroll strip
  useEffect(() => {
    const el = stripRef.current;
    if (!el || collapsed) return;
    const targetId = activeDynamicTabId || activeTab;
    const btn = el.querySelector<HTMLElement>(`[data-testid="main-tab-${targetId}"]`);
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeTab, activeDynamicTabId, collapsed, tabs.length, dynamicTabs.length]);

  useEffect(() => {
    if (!menuOpen) {
      setSortMode(false);
      setDragTabId(null);
      setDropTargetTabId(null);
      return;
    }
    const handlePointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const activeDynamicObj = activeDynamicTabId
    ? dynamicTabs.find((d) => d.id === activeDynamicTabId) ?? null
    : null;

  if (allowEmpty && tabs.length === 0 && dynamicTabs.length === 0) {
    return null;
  }

  if (collapsed) {
    return (
      <div
        className="shrink-0 flex items-center justify-between border-b px-3 py-1"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold truncate"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {activeDynamicObj ? activeDynamicObj.labels[lang] : labels[activeTab]}
          </span>
          <span
            data-testid="main-tab-count"
            className="text-[10.5px] tabular-nums"
            style={{ color: 'var(--muted)' }}
          >
            ({tabs.length + dynamicTabs.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          title={t(lang, 'expandTabsTitle')}
          aria-label={t(lang, 'expandTabsTitle')}
          aria-expanded={false}
          className="inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <span>{t(lang, 'expandTabs')}</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const totalVisibleCount = tabs.length + dynamicTabs.length;
  const showMoreBtn = totalVisibleCount > 4 || isOverflowing;
  const canDrag = Boolean(onReorderTab);
  const canSortButtons = Boolean(onMoveTab || onPinTabTop);

  const handleDragStart = (tabId: MainTabId, e: React.DragEvent<HTMLElement>) => {
    if (!canDrag) return;
    dragTabRef.current = tabId;
    setDragTabId(tabId);
    setDropTargetTabId(null);
    writeNavTabDrag(e, tabId);
  };

  const handleDragOver = (targetId: MainTabId, e: React.DragEvent<HTMLElement>) => {
    const activeDrag = dragTabRef.current ?? dragTabId;
    if (!canDrag || !activeDrag || activeDrag === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetTabId !== targetId) setDropTargetTabId(targetId);
  };

  const handleDrop = (targetId: MainTabId, e: React.DragEvent<HTMLElement>) => {
    if (!canDrag) return;
    e.preventDefault();
    e.stopPropagation();
    const sourceId = readNavTabDrag(e, dragTabRef.current ?? dragTabId);
    dragTabRef.current = null;
    setDragTabId(null);
    setDropTargetTabId(null);
    if (sourceId && sourceId !== targetId) onReorderTab?.(sourceId, targetId);
  };

  const handleDragEnd = () => {
    dragTabRef.current = null;
    setDragTabId(null);
    setDropTargetTabId(null);
  };

  return (
    <nav
      ref={navRef}
      aria-label="主数据源导航"
      data-testid="main-tab-bar"
      className="relative z-30 shrink-0 flex h-[34px] items-stretch border-b"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="relative flex flex-1 min-w-0 items-stretch">
        <div
          ref={stripRef}
          data-testid="main-tab-grid"
          className="flex flex-1 min-w-0 items-stretch overflow-x-auto no-scrollbar"
        >
          {tabs.map((tabId) => {
            const isActive = !activeDynamicTabId && tabId === activeTab;
            const isDragging = dragTabId === tabId;
            const isDropTarget = dropTargetTabId === tabId && dragTabId !== tabId;
            const isHoverSwitchTarget = hoverDropTabId === tabId || isDropTarget;
            return (
              <button
                key={tabId}
                type="button"
                draggable={canDrag}
                data-testid={`main-tab-${tabId}`}
                onClick={() => {
                  setMenuOpen(false);
                  onSelectTab(tabId);
                }}
                onDragStart={(e) => handleDragStart(tabId, e)}
                onDragOver={(e) => {
                  if (canDrag && (dragTabRef.current || dragTabId) && (dragTabRef.current ?? dragTabId) !== tabId) {
                    handleDragOver(tabId, e);
                    return;
                  }
                  if (dragTabRef.current || dragTabId) return;
                  if (!DROP_HOVER_SWITCH_TABS.has(tabId) || !hasTabOrUrlDragTypes(e)) return;
                  e.preventDefault();
                  if (isActive) return;
                  if (hoverSwitchTargetRef.current !== tabId) {
                    clearHoverSwitch();
                    hoverSwitchTargetRef.current = tabId;
                    setHoverDropTabId(tabId);
                    hoverSwitchTimerRef.current = setTimeout(() => {
                      hoverSwitchTimerRef.current = null;
                      hoverSwitchTargetRef.current = null;
                      setHoverDropTabId(null);
                      setMenuOpen(false);
                      onSelectTab(tabId);
                    }, 400);
                  }
                }}
                onDragLeave={(e) => {
                  if (!isLeavingDragTarget(e)) return;
                  if (dropTargetTabId === tabId) setDropTargetTabId(null);
                  if (hoverSwitchTargetRef.current === tabId) clearHoverSwitch();
                }}
                onDrop={(e) => {
                  clearHoverSwitch();
                  if (canDrag && (dragTabRef.current || dragTabId)) handleDrop(tabId, e);
                }}
                onDragEnd={handleDragEnd}
                className={`relative shrink-0 whitespace-nowrap px-2.5 text-center text-[11.5px] transition-colors cursor-pointer select-none ${
                  totalVisibleCount <= 3 ? 'flex-1 min-w-0' : ''
                } ${isHoverSwitchTarget ? 'ring-1 ring-inset ring-[var(--accent)]' : ''} ${
                  isDragging ? 'opacity-45' : ''
                }`}
                style={{
                  color: isActive || isHoverSwitchTarget ? 'var(--accent)' : 'var(--muted)',
                  fontWeight: isActive || isHoverSwitchTarget ? 700 : 500,
                  background: isActive || isHoverSwitchTarget ? 'var(--soft)' : 'transparent',
                }}
              >
                {labels[tabId]}
                {isActive && (
                  <span
                    className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
          {dynamicTabs.map((dyn) => {
            const isActive = activeDynamicTabId === dyn.id;
            return (
              <button
                key={dyn.id}
                type="button"
                data-testid={`main-tab-${dyn.id}`}
                onClick={() => {
                  setMenuOpen(false);
                  onSelectDynamicTab?.(dyn.id);
                }}
                className="relative shrink-0 whitespace-nowrap px-2.5 text-center text-[11.5px] transition-colors cursor-pointer"
                style={{
                  color: isActive ? 'var(--accent)' : 'var(--muted)',
                  fontWeight: isActive ? 700 : 500,
                  background: isActive ? 'var(--soft)' : 'transparent',
                }}
              >
                {dyn.labels[lang]}
                {isActive && (
                  <span
                    className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
        {isOverflowing && !menuOpen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-5"
            style={{ background: 'linear-gradient(to right, transparent, var(--paper))' }}
          />
        )}
      </div>

      {showMoreBtn && (
        <div className="shrink-0 flex items-stretch border-l" style={{ borderColor: 'var(--line)' }}>
          <button
            type="button"
            data-testid="main-tab-overflow-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={t(lang, 'moreTabsTitle')}
            title={t(lang, 'moreTabsTitle')}
            className="relative inline-flex items-center gap-0.5 px-2 text-[11px] font-semibold transition-colors cursor-pointer hover:bg-[var(--soft)] whitespace-nowrap"
            style={{
              color: menuOpen ? 'var(--accent)' : 'var(--muted)',
              background: menuOpen ? 'var(--soft)' : 'transparent',
            }}
          >
            <span>{menuOpen ? t(lang, 'moreTabsCollapse') : t(lang, 'moreTabsLabel')}</span>
            {menuOpen ? (
              <ChevronUp className="h-3 w-3 shrink-0" />
            ) : (
              <ChevronDown className="h-3 w-3 shrink-0" />
            )}
          </button>
        </div>
      )}

      {menuOpen && (
        <div
          data-testid="main-tab-overflow-menu"
          className="absolute inset-x-0 top-full z-40 max-h-[380px] overflow-y-auto border-b px-3 py-2.5 shadow-lg"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
                {t(lang, 'tabDrawerTitle')}
              </span>
              <span
                className="rounded px-1.5 py-0.2 text-[10px] font-semibold tabular-nums"
                style={{ background: 'var(--bg)', color: 'var(--muted)' }}
              >
                {tabs.length}
              </span>
              {canDrag && (
                <span className="truncate text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  · {t(lang, 'tabDrawerDragHint')}
                </span>
              )}
            </div>

            {(canDrag || canSortButtons) && (
              <button
                type="button"
                data-testid="main-tab-sort-toggle"
                onClick={() => setSortMode((v) => !v)}
                className="shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer hover:border-[var(--accent)]"
                style={
                  sortMode
                    ? {
                        background: '#285a40',
                        borderColor: '#285a40',
                        color: '#fffefa',
                      }
                    : {
                        background: 'var(--bg)',
                        borderColor: 'var(--line)',
                        color: 'var(--accent)',
                      }
                }
              >
                {sortMode ? <Check className="h-3 w-3" /> : <GripVertical className="h-3 w-3" />}
                <span>{sortMode ? t(lang, 'tabDrawerSortDone') : t(lang, 'tabDrawerSortBtn')}</span>
              </button>
            )}
          </div>

          <div className={`grid gap-1.5 ${sortMode ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {tabs.map((tabId, idx) => {
              const isActive = !activeDynamicTabId && tabId === activeTab;
              const isDragging = dragTabId === tabId;
              const isDropTarget = dropTargetTabId === tabId && dragTabId !== tabId;

              if (sortMode) {
                return (
                  <div
                    key={tabId}
                    data-testid={`main-tab-drawer-item-${tabId}`}
                    draggable={canDrag}
                    onDragStart={(e) => handleDragStart(tabId, e)}
                    onDragOver={(e) => handleDragOver(tabId, e)}
                    onDrop={(e) => handleDrop(tabId, e)}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center justify-between gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] transition-all ${
                      canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${isDragging ? 'opacity-45' : ''}`}
                    style={{
                      background: isActive ? 'var(--soft)' : 'var(--bg)',
                      borderColor: isDropTarget || isActive ? 'var(--accent)' : 'var(--line)',
                      boxShadow: isDropTarget ? '0 0 0 1px var(--accent)' : undefined,
                      color: isActive ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    <div className="flex items-center gap-0.5 min-w-0">
                      <GripVertical className="h-2.5 w-2.5 shrink-0 opacity-45" />
                      <span
                        className="shrink-0 text-[9.5px] font-semibold tabular-nums mr-0.5"
                        style={{ color: 'var(--muted)' }}
                      >
                        {idx + 1}
                      </span>
                      <span className={`truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                        {labels[tabId]}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {onPinTabTop && (
                        <button
                          type="button"
                          data-testid={`main-tab-pin-top-${tabId}`}
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPinTabTop(tabId);
                            if (stripRef.current) stripRef.current.scrollLeft = 0;
                          }}
                          title={t(lang, 'tabDrawerPinTop')}
                          aria-label={`${labels[tabId]} ${t(lang, 'tabDrawerPinTop')}`}
                          className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                        >
                          <ArrowUpToLine className="h-2.5 w-2.5" />
                        </button>
                      )}
                      {onMoveTab && (
                        <>
                          <button
                            type="button"
                            data-testid={`main-tab-move-prev-${tabId}`}
                            disabled={idx === 0}
                            onClick={(e) => { e.stopPropagation(); onMoveTab(tabId, 'up'); }}
                            title={t(lang, 'tabDrawerMovePrev')}
                            aria-label={`${labels[tabId]} ${t(lang, 'tabDrawerMovePrev')}`}
                            className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                          >
                            <ArrowLeft className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            data-testid={`main-tab-move-next-${tabId}`}
                            disabled={idx === tabs.length - 1}
                            onClick={(e) => { e.stopPropagation(); onMoveTab(tabId, 'down'); }}
                            title={t(lang, 'tabDrawerMoveNext')}
                            aria-label={`${labels[tabId]} ${t(lang, 'tabDrawerMoveNext')}`}
                            className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                          >
                            <ArrowRight className="h-2.5 w-2.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={tabId}
                  data-testid={`main-tab-drawer-item-${tabId}`}
                  draggable={canDrag}
                  onDragStart={(e) => handleDragStart(tabId, e)}
                  onDragOver={(e) => handleDragOver(tabId, e)}
                  onDragLeave={(e) => { if (isLeavingDragTarget(e) && dropTargetTabId === tabId) setDropTargetTabId(null); }}
                  onDrop={(e) => handleDrop(tabId, e)}
                  onDragEnd={handleDragEnd}
                  className={`flex items-center rounded-lg border transition-all ${isDragging ? 'opacity-45' : ''}`}
                  style={{
                    background: isActive ? '#285a40' : 'var(--bg)',
                    borderColor: isDropTarget ? 'var(--accent)' : isActive ? '#285a40' : 'var(--line)',
                    boxShadow: isDropTarget ? '0 0 0 1px var(--accent)' : undefined,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectTab(tabId);
                    }}
                    className="flex w-full min-w-0 items-center gap-1 px-2 py-1.5 text-left text-[11px] cursor-pointer"
                    style={{
                      color: isActive ? '#fffefa' : 'var(--ink)',
                      fontWeight: isActive ? 650 : 500,
                    }}
                  >
                    {canDrag && (
                      <GripVertical
                        className="h-3 w-3 shrink-0 opacity-45"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate flex-1">{labels[tabId]}</span>
                    {isActive && <Check className="h-3 w-3 shrink-0" />}
                  </button>
                </div>
              );
            })}
            {!sortMode &&
              dynamicTabs.map((dyn) => {
                const isActive = activeDynamicTabId === dyn.id;
                return (
                  <div
                    key={dyn.id}
                    data-testid={`main-tab-drawer-item-${dyn.id}`}
                    className="flex items-center rounded-lg border transition-all"
                    style={{
                      background: isActive ? '#285a40' : 'var(--bg)',
                      borderColor: isActive ? '#285a40' : 'var(--line)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectDynamicTab?.(dyn.id);
                      }}
                      className="flex w-full min-w-0 items-center gap-1 px-2 py-1.5 text-left text-[11px] cursor-pointer"
                      style={{
                        color: isActive ? '#fffefa' : 'var(--ink)',
                        fontWeight: isActive ? 650 : 500,
                      }}
                    >
                      <span className="truncate flex-1">{dyn.labels[lang]}</span>
                      {isActive && <Check className="h-3 w-3 shrink-0" />}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </nav>
  );
};
