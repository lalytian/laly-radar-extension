import { safeUrl } from '../lib/format';

export const DEAL_DAILY_CLAIMS_API = 'https://lalyvip.com/deal/api/daily-claims';

export interface DailyClaimCatalogItem {
  claimKey: string;
  vendor: string;
  shortName: string;
  kind: 'auto_api' | 'checkin';
  cnDirect: boolean;
  quotaVal: string;
  quotaSub?: string;
  title: string;
  resetRule?: string;
  resetTz?: 'CST' | 'UTC' | string;
  note?: string;
  url: string;
  logoText?: string;
  logoBg?: string;
  sortOrder: number;
}

let dailyEtagCache: { etag: string; items: DailyClaimCatalogItem[] } | null = null;

function formatHMS(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Computes HH:mm:ss remaining until next Beijing 00:00 (UTC+8) and next UTC 00:00.
 */
export function computeDualTimezoneCountdowns(now: Date = new Date()): {
  cstRemaining: string;
  utcRemaining: string;
} {
  const nowMs = now.getTime();
  const dayMs = 24 * 3600 * 1000;
  const utcElapsed = ((nowMs % dayMs) + dayMs) % dayMs;
  const utcRemainingMs = utcElapsed === 0 ? dayMs : dayMs - utcElapsed;

  const cstOffsetMs = 8 * 3600 * 1000;
  const cstElapsed = (((nowMs + cstOffsetMs) % dayMs) + dayMs) % dayMs;
  const cstRemainingMs = cstElapsed === 0 ? dayMs : dayMs - cstElapsed;

  return {
    cstRemaining: formatHMS(cstRemainingMs),
    utcRemaining: formatHMS(utcRemainingMs),
  };
}

export function parseDailyClaimItem(
  raw: unknown,
  idx = 0
): DailyClaimCatalogItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const claimKey = String(r.claimKey ?? r.claim_key ?? r.id ?? '').trim();
  const vendor = String(r.vendor ?? r.shortName ?? r.short_name ?? '').trim();
  const title = String(r.title ?? vendor).trim();
  const url = safeUrl(String(r.url ?? ''));
  if (!claimKey || !title || !url) return null;

  const kindRaw = String(r.kind ?? '').toLowerCase();
  const kind: 'auto_api' | 'checkin' = kindRaw === 'checkin' ? 'checkin' : 'auto_api';
  const sortNum = Number(r.sortOrder ?? r.sort_order ?? idx);

  return {
    claimKey,
    vendor: vendor || title,
    shortName: String(r.shortName ?? r.short_name ?? vendor ?? title).trim(),
    kind,
    cnDirect: Boolean(r.cnDirect ?? r.cn_direct),
    quotaVal: String(r.quotaVal ?? r.quota_val ?? '').trim() || '免费额度',
    quotaSub:
      typeof (r.quotaSub ?? r.quota_sub) === 'string'
        ? String(r.quotaSub ?? r.quota_sub).trim() || undefined
        : undefined,
    title,
    resetRule:
      typeof (r.resetRule ?? r.reset_rule) === 'string'
        ? String(r.resetRule ?? r.reset_rule).trim() || undefined
        : undefined,
    resetTz:
      typeof (r.resetTz ?? r.reset_tz) === 'string'
        ? String(r.resetTz ?? r.reset_tz).trim() || undefined
        : undefined,
    note: typeof r.note === 'string' ? r.note.trim() || undefined : undefined,
    url,
    logoText:
      typeof (r.logoText ?? r.logo_text) === 'string'
        ? String(r.logoText ?? r.logo_text).trim() || undefined
        : undefined,
    logoBg:
      typeof (r.logoBg ?? r.logo_bg) === 'string'
        ? String(r.logoBg ?? r.logo_bg).trim() || undefined
        : undefined,
    sortOrder: Number.isFinite(sortNum) ? sortNum : idx,
  };
}

export async function fetchDailyClaimsCatalog(opts: { force?: boolean } = {}): Promise<{
  items: DailyClaimCatalogItem[];
  pending: boolean;
  from304?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(DEAL_DAILY_CLAIMS_API, {
      headers: {
        Accept: 'application/json',
        ...(!opts.force && dailyEtagCache?.etag
          ? { 'If-None-Match': dailyEtagCache.etag }
          : {}),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 304 && dailyEtagCache) {
      return { items: dailyEtagCache.items, pending: false, from304: true };
    }
    if (res.status === 404 || res.status === 501) {
      return { items: [], pending: true };
    }
    if (!res.ok) {
      return { items: [], pending: false, error: `HTTP ${res.status}` };
    }
    const raw = (await res.json()) as {
      items?: unknown[];
      claims?: unknown[];
      data?: { items?: unknown[]; claims?: unknown[] };
    };
    const payload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    const rawList = Array.isArray(payload.items)
      ? payload.items
      : Array.isArray(payload.claims)
        ? payload.claims
        : [];
    const items = rawList
      .map((row, idx) => parseDailyClaimItem(row, idx))
      .filter((x): x is DailyClaimCatalogItem => x !== null)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const etag = res.headers?.get?.('etag')?.trim() ?? '';
    if (etag) {
      dailyEtagCache = { etag, items };
    }
    return { items, pending: false };
  } catch (err) {
    return {
      items: dailyEtagCache?.items ?? [],
      pending: false,
      error: err instanceof Error ? err.message : 'Request failed',
    };
  }
}
