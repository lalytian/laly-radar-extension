import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Snowflake } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { isRestrictedTabUrl } from '../browser-tools';
import {
  clearActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
  writeTabDragData,
  type TabDropItem,
  type TabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { TAB_GROUP_COLOR_HEX, type FreezerCopy } from './freezerCopy';
import { FreezerTabRow } from './FreezerTabRow';
import type { TabFreezerSnapshot, TabFreezerTabItem, TabGroupInfo } from './types';

export interface FreezerGroupSectionProps {
  snapshot: TabFreezerSnapshot;
  tabsByGroupId: Map<number, TabFreezerTabItem[]>;
  ungroupedTabs: TabFreezerTabItem[];
  lang: Lang;
  copy: FreezerCopy;
  now: number;
  busy: boolean;
  multiSelectMode: boolean;
  selectedTabSet: Set<number>;
  onToggleSelect: (tabId: number) => void;
  onActivateTab: (tab: TabFreezerTabItem) => void;
  onBookmarkTab: (target: { title: string; url: string }) => void;
  onToggleLock: (tabId: number) => void;
  onToggleSingleFreeze: (tab: TabFreezerTabItem) => void;
  onFreezeGroup: (group: TabGroupInfo) => void;
  onMoveTabToGroup: (tab: TabFreezerTabItem, group: TabGroupInfo) => void;
  onUngroupTab: (tab: TabFreezerTabItem) => void;
  onDropExternalToGroup?: (payload: TabDropPayload, group: TabGroupInfo) => void;
}

export const FreezerGroupSection: React.FC<FreezerGroupSectionProps> = ({
  snapshot,
  tabsByGroupId,
  ungroupedTabs,
  lang,
  copy,
  now,
  busy,
  multiSelectMode,
  selectedTabSet,
  onToggleSelect,
  onActivateTab,
  onBookmarkTab,
  onToggleLock,
  onToggleSingleFreeze,
  onFreezeGroup,
  onMoveTabToGroup,
  onUngroupTab,
  onDropExternalToGroup,
}) => {
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(() => new Set());
  const [draggedTab, setDraggedTab] = useState<TabFreezerTabItem | null>(null);
  const [dropZoneTarget, setDropZoneTarget] = useState<number | 'ungrouped' | null>(null);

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
    const batchTabs =
      selectedTabSet.has(tab.id) && selectedTabSet.size > 1
        ? snapshot.tabs.filter((t) => selectedTabSet.has(t.id) && !isRestrictedTabUrl(t.url))
        : [];
    const sourceTabs = batchTabs.length > 0 ? batchTabs : [tab];
    const items: TabDropItem[] = sourceTabs.map((item) => ({
      url: item.url,
      title: item.title,
      tabId: item.id,
      windowId: item.windowId,
      groupId: item.groupId,
      favIconUrl: item.favIconUrl,
      pinned: item.pinned,
      source: 'open_tab',
    }));
    writeTabDragData(e, items, 'open_tab', { plainTextOverride: String(tab.id) });
  };

  const handleTabDragEnd = () => {
    setDraggedTab(null);
    setDropZoneTarget(null);
    clearActiveInternalDrag();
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

  const handleGroupDrop = (e: React.DragEvent<HTMLElement>, group: TabGroupInfo) => {
    e.preventDefault();
    const tab = resolveDraggedTab(e);
    setDraggedTab(null);
    setDropZoneTarget(null);
    if (tab) {
      e.stopPropagation();
      if (tab.groupId !== group.id) onMoveTabToGroup(tab, group);
      return;
    }
    if (onDropExternalToGroup) {
      const payload = readTabDropPayload(e);
      clearActiveInternalDrag();
      if (payload) {
        e.stopPropagation();
        onDropExternalToGroup(payload, group);
      }
    }
  };

  const handleUngroupDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const tab = resolveDraggedTab(e);
    setDraggedTab(null);
    setDropZoneTarget(null);
    if (!tab || tab.groupId < 0) return;
    e.stopPropagation();
    onUngroupTab(tab);
  };

  const renderRow = (tab: TabFreezerTabItem) => (
    <FreezerTabRow
      key={tab.id}
      tab={tab}
      lang={lang}
      copy={copy}
      now={now}
      busy={busy}
      hasGroups={snapshot.groups.length > 0}
      multiSelectMode={multiSelectMode}
      isSelected={selectedTabSet.has(tab.id)}
      isDragging={draggedTab?.id === tab.id}
      onDragStart={handleTabDragStart}
      onDragEnd={handleTabDragEnd}
      onToggleSelect={onToggleSelect}
      onActivateTab={onActivateTab}
      onBookmarkTab={onBookmarkTab}
      onToggleLock={onToggleLock}
      onToggleSingleFreeze={onToggleSingleFreeze}
    />
  );

  if (snapshot.tabs.length === 0) {
    return (
      <div
        className="rounded-xl border p-4 text-center space-y-1"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <p className="text-[12px] font-semibold">{copy.emptyTabsTitle}</p>
        <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
          {copy.emptyTabsHint}
        </p>
      </div>
    );
  }

  if (snapshot.groups.length === 0) {
    return <>{snapshot.tabs.map((tab) => renderRow(tab))}</>;
  }

  return (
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
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'move';
                if (dropZoneTarget !== group.id) setDropZoneTarget(group.id);
              } else if (!tab && onDropExternalToGroup && hasTabOrUrlDragTypes(e)) {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                if (dropZoneTarget !== group.id) setDropZoneTarget(group.id);
              }
            }}
            onDragLeave={(e) => {
              const related = e.relatedTarget as Node | null;
              if (related && e.currentTarget.contains(related)) return;
              if (dropZoneTarget === group.id) setDropZoneTarget(null);
            }}
            onDrop={(e) => handleGroupDrop(e, group)}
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
                  onClick={() => onFreezeGroup(group)}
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
                {groupTabs.map((tab) => renderRow(tab))}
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
        onDrop={handleUngroupDrop}
        className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
          dropZoneTarget === 'ungrouped'
            ? 'ring-2 ring-[var(--accent)] bg-[var(--soft)]'
            : ''
        }`}
        style={{
          background: dropZoneTarget === 'ungrouped' ? 'var(--soft)' : 'var(--bg)',
          borderColor: dropZoneTarget === 'ungrouped' ? 'var(--accent)' : 'var(--line)',
        }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
            {copy.ungroupedTitle} ({ungroupedTabs.length})
          </span>
        </div>
        {ungroupedTabs.length > 0 && (
          <div className="space-y-1">
            {ungroupedTabs.map((tab) => renderRow(tab))}
          </div>
        )}
      </section>
    </div>
  );
};
