import { storageGet, storageSet } from './cache';
import { safeUrl } from './format';
import type { ApiEnvelope, FavoriteDtoV2 } from '../types/contracts';
import type { FavoriteItem, FavoriteItemType, RadarCard } from '../types/radar';

export const ACCOUNT_FAVORITES_BASE = 'https://lalyvip.com/account/api/favorites';
export const FAVORITES_STORAGE_KEY = 'laly_radar_favorites_v1';
export const FAVORITE_FOLDERS_STORAGE_KEY = 'laly_radar_fav_folders_v1';
export const NAV_FAV_IDS_STORAGE_KEY = 'laly_radar_nav_site_ids';
export const DEFAULT_FAV_FOLDERS = ['日常高频', 'AI 工作流', '云主机'] as const;
export const FAVORITE_QUOTA_GUEST = 100;
export const FAVORITE_QUOTA_SIGNED_IN = 1000;

export function computeFavoriteQuota(
  total: number,
  signedIn: boolean
): { total: number; limit: number; pct: number; nearLimit: boolean } {
  const limit = signedIn ? FAVORITE_QUOTA_SIGNED_IN : FAVORITE_QUOTA_GUEST;
  const pct = Math.min(100, Math.round((Math.max(0, total) / limit) * 100));
  return {
    total: Math.max(0, total),
    limit,
    pct,
    nearLimit: pct >= 85,
  };
}

export async function loadFavoriteFolders(favorites: FavoriteItem[] = []): Promise<string[]> {
  const saved = await storageGet<string[]>(FAVORITE_FOLDERS_STORAGE_KEY);
  const out: string[] = [];
  const pushUnique = (raw: unknown) => {
    const clean = String(raw ?? '').trim().slice(0, 32);
    if (!clean || clean === 'all' || clean === 'default') return;
    if (!out.includes(clean)) out.push(clean);
  };
  for (const name of DEFAULT_FAV_FOLDERS) pushUnique(name);
  if (Array.isArray(saved)) {
    for (const name of saved) pushUnique(name);
  }
  for (const fav of favorites) {
    if (!fav.deleted_at) pushUnique(fav.folder);
  }
  return out;
}

export async function addFavoriteFolder(
  name: string,
  favorites: FavoriteItem[] = []
): Promise<string[]> {
  const clean = String(name ?? '').trim().slice(0, 32);
  const existing = await loadFavoriteFolders(favorites);
  if (!clean || clean === 'all' || clean === 'default' || existing.includes(clean)) {
    return existing;
  }
  const next = [...existing, clean];
  await storageSet(FAVORITE_FOLDERS_STORAGE_KEY, next);
  return next;
}

function buildFavHeaders(accessToken?: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}

export async function updateFavoriteFolder(
  itemKey: string,
  folder: string,
  accessToken?: string,
  authenticated?: boolean
): Promise<FavoriteItem[]> {
  const cleanFolder = String(folder ?? '').trim().slice(0, 32) || 'default';
  const now = new Date().toISOString();
  const curAll = await loadAllLocalFavorites();
  const nextAll = curAll.map((x) =>
    x.item_key === itemKey ? { ...x, folder: cleanFolder, updated_at: now } : x
  );
  const updatedEntry = nextAll.find((x) => x.item_key === itemKey) ?? null;
  await saveAllLocalFavorites(nextAll);

  if (updatedEntry && (authenticated || accessToken)) {
    try {
      const targetUrl = updatedEntry.id
        ? `${ACCOUNT_FAVORITES_BASE}/${encodeURIComponent(updatedEntry.id)}`
        : ACCOUNT_FAVORITES_BASE;
      const res = await fetch(targetUrl, {
        method: updatedEntry.id ? 'PATCH' : 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildFavHeaders(accessToken),
        body: JSON.stringify(
          updatedEntry.id
            ? { folder: cleanFolder, note: updatedEntry.note ?? '' }
            : buildFavoriteCreatePayload(updatedEntry)
        ),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          data?: { id?: string | number };
          id?: string | number;
        };
        const serverId = String(json?.data?.id ?? json?.id ?? '').trim();
        if (serverId && updatedEntry.id !== serverId) {
          const refreshed = nextAll.map((x) =>
            x.item_key === itemKey ? { ...x, id: serverId } : x
          );
          await saveAllLocalFavorites(refreshed);
          return getActiveFavorites(refreshed);
        }
      }
    } catch {
      // Updated locally; synced on next cloud sync
    }
  }

  return getActiveFavorites(nextAll);
}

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

function isHaloBlogFavorite(entry: {
  item_key?: string;
  item_type?: string;
}): boolean {
  const key = String(entry.item_key ?? '').trim();
  return (
    entry.item_type === 'post' ||
    key.startsWith('post:blog:') ||
    key.startsWith('blog:')
  );
}

