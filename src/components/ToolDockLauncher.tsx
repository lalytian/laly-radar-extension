import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpToLine,
  Check,
  GripVertical,
  Languages,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  ALL_TOOL_TAB_IDS,
  MAX_PINNED_TOOLS,
  TAB_DOMAINS,
  isToolTab,
} from '../lib/domainNavigation';
import { t } from '../lib/i18n';
import { isLeavingDragTarget, readNavTabDrag, writeNavTabDrag } from '../lib/tabDragUtils';
import { TAB_GROUPS, TAB_REGISTRY_MAP } from '../lib/tabRegistry';
import type { Lang, MainTabId } from '../types/radar';

export interface ToolDockLauncherProps {
  lang: Lang;
  activeTab: MainTabId;
  pinnedToolIds: MainTabId[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  limitHint: boolean;
  onSelectTool: (tab: MainTabId) => void;
  onTogglePinTool: (tab: MainTabId) => void;
  onReorderPinnedTool: (fromId: MainTabId, toId: MainTabId) => void;
  onResetPinnedTools: () => void;
  onOpenQuickTranslate?: () => void;
  onClose: () => void;
  renderToolIcon: (id: MainTabId) => React.ReactNode;
  getToolLabel: (id: MainTabId) => string;
  defaultSortMode?: boolean;
}

export const ToolDockLauncher: React.FC<ToolDockLauncherProps> = ({
  lang,
  activeTab,
  pinnedToolIds,
  searchQuery,
  onSearchQueryChange,
  limitHint,
  onSelectTool,
  onTogglePinTool,
  onReorderPinnedTool,
  onResetPinnedTools,
  onOpenQuickTranslate,
  onClose,
  renderToolIcon,
  getToolLabel,
  defaultSortMode = false,
}) => {
  const [sortMode, setSortMode] = useState(defaultSortMode);
  const [chipDragId, setChipDragId] = useState<MainTabId | null>(null);
  const chipDragRef = useRef<MainTabId | null>(null);
  const [chipDropId, setChipDropId] = useState<MainTabId | null>(null);

  const pinnedSet = new Set(pinnedToolIds);
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const startDrag = (id: MainTabId, e: React.DragEvent<HTMLElement>) => {
    chipDragRef.current = id;
    setChipDragId(id);
    setChipDropId(null);
    writeNavTabDrag(e, id);
  };

  const overDrag = (id: MainTabId, isTargetPinned: boolean, e: React.DragEvent<HTMLElement>) => {
    if (!isTargetPinned) return;
    const activeDrag = chipDragRef.current ?? chipDragId;
    if (activeDrag && activeDrag !== id) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (chipDropId !== id) setChipDropId(id);
    }
  };

  const leaveDrag = (id: MainTabId, e: React.DragEvent<HTMLElement>) => {
    if (!isLeavingDragTarget(e)) return;
    if (chipDropId === id) setChipDropId(null);
  };

  const dropDrag = (id: MainTabId, isTargetPinned: boolean, e: React.DragEvent<HTMLElement>) => {
    if (!isTargetPinned) return;
    const sourceId = readNavTabDrag(e, chipDragRef.current ?? chipDragId, isToolTab);
    if (sourceId && sourceId !== id) {
      e.preventDefault();
      e.stopPropagation();
      onReorderPinnedTool(sourceId, id);
    }
    chipDragRef.current = null;
    setChipDragId(null);
    setChipDropId(null);
  };

  const endDrag = () => {
    chipDragRef.current = null;
    setChipDragId(null);
    setChipDropId(null);
  };

  const matchesToolQuery = (id: MainTabId): boolean => {
    if (!trimmedQuery) return true;
    const entry = TAB_REGISTRY_MAP[id];
    const haystack = [
      id,
      entry?.labels.zh ?? '',
      entry?.labels.en ?? '',
      entry?.descriptions.zh ?? '',
      entry?.descriptions.en ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmedQuery);
  };

