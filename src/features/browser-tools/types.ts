export const BROWSER_TOOLS_OPTIONAL_PERMISSIONS = ['tabs', 'tabGroups'] as const;

export type BrowserToolsPermission = (typeof BROWSER_TOOLS_OPTIONAL_PERMISSIONS)[number];

export interface BrowserToolsPermissionCheckResult {
  tabs: boolean;
  tabGroups: boolean;
  granted: boolean;
}

export interface BrowserToolsPermissionState extends BrowserToolsPermissionCheckResult {
  checked: boolean;
  error: string | null;
}

export type BrowserToolsFeatureFocus = 'stash' | 'freezer';

export type AutoFreezeMinutes = 0 | 5 | 15 | 30 | 60;

export interface TabFreezerPrefs {
  autoFreezeMinutes: AutoFreezeMinutes;
  lockedTabIds: number[];
  domainWhitelist: string[];
}

export type TabProtectionReason =
  | 'active'
  | 'pinned'
  | 'audible'
  | 'system'
  | 'locked'
  | 'whitelist'
  | null;

export interface EvaluatableTab {
  id?: number;
  active?: boolean;
  pinned?: boolean;
  audible?: boolean;
  url?: string;
  pendingUrl?: string;
}
