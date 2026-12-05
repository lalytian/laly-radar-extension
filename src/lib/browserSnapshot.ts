import { storageGet, storageSet } from './cache';
import {
  checkAllOptionalPermissions,
  saveUserPreferences,
  type OverflowPolicy,
  type UserPreferences,
} from './preferences';
import { sanitizeSnapshotUrl } from './privacySanitizer';
import { fetchBookmarksTree } from '../features/browser-bookmarks/bookmarksApi';
import { loadStashGroups } from '../features/tab-stash/storage';

export const ACCOUNT_SNAPSHOTS_BASE = 'https://lalyvip.com/account/api/me/bookmarks/snapshot';
export const ACCOUNT_DEVICES_BASE = 'https://lalyvip.com/account/api/me/devices';
export const ACCOUNT_TELEGRAM_BIND_API = 'https://lalyvip.com/account/api/me/telegram/bind';
export const ACCOUNT_TELEGRAM_API = 'https://lalyvip.com/account/api/me/telegram';
export const DEVICE_ID_STORAGE_KEY = 'laly_radar_device_id_v1';
export const LAST_SNAPSHOT_SYNC_KEY = 'laly_radar_last_snapshot_sync_v1';

export const BROWSER_SNAPSHOT_VERSION = 2;

const MAX_SNAPSHOT_ITEMS = 2000;

export interface SnapshotBookmarkItem {
  id: string;
  title: string;
  url: string;
  addedAt?: string;
  updatedAtTs: number;
}

export interface SnapshotFolder {
  id: string;
  title: string;
  kind: 'bookmark_folder' | 'stash_group';
  count: number;
  items: SnapshotBookmarkItem[];
}

export interface CollectedBrowserSnapshot {
  version: typeof BROWSER_SNAPSHOT_VERSION;
  totalCount: number;
  filteredCount: number;
  overflowTrimmedCount: number;
  folders: SnapshotFolder[];
}

export interface BridgeTabStashPayload {
  version: 2;
  totalCount: number;
  filteredCount: number;
  folders: Array<{
    id: string;
    title: string;
    kind: 'bookmark_folder' | 'stash_group';
    count: number;
    items: Array<{
      id: string;
      title: string;
      url: string;
      addedAt?: string;
    }>;
  }>;
}