  const showQuickTranslateTile =
    Boolean(onOpenQuickTranslate) &&
    (!trimmedQuery ||
      '快捷翻译 translate 翻译 译文'.includes(trimmedQuery) ||
      'translate'.includes(trimmedQuery));

  const toolGroupIds = TAB_DOMAINS.find((d) => d.id === 'tools')?.groups ?? [];
  const toolSections = toolGroupIds
    .map((groupId) => {
      const meta = TAB_GROUPS.find((g) => g.id === groupId);
      const ids = ALL_TOOL_TAB_IDS.filter(
        (id) => TAB_REGISTRY_MAP[id]?.group === groupId && matchesToolQuery(id)
      );
      return {
        groupId,
        label: meta ? meta.labels[lang] : groupId,
        ids,
      };
    })
    .filter((section) => section.ids.length > 0);

  const hasVisibleLauncherItems = toolSections.length > 0 || showQuickTranslateTile;

  return (
    <div
      data-testid="tool-dock-launcher"
      className="absolute inset-x-0 top-full z-40 max-h-[65vh] overflow-y-auto border-b px-3 py-2.5 shadow-lg space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            {lang === 'zh' ? '全部工具' : 'All Tools'}
          </span>
          <span
            className="rounded px-1.5 py-0.2 text-[10px] font-semibold tabular-nums"
            style={{ background: 'var(--bg)', color: 'var(--muted)' }}
          >
            {pinnedToolIds.length}/{MAX_PINNED_TOOLS}
          </span>
          <span className="truncate text-[10.5px]" style={{ color: 'var(--muted)' }}>
            · {t(lang, 'tabDrawerDragHint')}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="tool-dock-reset-pins"
            onClick={onResetPinnedTools}
            title={lang === 'zh' ? '恢复默认固定' : 'Reset pinned'}
            className="inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>{lang === 'zh' ? '重置' : 'Reset'}</span>
          </button>
          <button
            type="button"
            data-testid="tool-dock-sort-toggle"
            onClick={() => setSortMode((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer hover:border-[var(--accent)]"
            style={
              sortMode
                ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }
            }
          >
            {sortMode ? <Check className="h-3 w-3" /> : <GripVertical className="h-3 w-3" />}
            <span>{sortMode ? t(lang, 'tabDrawerSortDone') : t(lang, 'tabDrawerSortBtn')}</span>
          </button>
        </div>
      </div>

      {sortMode ? (
        <>
          <div data-testid="tool-dock-pinned-order" className="grid grid-cols-2 gap-1.5">
            {pinnedToolIds.map((id, idx) => {
              const isActive = activeTab === id;
              const isDragging = chipDragId === id;
              const isDropTarget = chipDropId === id && chipDragId !== id;
              return (
                <div
                  key={id}
                  draggable
                  data-testid={`tool-pinned-chip-${id}`}
                  onDragStart={(e) => startDrag(id, e)}
                  onDragOver={(e) => overDrag(id, true, e)}
                  onDragLeave={(e) => leaveDrag(id, e)}
                  onDrop={(e) => dropDrag(id, true, e)}
                  onDragEnd={endDrag}
                  className={`flex items-center justify-between gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] transition-all cursor-grab active:cursor-grabbing select-none ${
                    isDragging ? 'opacity-45' : ''
                  }`}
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
                      {getToolLabel(id)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      draggable={false}
                      onMouseDown={(e) => e.stopPropagation()}
                      data-testid={`tool-pin-top-${id}`}
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (idx > 0) onReorderPinnedTool(id, pinnedToolIds[0]);
                      }}
                      title={t(lang, 'tabDrawerPinTop')}
                      aria-label={`${getToolLabel(id)} ${t(lang, 'tabDrawerPinTop')}`}
                      className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                      style={{
                        background: 'var(--paper)',
                        borderColor: 'var(--line)',
                        color: 'var(--accent)',
                      }}
                    >
                      <ArrowUpToLine className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      draggable={false}
                      onMouseDown={(e) => e.stopPropagation()}
                      data-testid={`tool-pin-move-left-${id}`}
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (idx > 0) onReorderPinnedTool(id, pinnedToolIds[idx - 1]);
                      }}
                      title={t(lang, 'tabDrawerMovePrev')}
                      aria-label={`${getToolLabel(id)} ${t(lang, 'tabDrawerMovePrev')}`}
                      className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                      style={{
                        background: 'var(--paper)',
                        borderColor: 'var(--line)',
                        color: 'var(--ink)',
                      }}
                    >
                      <ArrowLeft className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      draggable={false}
                      onMouseDown={(e) => e.stopPropagation()}
                      data-testid={`tool-pin-move-right-${id}`}
                      disabled={idx === pinnedToolIds.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (idx < pinnedToolIds.length - 1) {
                          onReorderPinnedTool(id, pinnedToolIds[idx + 1]);
                        }
                      }}
                      title={t(lang, 'tabDrawerMoveNext')}
                      aria-label={`${getToolLabel(id)} ${t(lang, 'tabDrawerMoveNext')}`}
                      className="inline-flex h-[18px] w-[18px] items-center justify-center rounded border text-[10px] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                      style={{
                        background: 'var(--paper)',
                        borderColor: 'var(--line)',
                        color: 'var(--ink)',
                      }}
                    >
                      <ArrowRight className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh'
              ? '固定顺序会同步到顶部工具栏；点击「完成」可搜索或增减固定工具'
              : 'Order syncs to the top bar; click Done to search or pin/unpin tools.'}
          </p>
        </>
      ) : (
        <>
          <div
            className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <Search className="h-3 w-3 shrink-0" style={{ color: 'var(--muted)' }} />
            <input
              type="text"
              data-testid="tool-dock-search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={lang === 'zh' ? '搜索工具名称或用途…' : 'Filter tools…'}
              className="w-full bg-transparent text-[11px] outline-none"
              style={{ color: 'var(--ink)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label={lang === 'zh' ? '清空搜索' : 'Clear search'}
                className="inline-flex h-4 w-4 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {limitHint && (
            <div
              data-testid="tool-dock-limit-hint"
              className="rounded-md border px-2 py-1 text-[10.5px]"
              style={{
                background: 'var(--warn-bg)',
                borderColor: 'rgba(217, 119, 6, 0.35)',
                color: 'var(--warn-fg)',
              }}
            >
              {lang === 'zh'
                ? `应用栏最多固定 ${MAX_PINNED_TOOLS} 个工具，请先取消固定 1 个再添加`
                : `Up to ${MAX_PINNED_TOOLS} pinned tools allowed. Unpin one first.`}
            </div>
          )}

          <div className="space-y-2">
            {toolSections.map((section, sectionIndex) => (
              <div key={section.groupId} className="space-y-1">
                <div className="flex items-center justify-between px-0.5">
                  <span
                    className="text-[10px] font-semibold tracking-wide"
                    style={{ color: 'var(--muted)' }}
                  >
                    {section.label}
                  </span>
                  <span className="text-[9.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
                    {section.ids.length +
                      (sectionIndex === toolSections.length - 1 && showQuickTranslateTile ? 1 : 0)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {section.ids.map((id) => {
                    const pinIdx = pinnedToolIds.indexOf(id);
                    const isPinned = pinnedSet.has(id);
                    const isActive = activeTab === id;
                    const isDropTarget = chipDropId === id && chipDragId !== id;
                    return (
                      <div
                        key={id}
                        draggable={isPinned}
                        onDragStart={isPinned ? (e) => startDrag(id, e) : undefined}
                        onDragOver={(e) => overDrag(id, isPinned, e)}
                        onDragLeave={(e) => leaveDrag(id, e)}
                        onDrop={(e) => dropDrag(id, isPinned, e)}
                        onDragEnd={isPinned ? endDrag : undefined}
                        className={`relative flex items-center rounded-lg border transition-all select-none ${
                          chipDragId === id ? 'opacity-45' : ''
                        }`}
                        style={{
                          background: isActive ? '#285a40' : 'var(--bg)',
                          borderColor: isDropTarget
                            ? 'var(--accent)'
                            : isActive
                              ? '#285a40'
                              : 'var(--line)',
                          boxShadow: isDropTarget ? '0 0 0 1px var(--accent)' : undefined,
                        }}
                      >
                        <button
                          type="button"
                          data-testid={`tool-launch-${id}`}
                          title={TAB_REGISTRY_MAP[id]?.descriptions[lang] || getToolLabel(id)}
                          onClick={() => {
                            onSelectTool(id);
                            onClose();
                          }}
                          className="flex w-full min-w-0 items-center gap-1 px-2 py-1.5 pr-6 text-left text-[11px] cursor-pointer"
                          style={{
                            color: isActive ? '#fffefa' : 'var(--ink)',
                            fontWeight: isActive ? 650 : 500,
                          }}
                        >
                          {isPinned && (
                            <GripVertical
                              className="h-3 w-3 shrink-0 opacity-45"
                              aria-hidden="true"
                            />
                          )}
                          {renderToolIcon(id)}
                          <span className="truncate flex-1">{getToolLabel(id)}</span>
                          {pinIdx !== -1 && (
                            <span
                              data-testid={`tool-pin-rank-${id}`}
                              className="rounded px-1 text-[9px] font-bold tabular-nums shrink-0"
                              style={{
                                background: isActive ? 'rgba(255,254,250,0.22)' : 'var(--soft)',
                                color: isActive ? '#fffefa' : 'var(--accent)',
                              }}
                            >
                              #{pinIdx + 1}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          draggable={false}
                          onMouseDown={(e) => e.stopPropagation()}
                          data-testid={`tool-pin-${id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePinTool(id);
                          }}
                          title={
                            isPinned
                              ? lang === 'zh'
                                ? '取消固定到应用栏'
                                : 'Unpin from dock'
                              : lang === 'zh'
                                ? '固定到应用栏'
                                : 'Pin to dock'
                          }
                          className="absolute right-1 inline-flex h-4.5 w-4.5 items-center justify-center rounded cursor-pointer hover:opacity-80"
                          style={{
                            color: isActive ? '#fffefa' : isPinned ? 'var(--accent)' : 'var(--muted)',
                          }}
                        >
                          {isPinned ? (
                            <PinOff className="h-2.5 w-2.5" />
                          ) : (
                            <Pin className="h-2.5 w-2.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {sectionIndex === toolSections.length - 1 && showQuickTranslateTile && (
                    <button
                      type="button"
                      data-testid="tool-launch-translate"
                      onClick={() => {
                        onClose();
                        onOpenQuickTranslate?.();
                      }}
                      className="flex w-full min-w-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                      style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
                    >
                      <span style={{ color: 'var(--accent)' }}>
                        <Languages className="h-3 w-3 shrink-0" />
                      </span>
                      <span className="truncate flex-1">
                        {lang === 'zh' ? '快捷翻译' : 'Translate'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {toolSections.length === 0 && showQuickTranslateTile && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="tool-launch-translate"
                  onClick={() => {
                    onClose();
                    onOpenQuickTranslate?.();
                  }}
                  className="flex w-full min-w-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                  style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
                >
                  <span style={{ color: 'var(--accent)' }}>
                    <Languages className="h-3 w-3 shrink-0" />
                  </span>
                  <span className="truncate flex-1">
                    {lang === 'zh' ? '快捷翻译' : 'Translate'}
                  </span>
                </button>
              </div>
            )}

            {!hasVisibleLauncherItems && (
              <div
                className="rounded-lg border border-dashed py-4 text-center text-[11px]"
                style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                {lang === 'zh' ? '未找到匹配的工具' : 'No matching tools'}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
