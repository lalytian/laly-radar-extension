export interface StashedTabItem {
  id: string;
  url: string;
  title: string;
  favIconUrl?: string;
  stashedAt: number;
  liveTabId?: number;
  hibernated?: boolean;
}

export interface OpenStashableTab {
  id: number;
  windowId?: number;
  url: string;
  title: string;
  favIconUrl?: string;
  active: boolean;
}

export interface StashGroup {
  id: string;
  name: string;
  createdAt: number;
  locked: boolean;
  tabs: StashedTabItem[];
  chromeGroupId?: number;
  hibernated?: boolean;
}

export type StashActionMode = 'close' | 'hibernate';

export interface TabStashPrefs {
  removeOnRestore: boolean;
  dedupeOnStash: boolean;
  stashMode: StashActionMode;
}

export type StashMode = 'all' | 'others';

export type StashStorageErrorCode = 'quota_exceeded' | 'storage_error';

export interface StashTabsResult {
  group: StashGroup | null;
  stashedCount: number;
  skippedRestrictedCount: number;
  skippedPinnedCount: number;
  skippedDuplicateCount: number;
  closedCount: number;
  createdSafetyTab: boolean;
  hibernatedCount?: number;
  chromeGroupId?: number;
}

export interface RestoreResult {
  restoredCount: number;
  keptInStash: boolean;
  groups: StashGroup[];
}

export interface RestoreAllStashResult {
  groups: StashGroup[];
  restoredCount: number;
  failedCount: number;
  keptLockedGroups: number;
  keptInStash: boolean;
}

export interface StashMutationResult {
  deleted: boolean;
  reason?: 'locked' | 'not_found';
  groups: StashGroup[];
}

export type StashImportErrorCode =
  | 'empty_input'
  | 'invalid_json'
  | 'invalid_schema'
  | 'no_valid_items';

export interface StashImportParseSuccess {
  ok: true;
  newGroups: StashGroup[];
  addedTabs: number;
  skippedDuplicates: number;
  skippedInvalid: number;
}

export interface StashImportError {
  ok: false;
  errorCode: StashImportErrorCode;
  messageZh: string;
  messageEn: string;
}

export type StashImportParseResult = StashImportParseSuccess | StashImportError;

export interface ImportStashSuccess {
  ok: true;
  addedGroups: number;
  addedTabs: number;
  skippedDuplicates: number;
  skippedInvalid: number;
  groups: StashGroup[];
}

export type ImportStashResult = ImportStashSuccess | StashImportError;
