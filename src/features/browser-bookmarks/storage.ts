import { storageGet, storageSet } from '../../lib/cache';

export const BOOKMARKS_PINNED_STORAGE_KEY = 'laly_radar_bookmarks_pinned_v1';
export const BOOKMARKS_FOLDERS_STORAGE_KEY = 'laly_radar_bookmarks_folders_v1';
export const BOOKMARKS_COLLAPSED_STORAGE_KEY = 'laly_radar_bookmarks_collapsed_v1';

export function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
  }
  return clean;
}

export async function loadPinnedBookmarkIds(): Promise<string[]> {
  const raw = await storageGet<unknown>(BOOKMARKS_PINNED_STORAGE_KEY);
  return sanitizeIdList(raw);
}

export async function savePinnedBookmarkIds(ids: string[]): Promise<string[]> {
  const clean = sanitizeIdList(ids);
  await storageSet(BOOKMARKS_PINNED_STORAGE_KEY, clean);
  return clean;
}

export async function togglePinnedBookmarkId(id: string): Promise<string[]> {
  const cleanId = id.trim();
  const current = await loadPinnedBookmarkIds();
  if (!cleanId) return current;
  const exists = current.includes(cleanId);
  const next = exists ? current.filter((item) => item !== cleanId) : [...current, cleanId];
  return savePinnedBookmarkIds(next);
}

export async function loadSelectedBookmarkFolders(): Promise<string[] | null> {
  const raw = await storageGet<unknown>(BOOKMARKS_FOLDERS_STORAGE_KEY);
  if (raw === null || raw === undefined || !Array.isArray(raw)) {
    return null;
  }
  return sanitizeIdList(raw);
}

export async function saveSelectedBookmarkFolders(ids: string[] | null): Promise<string[] | null> {
  if (ids === null) {
    await storageSet(BOOKMARKS_FOLDERS_STORAGE_KEY, null);
    return null;
  }
  const clean = sanitizeIdList(ids);
  await storageSet(BOOKMARKS_FOLDERS_STORAGE_KEY, clean);
  return clean;
}

export async function loadCollapsedFolderIds(): Promise<string[]> {
  const raw = await storageGet<unknown>(BOOKMARKS_COLLAPSED_STORAGE_KEY);
  return sanitizeIdList(raw);
}

export async function saveCollapsedFolderIds(ids: string[]): Promise<string[]> {
  const clean = sanitizeIdList(ids);
  await storageSet(BOOKMARKS_COLLAPSED_STORAGE_KEY, clean);
  return clean;
}
