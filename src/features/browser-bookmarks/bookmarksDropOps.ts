import {
  resolveLiveTabsForDrop,
  type TabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { canModifyNode, createBookmark } from './bookmarksApi';
import type { BookmarkDropPosition, BookmarkNode, NormalizedBookmarksTree } from './types';

export interface BookmarkDropDestination {
  parentId: string;
  index?: number;
}

export interface BookmarkDropResult {
  created: number;
  failed: number;
  targetFolderId: string;
}

/** Resolve target parent folder and optional insertion index when external tabs/links drop on a bookmark node. */
export function resolveExternalDropDestination(
  tree: NormalizedBookmarksTree,
  targetNode: BookmarkNode,
  position: BookmarkDropPosition
): BookmarkDropDestination | null {
  if (position === 'inside' && targetNode.isFolder && !targetNode.unmodifiable) {
    return { parentId: targetNode.id };
  }

  if (targetNode.parentId) {
    const parent = tree.byId.get(targetNode.parentId);
    if (parent && !parent.unmodifiable && canModifyNode(targetNode)) {
      const idx = parent.children.findIndex((child) => child.id === targetNode.id);
      const baseIndex = idx >= 0 ? idx : (targetNode.index ?? 0);
      return {
        parentId: parent.id,
        index: Math.max(0, position === 'before' ? baseIndex : baseIndex + 1),
      };
    }
  }

  if (targetNode.isFolder && !targetNode.unmodifiable) {
    return { parentId: targetNode.id };
  }
  return null;
}

/** Resolve default fallback folder when dropping onto the Bookmarks quick slot or root panel. */
export function pickDefaultBookmarkFolderId(
  tree: NormalizedBookmarksTree,
  selectedFolderIds: string[] | null
): string | null {
  if (Array.isArray(selectedFolderIds) && selectedFolderIds.length > 0) {
    const picked = selectedFolderIds.find((id) => {
      const node = tree.byId.get(id);
      return Boolean(node && node.isFolder && !node.unmodifiable);
    });
    if (picked) return picked;
  }
  const preferredRoot =
    tree.roots.find((r) => r.isFolder && !r.unmodifiable && r.folderType === 'bookmarks-bar') ??
    tree.roots.find((r) => r.isFolder && !r.unmodifiable);
  if (preferredRoot) return preferredRoot.id;
  const preferred = tree.folders.find((f) => f.modifiable && f.id !== '0');
  return preferred?.id ?? null;
}

/** Create native Chrome bookmarks sequentially from dropped tabs, stashed items, or external links. */
export async function createBookmarksFromDrop(
  payload: TabDropPayload,
  destination: BookmarkDropDestination
): Promise<BookmarkDropResult> {
  const resolved = await resolveLiveTabsForDrop(payload.items);
  let created = 0;
  let failed = 0;

  for (const item of resolved) {
    try {
      await createBookmark({
        parentId: destination.parentId,
        title: item.title,
        url: item.url,
        ...(typeof destination.index === 'number' ? { index: destination.index + created } : {}),
      });
      created += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    created,
    failed,
    targetFolderId: destination.parentId,
  };
}
