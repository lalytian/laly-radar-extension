import React from 'react';
import { Loader2, X } from 'lucide-react';
import type { Lang } from '../../types/radar';
import {
  BookmarkDeleteConfirmModal,
  BookmarkFormModal,
  BookmarkPermissionCard,
} from './BookmarkModals';
import { BookmarkToolbar } from './BookmarkToolbar';
import { BookmarkOpenTabsDrawer } from './BookmarkOpenTabsDrawer';
import { BookmarkTreeNode } from './BookmarkTreeNode';
import { useBookmarksController } from './useBookmarksController';

export interface BookmarksViewProps {
  lang: Lang;
  isActive?: boolean;
  favoritedUrlSet?: Set<string>;
  onToggleLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
}

export function BookmarksView({
  lang,
  isActive = true,
  favoritedUrlSet,
  onToggleLalyFavorite,
}: BookmarksViewProps): React.JSX.Element | null {
  const c = useBookmarksController(lang, isActive);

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

  if (!c.permState.bookmarks) {
    if (!isActive) return null;
    return (
      <BookmarkPermissionCard
        copy={c.copy}
        grantBusy={c.grantBusy}
        permError={c.permError}
        onGrant={c.handleGrantPermissions}
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      <BookmarkToolbar
        copy={c.copy}
        tree={c.tree}
        pinnedItems={c.pinnedResolution.items}
        hasFaviconPermission={c.permState.favicon}
        selectedFolderIds={c.selectedFolderIds}
        searchQuery={c.searchQuery}
        onSearchChange={c.setSearchQuery}
        onTogglePin={c.handleTogglePin}
        onOpenCreateBookmark={() => c.openCreateBookmark()}
        onOpenCreateFolder={() => c.openCreateFolder()}
        onSelectAllFolders={c.handleSelectAllFolders}
        onToggleFolderFilter={c.handleToggleFolderFilter}
      />

      <BookmarkOpenTabsDrawer lang={lang} copy={c.copy} isActive={isActive} />

      {c.moveNotice && !c.actionError && (
        <div
          data-testid="bookmarks-move-notice"
          className="mx-2.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
        >
          <span className="min-w-0 flex-1">{c.moveNotice}</span>
          <button
            type="button"
            onClick={() => c.setMoveNotice('')}
            aria-label={c.copy.btnCancel}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {c.actionError && (
        <div
          data-testid="bookmarks-action-error"
          role="alert"
          className="mx-2.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
        >
          <span className="min-w-0 flex-1">{c.actionError}</span>
          <button
            type="button"
            onClick={() => c.setActionError('')}
            aria-label={c.copy.btnCancel}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Collapsible bookmarks tree */}
      <div className="flex-1 overflow-y-auto radar-scroll p-2.5 space-y-1">
        {c.loadingTree && c.tree.roots.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-8 text-[12px]" style={{ color: 'var(--muted)' }}>
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{c.copy.loadingLabel}</span>
          </div>
        ) : c.filteredRoots.length === 0 ? (
          <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
            {c.isSearching || c.selectedFolderIds !== null ? c.copy.emptySearch : c.copy.emptyTree}
          </div>
        ) : (
          c.filteredRoots.map((root) => (
            <div
              key={root.id}
              className="rounded-xl border p-1.5"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <BookmarkTreeNode
                node={root}
                depth={0}
                copy={c.copy}
                hasFaviconPermission={c.permState.favicon}
                isSearching={c.isSearching}
                searchExpandedSet={c.searchExpandedSet}
                collapsedSet={c.collapsedSet}
                pinnedSet={c.pinnedSet}
                draggedId={c.draggedId}
                dropTarget={c.dropTarget}
                favoritedUrlSet={favoritedUrlSet}
                onToggleLalyFavorite={onToggleLalyFavorite}
                onToggleCollapse={c.handleToggleCollapse}
                onTogglePin={c.handleTogglePin}
                onOpenCreateBookmark={c.openCreateBookmark}
                onOpenEditNode={c.openEditNode}
                onRequestDelete={(node) => void c.handleRequestDelete(node)}
                onRowDragStart={c.handleRowDragStart}
                onRowDragOver={c.handleRowDragOver}
                onRowDragLeave={c.handleRowDragLeave}
                onRowDragEnd={c.handleRowDragEnd}
                onRowDrop={(e, node, modifiable) => void c.handleRowDrop(e, node, modifiable)}
              />
            </div>
          ))
        )}
      </div>

      {c.formState && (
        <BookmarkFormModal
          copy={c.copy}
          formState={c.formState}
          formBusy={c.formBusy}
          formError={c.formError}
          creatableFolders={c.creatableFolders}
          onChange={c.setFormState}
          onClose={() => c.setFormState(null)}
          onSubmit={(e) => void c.handleFormSubmit(e)}
        />
      )}

      {c.deleteConfirm && (
        <BookmarkDeleteConfirmModal
          copy={c.copy}
          deleteConfirm={c.deleteConfirm}
          deleteBusy={c.deleteBusy}
          onClose={() => c.setDeleteConfirm(null)}
          onConfirm={() => void c.handleConfirmFolderDelete()}
        />
      )}
    </div>
  );
}

export default BookmarksView;
