import type {
  AutoFreezeMinutes,
  TabFreezerPrefs,
  TabProtectionReason,
} from '../browser-tools/types';

export type { AutoFreezeMinutes, TabFreezerPrefs, TabProtectionReason };

export type FreezerScope = 'current' | 'all';

export type TabGroupColor =
  | 'grey'
  | 'blue'
  | 'red'
  | 'yellow'
  | 'green'
  | 'pink'
  | 'purple'
  | 'cyan'
  | 'orange';

export interface TabGroupInfo {
  id: number;
  windowId: number;
  title: string;
  color: TabGroupColor;
  collapsed: boolean;
}

export interface TabFreezerTabItem {
  id: number;
  windowId?: number;
  groupId: number;
  index: number;
  title: string;
  url: string;
  hostname: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  discarded: boolean;
  locked: boolean;
  protectionReason: TabProtectionReason;
  canFreeze: boolean;
  lastActiveAt?: number;
}

export interface TabFreezerSummary {
  total: number;
  active: number;
  frozen: number;
  protectedCount: number;
  freezable: number;
}

export interface TabFreezerSnapshot {
  tabs: TabFreezerTabItem[];
  groups: TabGroupInfo[];
  activeTabHostname: string;
  summary: TabFreezerSummary;
}

export interface BatchTabOperationResult {
  attempted: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

export type WhitelistValidationError = 'empty' | 'invalid_domain';

export type NormalizeWhitelistResult =
  | { ok: true; domain: string }
  | { ok: false; error: WhitelistValidationError };

export type TabFreezerSweepSkippedReason =
  | 'no-permission'
  | 'disabled'
  | 'tabs-api-unavailable'
  | null;

export interface TabFreezerSweepResult {
  skipped: TabFreezerSweepSkippedReason;
  discardedTabIds: number[];
  failedTabIds: number[];
  seededCount: number;
  prunedCount: number;
}
