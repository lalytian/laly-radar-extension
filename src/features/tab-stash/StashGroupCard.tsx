import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Folder,
  FolderOpen,
  GripVertical,
  Lock,
  Pencil,
  Power,
  Snowflake,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { extractHostname } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import {
  clearActiveInternalDrag,
  getActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
  writeTabDragData,
  type TabDropItem,
  type TabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { formatStashGroupDate } from './stashApi';
import type { StashCopy } from './stashCopy';
import { StashTabFavicon } from './StashOpenTabsSection';
import type { StashGroup } from './types';

export interface StashGroupCardProps {
  group: StashGroup;
  lang: Lang;
  copy: StashCopy;
  isGroupExpanded: boolean;
  multiSelectMode: boolean;
  groupSelectedIds: string[];
  onToggleExpand: () => void;
  onRestoreGroup: () => void;
  onToggleLock: () => void;
  onCommitRename: (name: string) => void;
  onDeleteGroup: () => void;
  onToggleItemSelect: (itemId: string) => void;
  onSelectAllGroupItems: () => void;
  onClearGroupSelection: () => void;
  onRestoreSelectedItems: () => void;
  onRestoreItem: (itemId: string) => void;
  onBookmarkItem: (target: { title: string; url: string }) => void;
  onDeleteItem: (itemId: string) => void;
  onDropItemsIntoGroup?: (groupId: string, payload: TabDropPayload) => void;
  onConvertToCold?: () => void;
  flashKind?: 'created' | 'updated' | null;
  showSecondsOnDate?: boolean;
}

export const StashGroupCard: React.FC<StashGroupCardProps> = ({
  group,
  lang,
  copy,
  isGroupExpanded,
  multiSelectMode,
  groupSelectedIds,
  onToggleExpand,
  onRestoreGroup,
  onToggleLock,
  onCommitRename,
  onDeleteGroup,
  onToggleItemSelect,
  onSelectAllGroupItems,
  onClearGroupSelection,
  onRestoreSelectedItems,
  onRestoreItem,
  onBookmarkItem,
  onDeleteItem,
  onDropItemsIntoGroup,
  onConvertToCold,
  flashKind = null,
  showSecondsOnDate = false,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [dropActive, setDropActive] = useState(false);

  const selectedInGroupSet = new Set(groupSelectedIds);
  const allGroupSelected =
    group.tabs.length > 0 && group.tabs.every((t) => selectedInGroupSet.has(t.id));
  const secSuffix =
    !group.name && showSecondsOnDate && Number.isFinite(group.createdAt)
      ? `:${String(new Date(group.createdAt).getSeconds()).padStart(2, '0')}`
      : '';
  const displayName = group.name || `${formatStashGroupDate(group.createdAt, lang)}${secSuffix}`;

  const handleStartRename = () => {
    setIsRenaming(true);
    setRenameDraft(group.name || formatStashGroupDate(group.createdAt, lang));
  };

  const handleSubmitRename = () => {
    setIsRenaming(false);
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onCommitRename(trimmed);
    }
  };

  return (
    <section
      data-testid={`stash-group-${group.id}`}
      data-stash-flash={flashKind ?? undefined}
      onDragOver={(e) => {
        if (!onDropItemsIntoGroup || !hasTabOrUrlDragTypes(e)) return;
        const active = getActiveInternalDrag();
        if (
          active?.sourceKind === 'stashed_item' &&
          active.items.length > 0 &&
          active.items.every((it) => it.stashGroupId === group.id)
        ) {
          return;
        }
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = group.locked ? 'none' : 'copy';
        if (!dropActive) setDropActive(true);
      }}
      onDragLeave={(e) => {
        const rel = e.relatedTarget as Node | null;
        if (rel && e.currentTarget.contains(rel)) return;
        if (dropActive) setDropActive(false);
      }}
      onDrop={(e) => {
        if (!onDropItemsIntoGroup) return;
        setDropActive(false);
        const payload = readTabDropPayload(e);
        if (!payload) return;
        if (
          payload.sourceKind === 'stashed_item' &&
          payload.items.every((it) => it.stashGroupId === group.id)
        ) {
          clearActiveInternalDrag();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        clearActiveInternalDrag();
        onDropItemsIntoGroup(group.id, payload);
      }}
      className={`relative rounded-xl border overflow-hidden transition-colors ${
        flashKind ? 'laly-stash-card-flash' : ''
      } ${
        dropActive ? (group.locked ? 'ring-2 ring-[var(--danger-fg)]' : 'ring-2 ring-[var(--accent)]') : ''
      }`}
      style={{
        background: dropActive ? 'var(--soft)' : 'var(--paper)',
        borderColor: dropActive
          ? group.locked
            ? 'var(--danger-fg)'
            : 'var(--accent)'
          : flashKind
            ? 'var(--accent)'
            : 'var(--line)',
      }}
    >
      {dropActive && (
        <div
          className="px-2.5 py-1 text-[10.5px] font-semibold border-b"
          style={{
            background: group.locked ? 'var(--danger-bg)' : 'var(--soft)',
            borderColor: 'var(--line)',
            color: group.locked ? 'var(--danger-fg)' : 'var(--accent)',
          }}
        >
          {group.locked ? copy.dropLockedHint : copy.dropIntoGroupHint}
        </div>
      )}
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
                  handleSubmitRename();
                } else if (e.key === 'Escape') {
                  setIsRenaming(false);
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
              onClick={handleSubmitRename}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: 'var(--accent)' }}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid={`stash-group-rename-cancel-${group.id}`}
              title={copy.cancelRenameTitle}
              onClick={() => setIsRenaming(false)}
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
            onClick={onToggleExpand}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer hover:opacity-85"
          >
            {isGroupExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
            )}
            {isGroupExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            )}
            <span className="min-w-0 truncate text-[12px] font-semibold" title={displayName}>
              {displayName}
            </span>
            <span
              data-testid={`stash-group-count-${group.id}`}
              className="laly-badge laly-badge-muted tabular-nums shrink-0"
            >
              {copy.tabUnit(group.tabs.length)}
            </span>
            {group.hibernated && (
              <span
                data-testid={`stash-group-hibernated-badge-${group.id}`}
                className="laly-badge laly-badge-blue shrink-0"
              >
                <Snowflake className="h-2.5 w-2.5" />
                <span>{copy.hibernatedBadge}</span>
              </span>
            )}
            {flashKind && (
              <span
                data-testid={`stash-group-flash-badge-${group.id}`}
                className="laly-badge laly-badge-accent shrink-0"
              >
                {flashKind === 'created' ? copy.newGroupBadge : copy.updatedGroupBadge}
              </span>
            )}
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
              onClick={onRestoreGroup}
              className="inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10.5px] font-semibold whitespace-nowrap cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <FolderOpen className="h-3 w-3 shrink-0" />
              <span>{lang === 'zh' ? '打开整组' : 'Open'}</span>
            </button>

            {group.hibernated && onConvertToCold && (
              <button
                type="button"
                data-testid={`stash-group-cold-${group.id}`}
                title={
                  lang === 'zh'
                    ? '转冷收纳（关闭休眠真实标签，释放标签栏但保留链接记录）'
                    : 'Convert to cold stash (close live tabs, keep saved links)'
                }
                onClick={onConvertToCold}
                className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
                style={{ color: 'var(--muted)' }}
              >
                <Power className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              data-testid={`stash-group-lock-${group.id}`}
              title={group.locked ? copy.unlockGroupTitle : copy.lockGroupTitle}
              onClick={onToggleLock}
              className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: group.locked ? 'var(--warn-fg)' : 'var(--muted)' }}
            >
              {group.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              data-testid={`stash-group-rename-${group.id}`}
              title={copy.renameGroupTitle}
              onClick={handleStartRename}
              className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: 'var(--muted)' }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              data-testid={`stash-group-delete-${group.id}`}
              disabled={group.locked}
              title={group.locked ? copy.deleteGroupLockedTitle : copy.deleteGroupTitle}
              onClick={onDeleteGroup}
              className="inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)] disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ color: 'var(--danger-fg)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Group Multi-Select Batch Action Bar & Items */}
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
                  onClick={allGroupSelected ? onClearGroupSelection : onSelectAllGroupItems}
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
                  onClick={onClearGroupSelection}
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
                onClick={onRestoreSelectedItems}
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
              const handleItemDragStart = (e: React.DragEvent<HTMLElement>) => {
                const batch =
                  multiSelectMode && selectedInGroupSet.has(item.id)
                    ? group.tabs.filter((t) => selectedInGroupSet.has(t.id))
                    : [item];
                const items: TabDropItem[] = batch.map((t) => ({
                  url: t.url,
                  title: t.title,
                  favIconUrl: t.favIconUrl,
                  tabId: t.liveTabId,
                  source: 'stashed_item',
                  stashGroupId: group.id,
                  stashItemId: t.id,
                }));
                writeTabDragData(e, items, 'stashed_item');
              };
              return (
                <div
                  key={item.id}
                  data-testid={`stash-item-${item.id}`}
                  draggable
                  onDragStart={handleItemDragStart}
                  onDragEnd={() => clearActiveInternalDrag()}
                  className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-[var(--soft)]"
                >
                  <GripVertical
                    className="h-3 w-3 shrink-0 opacity-35 cursor-grab"
                    aria-hidden="true"
                  />
                  {multiSelectMode && (
                    <input
                      type="checkbox"
                      data-testid={`stash-item-checkbox-${item.id}`}
                      checked={checked}
                      aria-label={`${copy.selectItemAria}: ${item.title}`}
                      onChange={() => onToggleItemSelect(item.id)}
                      className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40]"
                    />
                  )}
                  <button
                    type="button"
                    data-testid={`stash-item-restore-${item.id}`}
                    onClick={() =>
                      multiSelectMode ? onToggleItemSelect(item.id) : onRestoreItem(item.id)
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    title={item.url}
                  >
                    <StashTabFavicon item={item} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="truncate text-[12px] font-medium leading-tight">
                          {item.title}
                        </span>
                        {item.hibernated && (
                          <Snowflake
                            className="h-2.5 w-2.5 shrink-0"
                            style={{ color: '#0284c7' }}
                            aria-label={copy.hibernatedBadge}
                          />
                        )}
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
                    onClick={() => onBookmarkItem({ title: item.title, url: item.url })}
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
                      onClick={() => onDeleteItem(item.id)}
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
};
