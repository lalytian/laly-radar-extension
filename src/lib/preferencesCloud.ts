import { storageGet, storageSet } from './cache';
import {
  checkBookmarkPermissions,
  requestBookmarksPermissions,
} from '../features/browser-bookmarks/bookmarksApi';
import {
  checkBrowserToolsPermissions,
  requestBrowserToolsPermissions,
} from '../features/browser-tools/permissions';
import {
  ACCOUNT_PREFERENCES_URL,
  USER_PREFS_STORAGE_KEY,
  mergeUserPreferences,
  sanitizeUserPreferences,
  type DeepPartialPreferences,
  type OptionalPermissionsMap,
  type UserPreferences,
} from './preferencesSchema';

export async function loadUserPreferences(): Promise<UserPreferences> {
  const stored = await storageGet<unknown>(USER_PREFS_STORAGE_KEY);
  return sanitizeUserPreferences(stored);
}

export async function saveUserPreferences(
  patch: DeepPartialPreferences
): Promise<UserPreferences> {
  const current = await loadUserPreferences();
  const next = mergeUserPreferences(current, patch);
  await storageSet(USER_PREFS_STORAGE_KEY, next);
  return next;
}

export async function syncPreferencesFromCloud(
  accessToken?: string
): Promise<{ prefs: UserPreferences; synced: boolean }> {
  const local = await loadUserPreferences();
  if (!accessToken) {
    return { prefs: local, synced: false };
  }
  try {
    const res = await fetch(ACCOUNT_PREFERENCES_URL, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!res.ok) {
      return { prefs: local, synced: false };
    }
    const json = (await res.json()) as unknown;
    const sanitized = sanitizeUserPreferences(json);
    await storageSet(USER_PREFS_STORAGE_KEY, sanitized);
    return { prefs: sanitized, synced: true };
  } catch {
    return { prefs: local, synced: false };
  }
}

export async function pushPreferencesToCloud(
  accessToken?: string,
  prefs?: UserPreferences
): Promise<boolean> {
  if (!accessToken) return false;
  const payload = prefs ?? (await loadUserPreferences());
  // Never touch portal sidebarMenu when syncing extension preferences.
  const domainSeparatedBody = {
    version: 2,
    updatedAt: payload.updatedAt || new Date().toISOString(),
    extension: {
      searchDepthFull: payload.searchDepthFull,
      channels: {
        hasCustomizedOrder: payload.channels.hasCustomizedOrder,
        enabledIds: payload.channels.enabledIds,
        dynamicEnabledIds: payload.channels.dynamicEnabledIds,
        updatedAt: payload.channels.updatedAt,
      },
      bookmarkSync: {
        cloudSyncEnabled: payload.bookmarkSync.cloudSyncEnabled,
        folders: payload.bookmarkSync.selectedFolderIds,
        overflowPolicy: payload.bookmarkSync.overflowPolicy,
        privacyFilter: payload.bookmarkSync.privacyFilter,
      },
      pet: {
        enabled: payload.pet.enabled,
        muted: payload.pet.muted,
        paused: payload.pet.paused,
        activity: payload.pet.activityLevel,
        theme: payload.pet.theme,
        accessory: payload.pet.accessory,
      },
    },
    notifications: {
      overrideEmail: payload.notifications.overrideEmail,
      emailDailyDigestOnly: payload.notifications.emailDailyDigestOnly,
      quietHours: payload.notifications.quietHours,
      channels: {
        web: payload.notifications.channels.web,
        extension: payload.notifications.channels.extension,
        email: payload.notifications.channels.email,
        telegram: payload.notifications.channels.telegram,
      },
      perChannelRules: payload.notifications.perChannelRules,
    },
  };
  try {
    const res = await fetch(ACCOUNT_PREFERENCES_URL, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify(domainSeparatedBody),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function checkNotificationsPermission(): Promise<boolean> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.contains !== 'function') {
    return false;
  }
  try {
    return Boolean(await chrome.permissions.contains({ permissions: ['notifications'] }));
  } catch {
    return false;
  }
}

export async function checkAllOptionalPermissions(): Promise<OptionalPermissionsMap> {
  const [bm, bt, notifications] = await Promise.all([
    checkBookmarkPermissions(),
    checkBrowserToolsPermissions(),
    checkNotificationsPermission(),
  ]);
  return {
    bookmarks: bm.bookmarks,
    favicon: bm.favicon,
    tabs: bt.tabs,
    tabGroups: bt.tabGroups,
    notifications,
  };
}

/**
 * Synchronously triggers `chrome.permissions.request(...)` on the user-gesture stack.
 */
export async function requestOptionalPermissionGroup(
  group: 'bookmarks' | 'tabs' | 'notifications'
): Promise<boolean> {
  if (group === 'bookmarks') {
    return requestBookmarksPermissions();
  }
  if (group === 'tabs') {
    const res = await requestBrowserToolsPermissions();
    return res.granted;
  }
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
    return false;
  }
  try {
    return Boolean(await chrome.permissions.request({ permissions: ['notifications'] }));
  } catch {
    return false;
  }
}

export async function revokeOptionalPermissionGroup(
  group: 'bookmarks' | 'tabs' | 'notifications'
): Promise<boolean> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.remove !== 'function') {
    return false;
  }
  const permissions: chrome.runtime.ManifestPermissions[] =
    group === 'bookmarks'
      ? ['bookmarks', 'favicon']
      : group === 'tabs'
        ? ['tabs', 'tabGroups']
        : ['notifications'];
  try {
    return Boolean(await chrome.permissions.remove({ permissions }));
  } catch {
    return false;
  }
}
