import { storageGet, storageSet } from './cache';
import { safeUrl } from './format';
import type { FavoriteItem, FavoriteItemType, RadarCard } from '../types/radar';

export const ACCOUNT_FAVORITES_BASE = 'https://lalyvip.com/account/api/favorites';
export const FAVORITES_STORAGE_KEY = 'laly_radar_favorites_v1';
export const NAV_FAV_IDS_STORAGE_KEY = 'laly_radar_nav_site_ids';

export function normalizeSiteKey(urlOrHost: string, fallbackId?: string | number): string {
  const s = String(urlOrHost ?? '').trim();
  if (!s) return fallbackId !== undefined ? `site:${fallbackId}` : '';
  try {
    const u = s.includes('://') ? new URL(s) : new URL(`https://${s}`);
    return `site:${u.hostname.toLowerCase().replace(/^www\./, '')}`;
  } catch {
    const host = s.toLowerCase().replace(/^www\./, '').split('/')[0];
    return host ? `site:${host}` : fallbackId !== undefined ? `site:${fallbackId}` : '';
  }
}

export function normalizeUrlForBookmarkMatch(rawUrl: string): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return '';
    }
    const cleanPath = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') || '/' : u.pathname || '/';
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${cleanPath}${u.search}`;
  } catch {
    return '';
  }
}

export function normalizeBookmarkFavoriteKey(rawUrl: string): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const u = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!host) return normalizeSiteKey(trimmed);
    const cleanPath = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '');
    const key = `site:${host}${cleanPath}${u.search}`;
    return key.slice(0, 160);
  } catch {
    return normalizeSiteKey(trimmed);
  }
}

export function normalizeRepoKey(fullName: string): string {
  return `repo:${String(fullName ?? '').trim().toLowerCase()}`;
}

export async function loadAllLocalFavorites(): Promise<FavoriteItem[]> {
  const saved = await storageGet<FavoriteItem[]>(FAVORITES_STORAGE_KEY);
  return Array.isArray(saved)
    ? saved.filter((x): x is FavoriteItem => Boolean(x && typeof x.item_key === 'string'))
    : [];
}

export async function saveAllLocalFavorites(items: FavoriteItem[]): Promise<void> {
  await storageSet(FAVORITES_STORAGE_KEY, items);
}

export function getActiveFavorites(items: FavoriteItem[]): FavoriteItem[] {
  return items.filter((x) => Boolean(x && !x.deleted_at));
}

export async function loadNavSiteFavIds(): Promise<string[]> {
  const saved = await storageGet<string[]>(NAV_FAV_IDS_STORAGE_KEY);
  return Array.isArray(saved) ? saved.map((x) => String(x)).filter(Boolean) : [];
}

export async function saveNavSiteFavIds(ids: string[]): Promise<void> {
  const uniq = Array.from(new Set(ids.map((x) => String(x)).filter(Boolean))).sort();
  await storageSet(NAV_FAV_IDS_STORAGE_KEY, uniq);
}

function buildFavHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Laly-Client': 'ext',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function syncFavoritesWithAccount(accessToken?: string): Promise<FavoriteItem[]> {
  const localAll = await loadAllLocalFavorites();
  try {
    const resp = await fetch(`${ACCOUNT_FAVORITES_BASE}/sync`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: buildFavHeaders(accessToken),
      body: JSON.stringify({ items: localAll }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      return getActiveFavorites(localAll);
    }
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      items?: FavoriteItem[];
    };
    if (Array.isArray(data.items)) {
      await saveAllLocalFavorites(data.items);
      return getActiveFavorites(data.items);
    }
  } catch {
    // Keep local favorites when offline or server unavailable
  }
  return getActiveFavorites(localAll);
}

export interface ToggleFavoriteInput {
  item_key: string;
  item_type: FavoriteItemType;
  source_site: string;
  title: string;
  url: string;
  meta?: Record<string, unknown>;
  folder?: string;
  note?: string;
}

export async function toggleFavoriteItem(
  input: ToggleFavoriteInput,
  accessToken?: string,
  authenticated?: boolean
): Promise<{ favorited: boolean; items: FavoriteItem[] }> {
  const now = new Date().toISOString();
  const curAll = await loadAllLocalFavorites();
  const existingActive = curAll.find((x) => x.item_key === input.item_key && !x.deleted_at);

  if (existingActive) {
    const nextAll = curAll.map((x) =>
      x.item_key === input.item_key ? { ...x, deleted_at: now, updated_at: now } : x
    );
    await saveAllLocalFavorites(nextAll);

    if (authenticated || accessToken) {
      try {
        await fetch(`${ACCOUNT_FAVORITES_BASE}/remove`, {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: buildFavHeaders(accessToken),
          body: JSON.stringify({ item_key: input.item_key }),
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        // Soft-deleted tombstone remains for next sync
      }
    }

    return { favorited: false, items: getActiveFavorites(nextAll) };
  }

  const entry: FavoriteItem = {
    item_key: input.item_key,
    item_type: input.item_type,
    source_site: input.source_site,
    title: input.title.slice(0, 240),
    url: safeUrl(input.url).slice(0, 1000),
    meta: input.meta ?? {},
    folder: input.folder ?? 'default',
    note: input.note ?? '',
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };

  const nextAll = [entry, ...curAll.filter((x) => x.item_key !== entry.item_key)];
  await saveAllLocalFavorites(nextAll);

  if (authenticated || accessToken) {
    try {
      await fetch(`${ACCOUNT_FAVORITES_BASE}/upsert`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildFavHeaders(accessToken),
        body: JSON.stringify(entry),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Local entry remains queued for next sync
    }
  }

  return { favorited: true, items: getActiveFavorites(nextAll) };
}

export async function mergeNavSiteIdsIntoFavorites(
  siteIds: string[],
  navCards: RadarCard[]
): Promise<{ items: FavoriteItem[]; changed: boolean }> {
  if (siteIds.length === 0 || navCards.length === 0) {
    const cur = await loadAllLocalFavorites();
    return { items: getActiveFavorites(cur), changed: false };
  }

  const byId = new Map<string, RadarCard>();
  for (const card of navCards) {
    if (typeof card.navSiteId === 'number') {
      byId.set(String(card.navSiteId), card);
    }
  }

  const curAll = await loadAllLocalFavorites();
  const byKey = new Map<string, FavoriteItem>(curAll.map((x) => [x.item_key, x]));
  const now = new Date().toISOString();
  let changed = false;

  for (const sid of siteIds) {
    const card = byId.get(String(sid));
    if (!card || !card.url) continue;
    const key = card.favKey || normalizeSiteKey(card.url, card.navSiteId);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing && !existing.deleted_at) continue;
    // Skip resurrecting an item explicitly deleted locally
    if (existing?.deleted_at) continue;

    byKey.set(key, {
      item_key: key,
      item_type: 'site',
      source_site: 'lalyvip.com',
      title: card.title.slice(0, 240),
      url: safeUrl(card.url).slice(0, 1000),
      meta: { nav_site_id: card.navSiteId },
      folder: 'default',
      note: '',
      created_at: now,
      updated_at: now,
      deleted_at: null,
    });
    changed = true;
  }

  if (changed) {
    const nextAll = Array.from(byKey.values());
    await saveAllLocalFavorites(nextAll);
    return { items: getActiveFavorites(nextAll), changed: true };
  }
  return { items: getActiveFavorites(curAll), changed: false };
}
