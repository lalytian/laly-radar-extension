import React, { useEffect, useState } from 'react';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import { Check, Filter, FolderPlus, Pin, Plus, Search, X } from 'lucide-react';
import { openExternalUrl } from '../../lib/format';
import type { BookmarksCopy } from './bookmarksCopy';
import { BookmarkFavicon } from './BookmarkTreeNode';
import type { BookmarkNode, NormalizedBookmarksTree } from './types';

export interface BookmarkToolbarProps {
  copy: BookmarksCopy;
  tree: NormalizedBookmarksTree;
  pinnedItems: BookmarkNode[];
  hasFaviconPermission: boolean;
  selectedFolderIds: string[] | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onTogglePin: (bookmarkId: string) => void;
  onOpenCreateBookmark: () => void;
  onOpenCreateFolder: () => void;
  onSelectAllFolders: () => void;
  onToggleFolderFilter: (folderId: string) => void;
}

export const BookmarkToolbar: React.FC<BookmarkToolbarProps> = ({
  copy,
  tree,
  pinnedItems,
  hasFaviconPermission,
  selectedFolderIds,
  searchQuery,
  onSearchChange,
  onTogglePin,
  onOpenCreateBookmark,
  onOpenCreateFolder,
  onSelectAllFolders,
  onToggleFolderFilter,
}) => {
  const [filterOpen, setFilterOpen] = useState(false);

  const { refs: filterRefs, floatingStyles: filterFloatingStyles } = useFloating({
    open: filterOpen,
    onOpenChange: setFilterOpen,
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      const floatingEl = filterRefs.floating.current;
      const refEl = filterRefs.reference.current as Node | null;
      if (floatingEl && target && floatingEl.contains(target)) return;
      if (refEl && target && refEl.contains(target)) return;
      setFilterOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen, filterRefs.floating, filterRefs.reference]);

  return (
    <>
      {/* Pinned frequent bookmarks quick strip */}
      <div
        data-testid="bookmarks-pinned-strip"
        className="shrink-0 border-b px-3 py-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
            <Pin className="h-3 w-3" style={{ color: '#d97706' }} />
            <span>{copy.pinnedTitle}</span>
            {pinnedItems.length > 0 && (
              <span className="tabular-nums opacity-75">({pinnedItems.length})</span>
            )}
          </div>
          <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {copy.statsSummary(tree.totalBookmarks, tree.totalFolders)}
          </span>
        </div>

        {pinnedItems.length === 0 ? (
          <p className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.pinnedEmpty}
          </p>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto radar-scroll-x pb-0.5">
            {pinnedItems.map((item) => (
              <div
                key={item.id}
                data-testid={`bookmark-pinned-item-${item.id}`}
                className="inline-flex max-w-[160px] shrink-0 items-center gap-1 rounded-full border pl-1.5 pr-1 py-0.5 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => openExternalUrl(item.url)}
                  title={item.url ? `${item.title}\n${item.url}` : item.title}
                  className="flex min-w-0 items-center gap-1 cursor-pointer hover:underline"
                >
                  <BookmarkFavicon
                    title={item.title}
                    url={item.url}
                    hasFaviconPermission={hasFaviconPermission}
                    sizeClass="h-4 w-4"
                  />
                  <span className="truncate font-medium">{item.title}</span>
                </button>
                <button
                  type="button"
                  data-testid={`bookmark-pinned-unpin-${item.id}`}
                  onClick={() => onTogglePin(item.id)}
                  title={copy.unpinLabel}
                  aria-label={copy.unpinLabel}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full cursor-pointer hover:bg-[var(--soft)]"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action toolbar & search */}
      <div
        className="shrink-0 border-b px-3 py-2 space-y-2"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="bookmarks-new-bookmark-btn"
            onClick={onOpenCreateBookmark}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <Plus className="h-3 w-3" />
            <span>{copy.newBookmarkBtn}</span>
          </button>

          <button
            type="button"
            data-testid="bookmarks-new-folder-btn"
            onClick={onOpenCreateFolder}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--soft)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <FolderPlus className="h-3 w-3" style={{ color: 'var(--accent)' }} />
            <span>{copy.newFolderBtn}</span>
          </button>

          <div className="ml-auto">
            <button
              ref={filterRefs.setReference}
              type="button"
              data-testid="bookmarks-folder-filter-btn"
              onClick={() => setFilterOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                selectedFolderIds !== null ? 'font-semibold' : ''
              }`}
              style={{
                background: selectedFolderIds !== null ? 'var(--soft)' : 'var(--paper)',
                borderColor: selectedFolderIds !== null ? 'var(--accent)' : 'var(--line)',
                color: selectedFolderIds !== null ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <Filter className="h-3 w-3" />
              <span>{copy.filterBtn}</span>
              {selectedFolderIds !== null && (
                <span className="tabular-nums">({selectedFolderIds.length})</span>
              )}
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            data-testid="bookmarks-search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="h-7 w-full rounded-md border pl-7 pr-6 text-[11.5px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          {searchQuery && (
            <button
              type="button"
              data-testid="bookmarks-search-clear"
              onClick={() => onSearchChange('')}
              aria-label={copy.clearSearchLabel}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Folder filter floating popover */}
      {filterOpen && (
        <div
          ref={filterRefs.setFloating}
          style={{
            ...filterFloatingStyles,
            zIndex: 45,
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
          data-testid="bookmarks-folder-filter-popover"
          className="w-64 rounded-xl border p-2 shadow-lg"
          role="region"
          aria-label={copy.filterBtn}
        >
          <div
            className="rounded-lg p-1"
            style={{ background: 'var(--paper)', color: 'var(--ink)' }}
          >
            <button
              type="button"
              data-testid="bookmarks-filter-all-btn"
              onClick={onSelectAllFolders}
              className="mb-1.5 flex w-full items-center justify-between rounded-md border px-2 py-1 text-[11.5px] font-semibold cursor-pointer"
              style={{
                background: selectedFolderIds === null ? 'var(--soft)' : 'var(--bg)',
                borderColor: selectedFolderIds === null ? 'var(--accent)' : 'var(--line)',
                color: selectedFolderIds === null ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <span>{copy.filterAllBtn}</span>
              {selectedFolderIds === null && <Check className="h-3.5 w-3.5" />}
            </button>

            <div className="max-h-56 space-y-0.5 overflow-y-auto radar-scroll pr-0.5">
              {tree.folders.length === 0 ? (
                <div className="p-2 text-center text-[11px]" style={{ color: 'var(--muted)' }}>
                  {copy.filterEmptyFolders}
                </div>
              ) : (
                tree.folders.map((folder) => {
                  const checked =
                    selectedFolderIds !== null && selectedFolderIds.includes(folder.id);
                  return (
                    <label
                      key={folder.id}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11.5px] cursor-pointer hover:bg-[var(--soft)]"
                      style={{ paddingLeft: `${Math.min(folder.depth, 4) * 10 + 6}px` }}
                    >
                      <input
                        type="checkbox"
                        data-testid={`bookmarks-filter-folder-${folder.id}`}
                        checked={checked}
                        onChange={() => onToggleFolderFilter(folder.id)}
                        className="h-3.5 w-3.5 shrink-0 accent-[#285a40]"
                      />
                      <span className="min-w-0 flex-1 truncate">{folder.title}</span>
                      <span className="shrink-0 text-[10px] tabular-nums" style={{ color: 'var(--muted)' }}>
                        {folder.bookmarkCount}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
