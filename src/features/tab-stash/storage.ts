import { storageGet, storageSet } from '../../lib/cache';
import { extractTabHostname, isRestrictedTabUrl } from '../browser-tools/activity';
import type {
  StashedTabItem,
  StashGroup,
  StashStorageErrorCode,
  TabStashPrefs,
} from './types';

export const TAB_STASH_GROUPS_STORAGE_KEY = 'laly_radar_tab_stash_groups_v1';
export const TAB_STASH_PREFS_STORAGE_KEY = 'laly_radar_tab_stash_prefs_v1';

export const DEFAULT_TAB_STASH_PREFS: TabStashPrefs = {
  removeOnRestore: true,
  dedupeOnStash: true,
  stashMode: 'hibernate',
};

export class StashStorageError extends Error {
  readonly code: StashStorageErrorCode;

  constructor(code: StashStorageErrorCode, message: string) {
    super(message);
    this.name = 'StashStorageError';
    this.code = code;
  }
}

let fallbackIdCounter = 0;

export function createStashId(prefix: 'grp' | 'tab'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackIdCounter.toString(36)}`;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function isRestrictedForStash(url?: string | null): boolean {
  if (isRestrictedTabUrl(url)) {
    return true;
  }
  const lower = String(url ?? '').trim().toLowerCase();
  return lower.startsWith('blob:') || lower.startsWith('filesystem:');
}

export function normalizeStashableUrl(url?: string | null): string | null {
  const raw = String(url ?? '').trim();
  if (!raw || hasControlChars(raw) || isRestrictedForStash(raw)) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'file:'
    ) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function sanitizeFavIconUrl(url?: string | null): string | undefined {
  const raw = String(url ?? '').trim();
  if (!raw || hasControlChars(raw)) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function normalizeStashUrlKey(url: string): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    if (parsed.protocol === 'file:') {
      return `${parsed.protocol}//${cleanPath}${parsed.search}${parsed.hash}`;
    }
    return `${parsed.protocol}//${parsed.host}${cleanPath}${parsed.search}${parsed.hash}`;
  } catch {
    return raw;
  }
}

export function sanitizeTabStashPrefs(raw: unknown): TabStashPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_TAB_STASH_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    removeOnRestore:
      typeof obj.removeOnRestore === 'boolean'
        ? obj.removeOnRestore
        : DEFAULT_TAB_STASH_PREFS.removeOnRestore,
    dedupeOnStash:
      typeof obj.dedupeOnStash === 'boolean'
        ? obj.dedupeOnStash
        : DEFAULT_TAB_STASH_PREFS.dedupeOnStash,
    stashMode:
      obj.stashMode === 'hibernate' || obj.stashMode === 'close'
        ? obj.stashMode
        : DEFAULT_TAB_STASH_PREFS.stashMode,
  };
}

function sanitizeStashedItem(
  raw: unknown,
  seenItemIds: Set<string>,
  fallbackTimestamp: number
): StashedTabItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const cleanUrl = normalizeStashableUrl(typeof obj.url === 'string' ? obj.url : null);
  if (!cleanUrl) {
    return null;
  }

  let id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!id || seenItemIds.has(id)) {
    id = createStashId('tab');
    while (seenItemIds.has(id)) {
      id = createStashId('tab');
    }
  }
  seenItemIds.add(id);

  const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
  const title = rawTitle || extractTabHostname(cleanUrl) || cleanUrl;
  const favIconUrl = sanitizeFavIconUrl(
    typeof obj.favIconUrl === 'string' ? obj.favIconUrl : undefined
  );
  const rawStashedAt = obj.stashedAt ?? obj.addedAt;
  const stashedAt =
    typeof rawStashedAt === 'number' && Number.isFinite(rawStashedAt) && rawStashedAt > 0
      ? Math.trunc(rawStashedAt)
      : fallbackTimestamp;

  const item: StashedTabItem = {
    id,
    url: cleanUrl,
    title,
    stashedAt,
  };
  if (favIconUrl) {
    item.favIconUrl = favIconUrl;
  }
  const liveTabId =
    typeof obj.liveTabId === 'number' && Number.isInteger(obj.liveTabId) && obj.liveTabId > 0
      ? obj.liveTabId
      : undefined;
  const hibernated = Boolean(obj.hibernated && liveTabId !== undefined);
  if (liveTabId !== undefined && hibernated) {
    item.liveTabId = liveTabId;
    item.hibernated = true;
  }
  return item;
}

