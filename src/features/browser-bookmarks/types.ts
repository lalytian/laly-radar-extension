export const BOOKMARKS_PERMISSION: chrome.runtime.ManifestPermissions = 'bookmarks';
export const FAVICON_PERMISSION: chrome.runtime.ManifestPermissions = 'favicon';

export const BOOKMARKS_OPTIONAL_PERMISSIONS: chrome.runtime.ManifestPermissions[] = [
  BOOKMARKS_PERMISSION,
  FAVICON_PERMISSION,
];

export type BookmarkFolderType = 'bookmarks-bar' | 'other' | 'mobile' | 'managed';

export interface BookmarkPermissionState {
  checked: boolean;
  bookmarks: boolean;
  favicon: boolean;
}

export interface BookmarkNode {
  id: string;
  parentId?: string;
  index?: number;
  title: string;
  url?: string;
  isFolder: boolean;
  children: BookmarkNode[];
  dateAdded?: number;
  dateGroupModified?: number;
  dateLastUsed?: number;
  folderType?: BookmarkFolderType;
  unmodifiable: boolean;
  depth: number;
  childCount: number;
  bookmarkCount: number;
}

export interface BookmarkFolderMeta {
  id: string;
  parentId?: string;
  title: string;
  depth: number;
  pathLabel: string;
  childCount: number;
  bookmarkCount: number;
  modifiable: boolean;
}

export interface NormalizedBookmarksTree {
  roots: BookmarkNode[];
  byId: Map<string, BookmarkNode>;
  flatBookmarks: BookmarkNode[];
  flatFolders: BookmarkNode[];
  folders: BookmarkFolderMeta[];
  totalBookmarks: number;
  totalFolders: number;
}

export interface BookmarkFilterOptions {
  query?: string;
  selectedFolderIds?: string[] | null;
}

export interface PinnedBookmarksResolution {
  items: BookmarkNode[];
  validIds: string[];
  staleIds: string[];
}

export interface CreateBookmarkInput {
  parentId?: string;
  title: string;
  url: string;
  index?: number;
}

export interface CreateFolderInput {
  parentId?: string;
  title: string;
  index?: number;
}

export interface UpdateBookmarkInput {
  title?: string;
  url?: string;
}

export type BookmarkDropPosition = 'before' | 'inside' | 'after';

export interface MoveBookmarkDestination {
  parentId: string;
  index?: number;
}

export interface DeleteBookmarkResult {
  deleted: boolean;
  requiresConfirmation: boolean;
  method?: 'remove' | 'removeTree';
  childCount?: number;
  bookmarkCount?: number;
  reason?: 'not_found' | 'unmodifiable';
}

export type NormalizedUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: 'empty' | 'invalid_scheme' | 'invalid_url' };

export type BookmarkModalMode =
  | 'create-bookmark'
  | 'create-folder'
  | 'edit-bookmark'
  | 'edit-folder';

export interface BookmarkFormState {
  mode: BookmarkModalMode;
  targetId?: string;
  parentId: string;
  title: string;
  url: string;
}

export interface FolderDeleteConfirmState {
  id: string;
  title: string;
  childCount: number;
  bookmarkCount: number;
}