export interface CollectSnapshotOptions {
  includeBookmarks: boolean;
  includeTabStash: boolean;
  selectedFolderIds?: string[];
  overflowPolicy?: OverflowPolicy;
  skipPrivateNetworks?: boolean;
  stripSensitiveQuery?: boolean;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await storageGet<string>(DEVICE_ID_STORAGE_KEY);
  if (typeof existing === 'string' && existing.trim().length >= 8) {
    return existing.trim();
  }
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dev_${crypto.randomUUID()}`
      : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  await storageSet(DEVICE_ID_STORAGE_KEY, generated);
  return generated;
}

export async function collectLocalBrowserSnapshot(
  opts: CollectSnapshotOptions
): Promise<CollectedBrowserSnapshot> {
  const perms = await checkAllOptionalPermissions();
  const skipPrivateNetworks = opts.skipPrivateNetworks ?? true;
  const stripSensitiveQuery = opts.stripSensitiveQuery ?? true;
  const selectedSet =
    Array.isArray(opts.selectedFolderIds) && opts.selectedFolderIds.length > 0
      ? new Set(opts.selectedFolderIds.map(String))
      : null;

  const folders: SnapshotFolder[] = [];
  let filteredCount = 0;

  if (opts.includeBookmarks && perms.bookmarks) {
    const tree = await fetchBookmarksTree();
    const byFolderId = new Map<string, SnapshotBookmarkItem[]>();

    for (const node of tree.flatBookmarks) {
      if (!node.url) continue;
      const folderId = node.parentId || '1';
      if (selectedSet && !selectedSet.has(folderId)) {
        continue;
      }
      const sanitized = sanitizeSnapshotUrl(node.url, {
        skipPrivateNetworks,
        stripSensitiveQuery,
      });
      if (!sanitized) {
        filteredCount += 1;
        continue;
      }
      const list = byFolderId.get(folderId) ?? [];
      const ts = node.dateLastUsed ?? node.dateAdded ?? 0;
      list.push({
        id: node.id,
        title: node.title || sanitized,
        url: sanitized,
        addedAt: node.dateAdded ? new Date(node.dateAdded).toISOString() : undefined,
        updatedAtTs: ts,
      });
      byFolderId.set(folderId, list);
    }

    for (const meta of tree.folders) {
      const items = byFolderId.get(meta.id);
      if (!items || items.length === 0) continue;
      folders.push({
        id: meta.id,
        title: meta.title || meta.pathLabel,
        kind: 'bookmark_folder',
        count: items.length,
        items,
      });
    }
  }

  if (opts.includeTabStash) {
    const groups = await loadStashGroups();
    for (const grp of groups) {
      const items: SnapshotBookmarkItem[] = [];
      for (const tab of grp.tabs) {
        const sanitized = sanitizeSnapshotUrl(tab.url, {
          skipPrivateNetworks,
          stripSensitiveQuery,
        });
        if (!sanitized) {
          filteredCount += 1;
          continue;
        }
        items.push({
          id: tab.id,
          title: tab.title || sanitized,
          url: sanitized,
          addedAt: tab.stashedAt ? new Date(tab.stashedAt).toISOString() : undefined,
          updatedAtTs: tab.stashedAt || grp.createdAt || 0,
        });
      }
      if (items.length > 0) {
        folders.push({
          id: `stash:${grp.id}`,
          title: grp.name,
          kind: 'stash_group',
          count: items.length,
          items,
        });
      }
    }
  }

  let totalCount = folders.reduce((sum, f) => sum + f.items.length, 0);
  let overflowTrimmedCount = 0;

  if (totalCount > MAX_SNAPSHOT_ITEMS && opts.overflowPolicy !== 'folder_only') {
    const allTagged: Array<{ folderIdx: number; item: SnapshotBookmarkItem }> = [];
    folders.forEach((f, folderIdx) => {
      f.items.forEach((item) => allTagged.push({ folderIdx, item }));
    });
    allTagged.sort((a, b) => b.item.updatedAtTs - a.item.updatedAtTs);
    const kept = allTagged.slice(0, MAX_SNAPSHOT_ITEMS);
    overflowTrimmedCount = allTagged.length - kept.length;

    const keptByFolder = new Map<number, SnapshotBookmarkItem[]>();
    for (const entry of kept) {
      const list = keptByFolder.get(entry.folderIdx) ?? [];
      list.push(entry.item);
      keptByFolder.set(entry.folderIdx, list);
    }

    const trimmedFolders: SnapshotFolder[] = [];
    folders.forEach((f, idx) => {
      const list = keptByFolder.get(idx);
      if (list && list.length > 0) {
        trimmedFolders.push({ ...f, count: list.length, items: list });
      }
    });
    folders.length = 0;
    folders.push(...trimmedFolders);
    totalCount = kept.length;
  }

  return {
    version: BROWSER_SNAPSHOT_VERSION,
    totalCount,
    filteredCount,
    overflowTrimmedCount,
    folders,
  };
}

export function formatBridgeSnapshotResponse(
  snapshot: CollectedBrowserSnapshot
): BridgeTabStashPayload {
  return {
    version: BROWSER_SNAPSHOT_VERSION,
    totalCount: snapshot.totalCount,
    filteredCount: snapshot.filteredCount,
    folders: snapshot.folders.map((folder) => ({
      id: folder.id,
      title: folder.title,
      kind: folder.kind,
      count: folder.count,
      items: folder.items.map(({ id, title, url, addedAt }) => ({
        id,
        title,
        url,
        ...(addedAt !== undefined ? { addedAt } : {}),
      })),
    })),
  };
}

export interface SnapshotSyncOutcome {
  ok: boolean;
  reason?:
    | 'not_logged_in'
    | 'cloud_sync_disabled'
    | 'missing_perm'
    | 'device_revoked'
    | 'rate_limited'
    | 'network_error';
  syncedAt?: string;
  uploadedCount?: number;
  filteredCount?: number;
  overflowTrimmedCount?: number;
}

export async function uploadBrowserSnapshot(
  accessToken: string | undefined,
  prefs: UserPreferences,
  extVersion: string
): Promise<SnapshotSyncOutcome> {
  if (!accessToken) {
    return { ok: false, reason: 'not_logged_in' };
  }
  if (!prefs.bookmarkSync.cloudSyncEnabled) {
    return { ok: false, reason: 'cloud_sync_disabled' };
  }

  const perms = await checkAllOptionalPermissions();
  if (!perms.bookmarks && !prefs.bookmarkSync.includeTabStash) {
    return { ok: false, reason: 'missing_perm' };
  }

  const collected = await collectLocalBrowserSnapshot({
    includeBookmarks: perms.bookmarks,
    includeTabStash: prefs.bookmarkSync.includeTabStash,
    selectedFolderIds: prefs.bookmarkSync.selectedFolderIds,
    overflowPolicy: prefs.bookmarkSync.overflowPolicy,
    skipPrivateNetworks: prefs.bookmarkSync.privacyFilter.skipPrivateNetworks,
    stripSensitiveQuery: prefs.bookmarkSync.privacyFilter.stripSensitiveQuery,
  });

  const deviceId = await getOrCreateDeviceId();
  const syncedAt = new Date().toISOString();

  try {
    const res = await fetch(ACCOUNT_SNAPSHOTS_BASE, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify({
        version: BROWSER_SNAPSHOT_VERSION,
        device: {
          id: deviceId,
          label: 'Chrome Side Panel',
          browser: 'Chrome',
          extVersion,
        },
        overflowPolicy: prefs.bookmarkSync.overflowPolicy,
        overflowTrimmedCount: collected.overflowTrimmedCount,
        totalCount: collected.totalCount,
        filteredCount: collected.filteredCount,
        folders: collected.folders,
        syncedAt,
      }),
      signal: AbortSignal.timeout(12000),
    });

    let errCode = '';
    if (res.status === 401 || res.status === 409) {
      try {
        const errJson = (await res.json()) as { code?: string; error?: { code?: string } };
        errCode = String(errJson?.error?.code ?? errJson?.code ?? '').trim();
      } catch {
        errCode = '';
      }
    }

    if (
      res.status === 409 ||
      (res.status === 401 && (errCode === 'SESSION_REVOKED' || errCode === 'DEVICE_REVOKED'))
    ) {
      await saveUserPreferences({ bookmarkSync: { cloudSyncEnabled: false } });
      return { ok: false, reason: 'device_revoked' };
    }
    if (res.status === 429) {
      return { ok: false, reason: 'rate_limited' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'network_error' };
    }

    await storageSet(LAST_SNAPSHOT_SYNC_KEY, syncedAt);
    return {
      ok: true,
      syncedAt,
      uploadedCount: collected.totalCount,
      filteredCount: collected.filteredCount,
      overflowTrimmedCount: collected.overflowTrimmedCount,
    };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}

export async function wipeCloudBrowserSnapshots(
  accessToken?: string
): Promise<{ ok: boolean; deletedCount?: number }> {
  if (!accessToken) return { ok: false };
  try {
    const res = await fetch(ACCOUNT_SNAPSHOTS_BASE, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as {
        deleted_count?: number;
        data?: { deleted_count?: number };
      };
      const deletedCountRaw = json?.data?.deleted_count ?? json?.deleted_count;
      const deletedCount =
        typeof deletedCountRaw === 'number' && Number.isFinite(deletedCountRaw)
          ? deletedCountRaw
          : undefined;
      await Promise.all([
        storageSet(LAST_SNAPSHOT_SYNC_KEY, ''),
        saveUserPreferences({ bookmarkSync: { cloudSyncEnabled: false } }),
      ]);
      return { ok: true, deletedCount };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export interface TelegramBindCodeInfo {
  code: string;
  command: string;
  deepLink: string;
  expiresAt: string;
  ttlSeconds: number;
}

export async function requestTelegramBindCode(
  accessToken?: string
): Promise<{ ok: boolean; info?: TelegramBindCodeInfo; error?: string }> {
  if (!accessToken) return { ok: false, error: 'not_logged_in' };
  try {
    const res = await fetch(ACCOUNT_TELEGRAM_BIND_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) {
      return { ok: false, error: 'rate_limited' };
    }
    if (!res.ok) {
      return { ok: false, error: `http_${res.status}` };
    }
    const raw = (await res.json()) as {
      data?: Record<string, unknown>;
    } & Record<string, unknown>;
    const payload =
      raw.data && typeof raw.data === 'object' ? (raw.data as Record<string, unknown>) : raw;
    const code = String(payload.code ?? '').trim();
    if (!code) return { ok: false, error: 'invalid_payload' };
    return {
      ok: true,
      info: {
        code,
        command: String(payload.command ?? `/start ${code}`),
        deepLink: String(payload.deep_link ?? `https://t.me/LalyRadarBot?start=${code}`),
        expiresAt: String(payload.expires_at ?? ''),
        ttlSeconds: Number(payload.ttl_seconds ?? 600) || 600,
      },
    };
  } catch {
    return { ok: false, error: 'network_error' };
  }
}

