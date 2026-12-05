import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  Folder,
  GripVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { formatVendorInitial, openExternalUrl, safeUrl } from '../../lib/format';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import { buildBookmarkFaviconUrl, canModifyNode } from './bookmarksApi';
import type { BookmarksCopy } from './bookmarksCopy';
import type { BookmarkDropPosition, BookmarkNode } from './types';
import {
  CardTranslateButton,
  useCardTranslate,
} from '../translate/CardTranslateControl';

export interface BookmarkFaviconProps {
  title: string;
  url?: string;
  hasFaviconPermission: boolean;
  sizeClass?: string;
}

export const BookmarkFavicon: React.FC<BookmarkFaviconProps> = ({
  title,
  url,
  hasFaviconPermission,
  sizeClass = 'h-5 w-5',
}) => {
  const faviconUrl = useMemo(
    () => buildBookmarkFaviconUrl(url, hasFaviconPermission, 32),
    [url, hasFaviconPermission]
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [faviconUrl]);

  if (faviconUrl && !failed) {
    return (
      <img
        src={faviconUrl}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded border object-cover`}
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(url);
  const palette = getDeterministicBrandColor(host || title);
  const initial = formatVendorInitial(title || host);

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded border text-[10px] font-bold select-none`}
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

export interface BookmarkTreeNodeProps {
  node: BookmarkNode;
  depth: number;
  copy: BookmarksCopy;
  hasFaviconPermission: boolean;
  isSearching: boolean;
  searchExpandedSet: Set<string>;
  collapsedSet: Set<string>;
  pinnedSet: Set<string>;
  draggedId: string | null;
  dropTarget: { id: string; position: BookmarkDropPosition } | null;
  favoritedUrlSet?: Set<string>;
  onToggleLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
  onToggleCollapse: (folderId: string) => void;
  onTogglePin: (bookmarkId: string) => void;
  onOpenCreateBookmark: (parentId?: string) => void;
  onOpenEditNode: (node: BookmarkNode) => void;
  onRequestDelete: (node: BookmarkNode) => void;
  onRowDragStart: (e: React.DragEvent<HTMLElement>, node: BookmarkNode) => void;
  onRowDragOver: (e: React.DragEvent<HTMLElement>, node: BookmarkNode, modifiable: boolean) => void;
  onRowDragLeave: (e: React.DragEvent<HTMLElement>, nodeId: string) => void;
  onRowDragEnd: () => void;
  onRowDrop: (e: React.DragEvent<HTMLElement>, node: BookmarkNode, modifiable: boolean) => void;
}

export const BookmarkTreeNode: React.FC<BookmarkTreeNodeProps> = ({
  node,
  depth,
  copy,
  hasFaviconPermission,
  isSearching,
  searchExpandedSet,
  collapsedSet,
  pinnedSet,
  draggedId,
  dropTarget,
  favoritedUrlSet,
  onToggleLalyFavorite,
  onToggleCollapse,
  onTogglePin,
  onOpenCreateBookmark,
  onOpenEditNode,
  onRequestDelete,
  onRowDragStart,
  onRowDragOver,
  onRowDragLeave,
  onRowDragEnd,
  onRowDrop,
}) => {
  const indentPx = Math.min(depth, 5) * 12;
  const modifiable = canModifyNode(node);
  const activeDrop = dropTarget?.id === node.id ? dropTarget.position : null;
  const isDraggingSelf = draggedId === node.id;
  const bookmarkLang = copy.editLabel === '编辑' ? 'zh' : 'en';
  const bookmarkTr = useCardTranslate(
    node.isFolder ? [] : [{ id: 'title', text: node.title }],
    bookmarkLang
  );

  if (node.isFolder) {
    const isExpanded = isSearching ? searchExpandedSet.has(node.id) : !collapsedSet.has(node.id);
    return (
      <div data-testid={`bookmark-folder-${node.id}`}>
        <div
          data-testid={`bookmark-folder-row-${node.id}`}
          draggable={modifiable}
          data-draggable={modifiable ? 'true' : 'false'}
          data-drop-position={activeDrop ?? undefined}
          onDragStart={(e) => onRowDragStart(e, node)}
          onDragOver={(e) => onRowDragOver(e, node, modifiable)}
          onDragLeave={(e) => onRowDragLeave(e, node.id)}
          onDragEnd={onRowDragEnd}
          onDrop={(e) => onRowDrop(e, node, modifiable)}
          className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-1.5 transition-colors hover:bg-[var(--soft)] ${
            isDraggingSelf ? 'opacity-50' : ''
          } ${
            activeDrop === 'inside'
              ? 'ring-1 ring-[var(--accent)] bg-[var(--soft)]'
              : activeDrop === 'before'
                ? 'border-t-2 border-t-[var(--accent)]'
                : activeDrop === 'after'
                  ? 'border-b-2 border-b-[var(--accent)]'
                  : ''
          }`}
          style={{ paddingLeft: `${indentPx + 6}px` }}
        >
          {modifiable && (
            <span
              className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-0 group-hover:opacity-60 cursor-grab"
              title={copy.dragHandleLabel}
              aria-hidden="true"
            >
              <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
            </span>
          )}
          <button
            type="button"
            data-testid={`bookmark-folder-toggle-${node.id}`}
            onClick={() => onToggleCollapse(node.id)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
            aria-expanded={isExpanded}
          >
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                isExpanded ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--muted)' }}
            />
            <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
              {node.title}
            </span>
            <span
              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              {node.bookmarkCount}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
            {!node.unmodifiable && (
              <button
                type="button"
                data-testid={`bookmark-folder-add-${node.id}`}
                onClick={() => onOpenCreateBookmark(node.id)}
                title={copy.addInsideLabel}
                aria-label={copy.addInsideLabel}
                className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                style={{ color: 'var(--muted)' }}
              >
                <Plus className="h-3 w-3" />
              </button>
            )}
            {modifiable && (
              <>
                <button
                  type="button"
                  data-testid={`bookmark-folder-edit-${node.id}`}
                  onClick={() => onOpenEditNode(node)}
                  title={copy.editLabel}
                  aria-label={copy.editLabel}
                  className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
                  style={{ color: 'var(--muted)' }}
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  data-testid={`bookmark-folder-delete-${node.id}`}
                  onClick={() => onRequestDelete(node)}
                  title={copy.deleteLabel}
                  aria-label={copy.deleteLabel}
                  className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)]"
                  style={{ color: 'var(--danger-fg)' }}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        </div>

        {isExpanded && node.children.length > 0 && (
          <div className="space-y-0.5">
            {node.children.map((child) => (
              <BookmarkTreeNode
                key={child.id}
                node={child}
                depth={depth + 1}
                copy={copy}
                hasFaviconPermission={hasFaviconPermission}
                isSearching={isSearching}
                searchExpandedSet={searchExpandedSet}
                collapsedSet={collapsedSet}
                pinnedSet={pinnedSet}
                draggedId={draggedId}
                dropTarget={dropTarget}
                favoritedUrlSet={favoritedUrlSet}
                onToggleLalyFavorite={onToggleLalyFavorite}
                onToggleCollapse={onToggleCollapse}
                onTogglePin={onTogglePin}
                onOpenCreateBookmark={onOpenCreateBookmark}
                onOpenEditNode={onOpenEditNode}
                onRequestDelete={onRequestDelete}
                onRowDragStart={onRowDragStart}
                onRowDragOver={onRowDragOver}
                onRowDragLeave={onRowDragLeave}
                onRowDragEnd={onRowDragEnd}
                onRowDrop={onRowDrop}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isPinned = pinnedSet.has(node.id);
  const host = extractHostname(node.url);

  return (
    <div
      data-testid={`bookmark-item-${node.id}`}
      draggable={modifiable}
      data-draggable={modifiable ? 'true' : 'false'}
      data-drop-position={activeDrop ?? undefined}
      onDragStart={(e) => onRowDragStart(e, node)}
      onDragOver={(e) => onRowDragOver(e, node, modifiable)}
      onDragLeave={(e) => onRowDragLeave(e, node.id)}
      onDragEnd={onRowDragEnd}
      onDrop={(e) => onRowDrop(e, node, modifiable)}
      className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-1.5 transition-colors hover:bg-[var(--soft)] ${
        isDraggingSelf ? 'opacity-50' : ''
      } ${
        activeDrop === 'before'
          ? 'border-t-2 border-t-[var(--accent)]'
          : activeDrop === 'after'
            ? 'border-b-2 border-b-[var(--accent)]'
            : ''
      }`}
      style={{ paddingLeft: `${indentPx + 12}px` }}
    >
      {modifiable && (
        <span
          className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-0 group-hover:opacity-60 cursor-grab"
          title={copy.dragHandleLabel}
          aria-hidden="true"
        >
          <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
        </span>
      )}
      <a
        href={safeUrl(node.url) || '#'}
        onClick={(e) => {
          e.preventDefault();
          openExternalUrl(node.url);
        }}
        title={node.url ? `${node.title}\n${node.url}` : node.title}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <BookmarkFavicon
          title={node.title}
          url={node.url}
          hasFaviconPermission={hasFaviconPermission}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12px] font-medium group-hover:underline">
            {node.title}
          </div>
          {bookmarkTr.active && bookmarkTr.translated.title && (
            <div
              data-testid={`bookmark-translated-${node.id}`}
              className="truncate text-[11px]"
              style={{ color: 'var(--accent)' }}
            >
              {bookmarkTr.translated.title}
            </div>
          )}
          {bookmarkTr.errorMessage && (
            <div className="truncate text-[10px]" style={{ color: 'var(--warn-fg)' }}>
              {bookmarkTr.errorMessage}
            </div>
          )}
          {host && (
            <div className="truncate text-[10px]" style={{ color: 'var(--muted)' }}>
              {host}
            </div>
          )}
        </div>
        <ExternalLink
          className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-75"
          style={{ color: 'var(--accent)' }}
        />
      </a>

      <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
        {node.title && node.title.trim().length >= 2 && (
          <CardTranslateButton
            lang={bookmarkLang}
            active={bookmarkTr.active}
            loading={bookmarkTr.loading}
            testId={`bookmark-translate-${node.id}`}
            onClick={(e) => {
              e.stopPropagation();
              void bookmarkTr.toggle();
            }}
          />
        )}
        {onToggleLalyFavorite && node.url && (() => {
          const matchKey = normalizeUrlForBookmarkMatch(node.url);
          const isLalyFav = Boolean(matchKey && favoritedUrlSet?.has(matchKey));
          return (
            <button
              type="button"
              data-testid={`bookmark-laly-fav-${node.id}`}
              onClick={() => void onToggleLalyFavorite({ title: node.title || node.url!, url: node.url! })}
              title={isLalyFav ? copy.lalyFavRemoveLabel : copy.lalyFavAddLabel}
              aria-label={isLalyFav ? copy.lalyFavRemoveLabel : copy.lalyFavAddLabel}
              className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
              style={{ color: isLalyFav ? '#d97706' : 'var(--muted)' }}
            >
              <Star className={`h-3 w-3 ${isLalyFav ? 'fill-current' : ''}`} />
            </button>
          );
        })()}
        <button
          type="button"
          data-testid={isPinned ? `bookmark-unpin-${node.id}` : `bookmark-pin-${node.id}`}
          onClick={() => onTogglePin(node.id)}
          title={isPinned ? copy.unpinLabel : copy.pinLabel}
          aria-label={isPinned ? copy.unpinLabel : copy.pinLabel}
          className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
          style={{ color: isPinned ? '#d97706' : 'var(--muted)' }}
        >
          {isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
        </button>
        {modifiable && (
          <>
            <button
              type="button"
              data-testid={`bookmark-edit-${node.id}`}
              onClick={() => onOpenEditNode(node)}
              title={copy.editLabel}
              aria-label={copy.editLabel}
              className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--bg)]"
              style={{ color: 'var(--muted)' }}
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-testid={`bookmark-delete-${node.id}`}
              onClick={() => onRequestDelete(node)}
              title={copy.deleteLabel}
              aria-label={copy.deleteLabel}
              className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--danger-bg)]"
              style={{ color: 'var(--danger-fg)' }}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
