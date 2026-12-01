import {
  BROWSER_TOOLS_OPTIONAL_PERMISSIONS,
  type BrowserToolsPermissionCheckResult,
} from './types';

export { BROWSER_TOOLS_OPTIONAL_PERMISSIONS };

export function hasBrowserToolsPermissionsApi(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.permissions?.contains === 'function' &&
    typeof chrome.permissions?.request === 'function'
  );
}

async function containsPermission(
  permissions: chrome.runtime.ManifestPermissions[]
): Promise<boolean> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.contains !== 'function') {
    return false;
  }
  try {
    return Boolean(await chrome.permissions.contains({ permissions }));
  } catch {
    return false;
  }
}

export async function hasTabsPermission(): Promise<boolean> {
  return containsPermission(['tabs']);
}

export async function hasTabGroupsPermission(): Promise<boolean> {
  return containsPermission(['tabGroups']);
}

export async function checkBrowserToolsPermissions(): Promise<BrowserToolsPermissionCheckResult> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.contains !== 'function') {
    return { tabs: false, tabGroups: false, granted: false };
  }
  const hasAll = await containsPermission([...BROWSER_TOOLS_OPTIONAL_PERMISSIONS]);
  if (hasAll) {
    return { tabs: true, tabGroups: true, granted: true };
  }
  const [tabs, tabGroups] = await Promise.all([
    containsPermission(['tabs']),
    containsPermission(['tabGroups']),
  ]);
  return { tabs, tabGroups, granted: tabs && tabGroups };
}

export async function requestBrowserToolsPermissions(): Promise<BrowserToolsPermissionCheckResult> {
  if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
    return { tabs: false, tabGroups: false, granted: false };
  }
  try {
    // Invoke chrome.permissions.request synchronously in the user-gesture call stack before any await.
    const accepted = Boolean(
      await chrome.permissions.request({
        permissions: [...BROWSER_TOOLS_OPTIONAL_PERMISSIONS],
      })
    );
    if (accepted) {
      return { tabs: true, tabGroups: true, granted: true };
    }
    return await checkBrowserToolsPermissions();
  } catch {
    return checkBrowserToolsPermissions();
  }
}

export function subscribeBrowserToolsPermissionChanges(onChange: () => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.permissions) {
    return () => {};
  }
  const matchesTarget = (perms?: chrome.permissions.Permissions): boolean => {
    const list = perms?.permissions;
    if (!Array.isArray(list) || list.length === 0) return true;
    return list.includes('tabs') || list.includes('tabGroups');
  };
  const handleAdded = (perms: chrome.permissions.Permissions) => {
    if (matchesTarget(perms)) onChange();
  };
  const handleRemoved = (perms: chrome.permissions.Permissions) => {
    if (matchesTarget(perms)) onChange();
  };
  chrome.permissions.onAdded?.addListener(handleAdded);
  chrome.permissions.onRemoved?.addListener(handleRemoved);
  return () => {
    chrome.permissions?.onAdded?.removeListener(handleAdded);
    chrome.permissions?.onRemoved?.removeListener(handleRemoved);
  };
}