export function sanitizeStashGroup(
  raw: unknown,
  seenGroupIds: Set<string> = new Set<string>(),
  seenItemIds: Set<string> = new Set<string>(),
  fallbackTimestamp: number = Date.now()
): StashGroup | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const rawTabs = Array.isArray(obj.tabs)
    ? obj.tabs
    : Array.isArray(obj.items)
      ? obj.items
      : null;
  if (!rawTabs) {
    return null;
  }

  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt > 0
      ? Math.trunc(obj.createdAt)
      : fallbackTimestamp;

  const tabs: StashedTabItem[] = [];
  for (const entry of rawTabs) {
    const cleanItem = sanitizeStashedItem(entry, seenItemIds, createdAt);
    if (cleanItem) {
      tabs.push(cleanItem);
    }
  }

  if (tabs.length === 0) {
    return null;
  }

  let id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!id || seenGroupIds.has(id)) {
    id = createStashId('grp');
    while (seenGroupIds.has(id)) {
      id = createStashId('grp');
    }
  }
  seenGroupIds.add(id);

  const rawName =
    typeof obj.name === 'string'
      ? obj.name
      : typeof obj.title === 'string'
        ? obj.title
        : '';

  const hasHibernatedItem = tabs.some((t) => Boolean(t.hibernated && t.liveTabId));
  const chromeGroupId =
    typeof obj.chromeGroupId === 'number' &&
    Number.isInteger(obj.chromeGroupId) &&
    obj.chromeGroupId >= 0
      ? obj.chromeGroupId
      : undefined;

  return {
    id,
    name: rawName.trim(),
    createdAt,
    locked: Boolean(obj.locked),
    tabs,
    ...(hasHibernatedItem ? { hibernated: true } : {}),
    ...(hasHibernatedItem && chromeGroupId !== undefined ? { chromeGroupId } : {}),
  };
}

export function sanitizeStashGroups(raw: unknown): StashGroup[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seenGroupIds = new Set<string>();
  const seenItemIds = new Set<string>();
  const now = Date.now();
  const out: StashGroup[] = [];

  for (const entry of raw) {
    const clean = sanitizeStashGroup(entry, seenGroupIds, seenItemIds, now);
    if (clean) {
      out.push(clean);
    }
  }
  return out;
}

function hasChromeLocalStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage?.local?.get === 'function' &&
    typeof chrome.storage?.local?.set === 'function'
  );
}

function classifyStorageError(err: unknown): StashStorageError {
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/quota|QUOTA_BYTES/i.test(message)) {
    return new StashStorageError(
      'quota_exceeded',
      message || 'Storage quota exceeded while saving tab stash.'
    );
  }
  return new StashStorageError(
    'storage_error',
    message || 'Failed to save tab stash data to chrome.storage.local.'
  );
}

export async function loadStashGroups(): Promise<StashGroup[]> {
  if (hasChromeLocalStorage()) {
    try {
      const res = await chrome.storage.local.get([TAB_STASH_GROUPS_STORAGE_KEY]);
      return sanitizeStashGroups(res?.[TAB_STASH_GROUPS_STORAGE_KEY]);
    } catch {
      return [];
    }
  }
  const raw = await storageGet<unknown>(TAB_STASH_GROUPS_STORAGE_KEY);
  return sanitizeStashGroups(raw);
}

export async function saveStashGroups(groups: StashGroup[]): Promise<StashGroup[]> {
  const clean = sanitizeStashGroups(groups);
  if (hasChromeLocalStorage()) {
    try {
      await chrome.storage.local.set({ [TAB_STASH_GROUPS_STORAGE_KEY]: clean });
      return clean;
    } catch (err) {
      throw classifyStorageError(err);
    }
  }
  await storageSet(TAB_STASH_GROUPS_STORAGE_KEY, clean);
  return clean;
}

export async function loadTabStashPrefs(): Promise<TabStashPrefs> {
  if (hasChromeLocalStorage()) {
    try {
      const res = await chrome.storage.local.get([TAB_STASH_PREFS_STORAGE_KEY]);
      return sanitizeTabStashPrefs(res?.[TAB_STASH_PREFS_STORAGE_KEY]);
    } catch {
      return { ...DEFAULT_TAB_STASH_PREFS };
    }
  }
  const raw = await storageGet<unknown>(TAB_STASH_PREFS_STORAGE_KEY);
  return sanitizeTabStashPrefs(raw);
}

let stashPrefsSaveQueue: Promise<unknown> = Promise.resolve();

export function saveTabStashPrefs(
  partial: Partial<TabStashPrefs>
): Promise<TabStashPrefs> {
  const run = stashPrefsSaveQueue.then(async () => {
    const current = await loadTabStashPrefs();
    const next = sanitizeTabStashPrefs({ ...current, ...partial });
    if (hasChromeLocalStorage()) {
      try {
        await chrome.storage.local.set({ [TAB_STASH_PREFS_STORAGE_KEY]: next });
        return next;
      } catch (err) {
        throw classifyStorageError(err);
      }
    }
    await storageSet(TAB_STASH_PREFS_STORAGE_KEY, next);
    return next;
  });
  stashPrefsSaveQueue = run.catch(() => undefined);
  return run;
}