export async function unbindTelegramAccount(accessToken?: string): Promise<boolean> {
  if (!accessToken) return false;
  try {
    const res = await fetch(ACCOUNT_TELEGRAM_API, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      await saveUserPreferences({ notifications: { telegramBound: false } });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface AuthorizedSession {
  id: string;
  deviceName: string;
  clientType: 'web' | 'chrome_extension';
  extVersion?: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export async function fetchAuthorizedSessions(
  accessToken?: string
): Promise<AuthorizedSession[]> {
  if (!accessToken) return [];
  try {
    const res = await fetch(ACCOUNT_DEVICES_BASE, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      devices?: unknown[];
      sessions?: unknown[];
      items?: unknown[];
      data?: { devices?: unknown[]; sessions?: unknown[]; items?: unknown[] };
    };
    const raw =
      json.data?.devices ??
      json.devices ??
      json.data?.sessions ??
      json.sessions ??
      json.data?.items ??
      json.items ??
      [];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((row): AuthorizedSession | null => {
        if (!row || typeof row !== 'object') return null;
        const r = row as Record<string, unknown>;
        const id = String(r.id ?? '').trim();
        if (!id) return null;
        const rawClientType = String(r.client_type ?? r.clientType ?? 'web').trim();
        return {
          id,
          deviceName: String(r.name ?? r.deviceName ?? r.device_name ?? 'Unknown device'),
          clientType:
            rawClientType === 'extension' || rawClientType === 'chrome_extension'
              ? 'chrome_extension'
              : 'web',
          extVersion:
            typeof (r.version ?? r.extVersion ?? r.ext_version) === 'string'
              ? String(r.version ?? r.extVersion ?? r.ext_version)
              : undefined,
          lastSeenAt: String(r.last_seen_at ?? r.lastSeenAt ?? ''),
          isCurrent: Boolean(r.current ?? r.isCurrent ?? r.is_current),
        };
      })
      .filter((x): x is AuthorizedSession => x !== null);
  } catch {
    return [];
  }
}

export async function revokeAuthorizedSession(
  id: string,
  accessToken?: string
): Promise<boolean> {
  if (!accessToken || !id.trim()) return false;
  try {
    const res = await fetch(`${ACCOUNT_DEVICES_BASE}/${encodeURIComponent(id.trim())}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