function extractFirstBadgeText(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate = obj.text ?? obj.displayName ?? obj.name;
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

function deriveHaloBlogBadge(
  meta?: Record<string, unknown>,
  explicitBadge?: string
): string {
  const cleanExplicit = String(explicitBadge ?? '').trim();
  if (cleanExplicit) return cleanExplicit;
  if (meta && typeof meta === 'object') {
    if (typeof meta.badge === 'string' && meta.badge.trim()) {
      return meta.badge.trim();
    }
    if (Array.isArray(meta.tags) && meta.tags.length > 0) {
      const fromTag = extractFirstBadgeText(meta.tags[0]);
      if (fromTag) return fromTag;
    }
    if (typeof meta.category === 'string' && meta.category.trim()) {
      return meta.category.trim();
    }
    if (Array.isArray(meta.badges) && meta.badges.length > 0) {
      const fromBadges = extractFirstBadgeText(meta.badges[0]);
      if (fromBadges) return fromBadges;
    }
  }
  return '博客';
}

function enrichFavoriteFields<
  T extends {
    item_key: string;
    item_type: FavoriteItemType;
    source_site: string;
    meta?: Record<string, unknown>;
    badge?: string;
    route?: string;
  },
>(entry: T): T {
  if (!isHaloBlogFavorite(entry)) {
    return entry;
  }
  const rawSite = String(entry.source_site ?? '').trim();
  const sourceSite =
    !rawSite || rawSite === 'lalyvip.com' ? 'halo.lalyvip.com' : rawSite;
  const badge = deriveHaloBlogBadge(entry.meta, entry.badge);
  const route = String(entry.route ?? '').trim() || '/blog';
  return {
    ...entry,
    source_site: sourceSite,
    badge,
    route,
  };
}

export function buildFavoriteCreatePayload(entry: FavoriteItem): Record<string, unknown> {
  const enriched = enrichFavoriteFields(entry);
  return {
    target_id: enriched.item_key,
    item_key: enriched.item_key,
    item_type: enriched.item_type,
    source_site: enriched.source_site,
    title: enriched.title,
    url: enriched.url,
    folder: enriched.folder ?? 'default',
    note: enriched.note ?? '',
    ...(enriched.badge ? { badge: enriched.badge } : {}),
    ...(enriched.route ? { route: enriched.route } : {}),
    meta: enriched.meta ?? {},
  };
}

function normalizeServerFavorite(raw: unknown): FavoriteItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<FavoriteDtoV2> & Record<string, unknown>;
  const itemKey = String(r.target_id ?? r.item_key ?? r.id ?? '').trim();
  const title = String(r.title ?? '').trim();
  if (!itemKey || !title) return null;
  const serverId = r.id !== undefined && r.id !== null ? String(r.id).trim() : '';
  const base: FavoriteItem = {
    ...(serverId && serverId !== itemKey ? { id: serverId } : {}),
    item_key: itemKey,
    item_type: (typeof r.item_type === 'string' ? r.item_type : 'deal') as FavoriteItemType,
    source_site: typeof r.source_site === 'string' ? r.source_site : 'lalyvip.com',
    title,
    url: safeUrl(typeof r.url === 'string' ? r.url : ''),
    meta: r.meta && typeof r.meta === 'object' && !Array.isArray(r.meta) ? (r.meta as Record<string, unknown>) : {},
    folder: typeof r.folder === 'string' ? r.folder : 'default',
    note: typeof r.note === 'string' ? r.note : '',
    badge: typeof r.badge === 'string' ? r.badge : undefined,
    route: typeof r.route === 'string' ? r.route : undefined,
    created_at: typeof r.created_at === 'string' ? r.created_at : null,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : new Date().toISOString(),
    deleted_at: typeof r.deleted_at === 'string' ? r.deleted_at : null,
  };
  return enrichFavoriteFields(base);
}

export async function syncFavoritesWithAccount(accessToken?: string): Promise<FavoriteItem[]> {
  const localAll = await loadAllLocalFavorites();
  try {
    const resp = await fetch(`${ACCOUNT_FAVORITES_BASE}/sync`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: buildFavHeaders(accessToken),
      body: JSON.stringify({ items: localAll.map((it) => ({ ...it, target_id: it.item_key })) }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      return getActiveFavorites(localAll);
    }
    const raw = (await resp.json().catch(() => ({}))) as Partial<
      ApiEnvelope<{ items?: unknown[] }>
    > & {
      items?: unknown[];
    };
    const rawItems = raw.data?.items ?? raw.items;
    if (Array.isArray(rawItems)) {
      const normalized = rawItems
        .map(normalizeServerFavorite)
        .filter((x): x is FavoriteItem => x !== null);
      await saveAllLocalFavorites(normalized);
      return getActiveFavorites(normalized);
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
  badge?: string;
  route?: string;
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
        const delUrl = existingActive.id
          ? `${ACCOUNT_FAVORITES_BASE}/${encodeURIComponent(existingActive.id)}`
          : `${ACCOUNT_FAVORITES_BASE}?target_id=${encodeURIComponent(input.item_key)}&item_type=${encodeURIComponent(existingActive.item_type)}`;
        await fetch(delUrl, {
          method: 'DELETE',
          credentials: 'include',
          cache: 'no-store',
          headers: buildFavHeaders(accessToken),
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        // Soft-deleted tombstone remains for next sync
      }
    }

    return { favorited: false, items: getActiveFavorites(nextAll) };
  }

  const entry: FavoriteItem = enrichFavoriteFields({
    item_key: input.item_key,
    item_type: input.item_type,
    source_site: input.source_site,
    title: input.title.slice(0, 240),
    url: safeUrl(input.url).slice(0, 1000),
    meta: input.meta ?? {},
    folder: input.folder ?? 'default',
    note: input.note ?? '',
    badge: input.badge,
    route: input.route,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });

  let nextAll = [entry, ...curAll.filter((x) => x.item_key !== entry.item_key)];
  await saveAllLocalFavorites(nextAll);

  if (authenticated || accessToken) {
    try {
      const res = await fetch(ACCOUNT_FAVORITES_BASE, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildFavHeaders(accessToken),
        body: JSON.stringify(buildFavoriteCreatePayload(entry)),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          data?: { id?: string | number };
          id?: string | number;
        };
        const serverId = String(json?.data?.id ?? json?.id ?? '').trim();
        if (serverId) {
          nextAll = nextAll.map((x) =>
            x.item_key === entry.item_key ? { ...x, id: serverId } : x
          );
          await saveAllLocalFavorites(nextAll);
        }
      }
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
