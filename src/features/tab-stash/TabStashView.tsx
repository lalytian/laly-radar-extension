import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Loader2 } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { BookmarkSavePopover } from '../browser-bookmarks/BookmarkSavePopover';
import type { BrowserToolsPermissionState } from '../browser-tools';
import { BrowserToolsPermissionCard } from '../browser-tools/BrowserToolsPermissionCard';
import {
  clearActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { convertHibernatedGroupToColdStash, formatStashGroupDate } from './stashApi';
import { StashChromeGroupsBar } from './StashChromeGroupsBar';
import { StashImportModal } from './StashExportModal';
import { StashGroupCard } from './StashGroupCard';
import { StashHeader } from './StashHeader';
import { StashOpenTabsSection } from './StashOpenTabsSection';
import type { OpenStashableTab, StashGroup, TabStashPrefs } from './types';
import { useTabStashController } from './useTabStashController';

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
  const [newGroupDropActive, setNewGroupDropActive] = useState(false);
  const [flashState, setFlashState] = useState<{ id: string; kind: 'created' | 'updated' } | null>(null);
  const prevGroupCountsRef = useRef<Map<string, number> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const c = useTabStashController({
    lang,
    isActive,
    initialPermState,
    initialGroups,
    initialOpenTabs,
    initialPrefs,
    favoritedUrlSet,
  });

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!c.permState.granted || c.loadingData) return;
    const prev = prevGroupCountsRef.current;
    const nextMap = new Map(c.groups.map((g) => [g.id, g.tabs.length]));
    prevGroupCountsRef.current = nextMap;
    if (prev === null) return;

    let detected: { id: string; kind: 'created' | 'updated' } | null = null;
    for (const g of c.groups) {
      const oldLen = prev.get(g.id);
      if (oldLen === undefined) {
        detected = { id: g.id, kind: 'created' };
        break;
      }
      if (g.tabs.length > oldLen) {
        detected = { id: g.id, kind: 'updated' };
        break;
      }
    }
    if (!detected) return;
    setFlashState(detected);
    if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null;
      setFlashState(null);
    }, 2400);
  }, [c.groups, c.loadingData, c.permState.granted]);

  const minuteCollisionKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of c.groups) {
      if (g.name) continue;
      const key = formatStashGroupDate(g.createdAt, lang);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const collided = new Set<string>();
    for (const [k, count] of counts) {
      if (count > 1) collided.add(k);
    }
    return collided;
  }, [c.groups, lang]);

  if (!c.permState.checked) {
    if (!isActive) return null;
    return (
      <div
        className="flex h-full items-center justify-center gap-2 p-6 text-[12px]"
        style={{ color: 'var(--muted)' }}
      >
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{c.copy.loadingLabel}</span>
      </div>
    );
  }

  if (!c.permState.granted) {
    if (!isActive) return null;
    return (
      <BrowserToolsPermissionCard
        lang={lang}
        busy={c.grantBusy}
        error={c.permState.error}
        onGrant={c.handleGrant}
        featureFocus="stash"
      />
    );
  }

  const handleToggleAllFilteredOpen = () => {
    if (c.allFilteredOpenSelected) {
      const visibleIds = new Set(c.filteredOpenTabs.map((t) => t.id));
      c.setSelectedOpenTabIds((prev) => prev.filter((id) => !visibleIds.has(id)));
      return;
    }
    const merged = new Set(c.selectedOpenTabIds);
    for (const tab of c.filteredOpenTabs) merged.add(tab.id);
    c.setSelectedOpenTabIds(Array.from(merged));
  };

  const handleToggleAllGroupsCollapsed = () => {
    const collapseNext = !c.areAllFilteredGroupsCollapsed;
    c.setCollapsedGroups((prev) => {
      const next = { ...prev };
      for (const g of c.filteredGroups) next[g.id] = collapseNext;
      return next;
    });
  };

  return (
    <div
      data-testid="tab-stash-view"
      className="flex flex-col h-full min-h-0 overflow-hidden"
    >
      <StashHeader
        copy={c.copy}
        stashBusy={c.stashBusy}
        totalStashedItems={c.totalStashedItems}
        prefs={c.prefs}
        multiSelectMode={c.multiSelectMode}
        searchQuery={c.searchQuery}
        actionError={c.actionError}
        statusMessage={c.statusMessage}
        exportPreview={c.exportPreview}
        onStash={c.handleStash}
        onRestoreAll={c.handleRestoreAll}
        onToggleRestorePolicy={() => void c.handleTogglePref({ removeOnRestore: !c.prefs.removeOnRestore })}
        onToggleDedupe={() => void c.handleTogglePref({ dedupeOnStash: !c.prefs.dedupeOnStash })}
        onToggleStashMode={() =>
          void c.handleTogglePref({
            stashMode: c.prefs.stashMode === 'hibernate' ? 'close' : 'hibernate',
          })
        }
        onToggleMultiSelectMode={() =>
          c.setMultiSelectMode((prev) => {
            if (prev) {
              c.setSelectedOpenTabIds([]);
              c.setSelectedGroupItems({});
            }
            return !prev;
          })
        }
        onExport={(format) => void c.handleExport(format)}
        onOpenImport={() => c.setImportOpen(true)}
        onSearchChange={c.setSearchQuery}
        onDownloadExport={c.handleDownloadExport}
        onCloseExportPreview={() => c.setExportPreview(null)}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden radar-scroll p-2.5 pb-14 space-y-2.5">
        <StashChromeGroupsBar
          lang={lang}
          isActive={isActive}
          stashMode={c.prefs.stashMode}
          stashBusy={c.stashBusy}
          onGroupsMutated={(nextGroups, notice) => {
            c.setGroups(nextGroups);
            c.setStatusMessage(notice);
            void c.loadOpenTabs();
          }}
          onError={c.setActionError}
        />

        <StashOpenTabsSection
          copy={c.copy}
          filteredOpenTabs={c.filteredOpenTabs}
          effectiveOpenTabsExpanded={c.effectiveOpenTabsExpanded}
          multiSelectMode={c.multiSelectMode}
          stashBusy={c.stashBusy}
          selectedOpenTabIds={c.selectedOpenTabIds}
          allFilteredOpenSelected={c.allFilteredOpenSelected}
          onToggleExpanded={() => c.setOpenTabsExpanded((v) => !v)}
          onToggleAllFilteredOpen={handleToggleAllFilteredOpen}
          onStashSelected={() => c.stashSpecificTabIds(c.selectedOpenTabIds)}
          onStashSingleOpenTab={(tabId) => c.stashSpecificTabIds([tabId])}
          onToggleOpenTabSelect={(tabId) =>
            c.setSelectedOpenTabIds((prev) =>
              prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
            )
          }
        />

        <div
          data-testid="stash-new-group-dropzone"
          onDragOver={(e) => {
            if (!hasTabOrUrlDragTypes(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
            if (!newGroupDropActive) setNewGroupDropActive(true);
          }}
          onDragLeave={(e) => {
            const rel = e.relatedTarget as Node | null;
            if (rel && e.currentTarget.contains(rel)) return;
            if (newGroupDropActive) setNewGroupDropActive(false);
          }}
          onDrop={(e) => {
            setNewGroupDropActive(false);
            const payload = readTabDropPayload(e);
            if (!payload) return;
            e.preventDefault();
            e.stopPropagation();
            clearActiveInternalDrag();
            c.handleDropItems(payload);
          }}
          className={`rounded-xl border border-dashed px-3 py-2 text-center text-[11px] font-medium transition-colors ${
            newGroupDropActive ? 'ring-2 ring-[var(--accent)]' : ''
          }`}
          style={{
            background: newGroupDropActive ? 'var(--soft)' : 'var(--bg)',
            borderColor: newGroupDropActive ? 'var(--accent)' : 'var(--line)',
            color: newGroupDropActive ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          {c.prefs.stashMode === 'hibernate' ? c.copy.dropNewGroupHibernateHint : c.copy.dropNewGroupHint}
        </div>

        {c.filteredGroups.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
            <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
              {c.copy.stashedGroupsHeader(c.filteredGroups.length)}
            </span>
            {!c.hasSearchQuery && (
              <button
                type="button"
                data-testid="stash-toggle-all-groups-btn"
                onClick={handleToggleAllGroupsCollapsed}
                className="text-[10.5px] font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                {c.areAllFilteredGroupsCollapsed ? c.copy.expandAllGroups : c.copy.collapseAllGroups}
              </button>
            )}
          </div>
        )}

        {c.loadingData && c.groups.length === 0 ? (
          <div
            className="flex items-center justify-center gap-2 py-8 text-[12px]"
            style={{ color: 'var(--muted)' }}
          >
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{c.copy.loadingLabel}</span>
          </div>
        ) : c.filteredGroups.length === 0 ? (
          <div
            data-testid="stash-empty-state"
            className="rounded-xl border p-5 text-center space-y-1.5"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <FolderOpen className="mx-auto h-6 w-6 opacity-70" style={{ color: 'var(--muted)' }} />
            <div className="text-[12.5px] font-semibold">
              {c.searchQuery.trim() ? c.copy.emptySearchTitle : c.copy.emptyTitle}
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
              {c.searchQuery.trim() ? c.copy.emptySearchHint : c.copy.emptyHint}
            </p>
          </div>
        ) : (
          c.filteredGroups.map((group) => (
            <StashGroupCard
              key={group.id}
              group={group}
              lang={lang}
              copy={c.copy}
              isGroupExpanded={c.hasSearchQuery || !c.collapsedGroups[group.id]}
              multiSelectMode={c.multiSelectMode}
              groupSelectedIds={c.selectedGroupItems[group.id] ?? []}
              onToggleExpand={() =>
                c.setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
              }
              onRestoreGroup={() => c.handleRestoreGroup(group.id)}
              onToggleLock={() => c.handleToggleLock(group.id)}
              onCommitRename={(name) => c.handleCommitRename(group.id, name)}
              onDeleteGroup={() => c.handleDeleteGroup(group.id)}
              onToggleItemSelect={(itemId) =>
                c.setSelectedGroupItems((prev) => {
                  const cur = prev[group.id] ?? [];
                  const next = cur.includes(itemId)
                    ? cur.filter((id) => id !== itemId)
                    : [...cur, itemId];
                  if (next.length === 0) {
                    const rest = { ...prev };
                    delete rest[group.id];
                    return rest;
                  }
                  return { ...prev, [group.id]: next };
                })
              }
              onSelectAllGroupItems={() =>
                c.setSelectedGroupItems((prev) => ({
                  ...prev,
                  [group.id]: group.tabs.map((t) => t.id),
                }))
              }
              onClearGroupSelection={() => c.handleClearGroupSelection(group.id)}
              onRestoreSelectedItems={() => c.handleRestoreSelectedItems(group.id)}
              onRestoreItem={(itemId) => c.handleRestoreItem(group.id, itemId)}
              onBookmarkItem={c.setBookmarkTarget}
              onDeleteItem={(itemId) => c.handleDeleteItem(group.id, itemId)}
              onDropItemsIntoGroup={(groupId, payload) => c.handleDropItems(payload, groupId)}
              onConvertToCold={() =>
                void c.runGroupAction(async () => {
                  const res = await convertHibernatedGroupToColdStash(group.id);
                  c.setGroups(res.groups);
                  c.setStatusMessage(
                    lang === 'zh'
                      ? `已转冷收纳（关闭 ${res.closedCount} 个真实休眠标签并保留分组记录）`
                      : `Converted to cold stash (closed ${res.closedCount} live tab(s), kept saved links)`
                  );
                  void c.loadOpenTabs();
                })
              }
              flashKind={flashState?.id === group.id ? flashState.kind : null}
              showSecondsOnDate={!group.name && minuteCollisionKeys.has(formatStashGroupDate(group.createdAt, lang))}
            />
          ))
        )}
      </div>

      {c.importOpen && (
        <StashImportModal
          lang={lang}
          copy={c.copy}
          onClose={() => c.setImportOpen(false)}
          onSubmitImport={c.handleSubmitImport}
        />
      )}

      <BookmarkSavePopover
        lang={lang}
        open={c.bookmarkTarget !== null}
        target={c.bookmarkTarget}
        alreadyInLalyFavorites={c.bookmarkTargetAlreadyInLaly}
        onClose={() => c.setBookmarkTarget(null)}
        onSaveToLalyFavorite={onSaveToLalyFavorite}
        onSaved={(summary) =>
          c.setStatusMessage(
            summary.bookmarkCreated ? c.copy.bookmarkSavedNotice : c.copy.bookmarkAlreadyNotice
          )
        }
      />
    </div>
  );
};

export default TabStashView;
