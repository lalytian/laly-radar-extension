import { storageGet, storageSet } from '../../lib/cache';

export const SHORTLINK_API_URL = 'https://lalyvip.com/deal/api/shortlink';
export const SHORTLINK_HISTORY_KEY = 'laly_radar_shortlinks_v1';

export interface ShortlinkItem {
  code: string;
  shortUrl: string;
  targetUrl: string;
  ttlSec: number;
  maxClicks: number;
  expiresAt: string;
  createdAt: string;
}

export type ShortlinkErrorCode =
  | 'INVALID_URL'
  | 'BACKEND_NOT_READY'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

export type CreateShortlinkResult =
  | { ok: true; item: ShortlinkItem }
  | { ok: false; code: ShortlinkErrorCode; message: string; retryAfter?: number };

function isBlockedLocalHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h === '::1') return true;
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return !h.includes('.');
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function isSelfLalyDomain(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'lalyvip.com' || h.endsWith('.lalyvip.com');
}

/** Validate shortlink destination against protocol, SSRF & self-redirect loop rules. */
export function validateShortlinkTarget(
  raw: string
): { ok: true; url: string } | { ok: false; reason: 'invalid' | 'private_host' | 'self_domain' } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return { ok: false, reason: 'invalid' };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!/^https?:\/\//i.test(candidate)) return { ok: false, reason: 'invalid' };
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'invalid' };
    }
    if (isBlockedLocalHost(parsed.hostname)) {
      return { ok: false, reason: 'private_host' };
    }
    if (isSelfLalyDomain(parsed.hostname)) {
      return { ok: false, reason: 'self_domain' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export async function loadShortlinkHistory(): Promise<ShortlinkItem[]> {
  const raw = await storageGet<unknown>(SHORTLINK_HISTORY_KEY);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is ShortlinkItem => Boolean(x && typeof x === 'object' && typeof (x as ShortlinkItem).code === 'string'))
    .slice(0, 20);
}

export async function saveShortlinkHistory(items: ShortlinkItem[]): Promise<ShortlinkItem[]> {
  const trimmed = items.slice(0, 20);
  await storageSet(SHORTLINK_HISTORY_KEY, trimmed);
  return trimmed;
}

export async function createEphemeralShortlink(opts: {
  url: string;
  ttlSec: number;
  maxClicks: number;
  accessToken?: string;
  signal?: AbortSignal;
}): Promise<CreateShortlinkResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.accessToken) headers.Authorization = `Bearer ${opts.accessToken}`;

  try {
    const res = await fetch(SHORTLINK_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ url: opts.url, ttl_sec: opts.ttlSec, max_clicks: opts.maxClicks }),
      cache: 'no-store',
      signal: opts.signal,
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.status === 404 || res.status === 501) {
      return { ok: false, code: 'BACKEND_NOT_READY', message: 'Shortlink endpoint not deployed yet' };
    }
    if (res.ok && body?.ok === true && body.data && typeof body.data === 'object') {
      const d = body.data as Record<string, unknown>;
      const code = typeof d.code === 'string' ? d.code : '';
      const shortUrl = typeof d.short_url === 'string' ? d.short_url : `https://lalyvip.com/s/${code}`;
      if (code) {
        return {
          ok: true,
          item: {
            code,
            shortUrl,
            targetUrl: typeof d.target_url === 'string' ? d.target_url : opts.url,
            ttlSec: typeof d.ttl_sec === 'number' ? d.ttl_sec : opts.ttlSec,
            maxClicks: typeof d.max_clicks === 'number' ? d.max_clicks : opts.maxClicks,
            expiresAt:
              typeof d.expires_at === 'string'
                ? d.expires_at
                : new Date(Date.now() + opts.ttlSec * 1000).toISOString(),
            createdAt: new Date().toISOString(),
          },
        };
      }
    }
    const errRec = (body?.error && typeof body.error === 'object' ? body.error : {}) as Record<string, unknown>;
    const msg = typeof errRec.message === 'string' ? errRec.message : `HTTP ${res.status}`;
    if (res.status === 400) return { ok: false, code: 'INVALID_URL', message: msg };
    if (res.status === 401) return { ok: false, code: 'UNAUTHORIZED', message: msg };
    if (res.status === 429) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: msg,
        retryAfter: typeof errRec.retry_after === 'number' ? errRec.retry_after : undefined,
      };
    }
    return { ok: false, code: 'SERVER_ERROR', message: msg };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return { ok: false, code: 'NETWORK_ERROR', message: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteEphemeralShortlink(code: string, accessToken?: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  await fetch(`${SHORTLINK_API_URL}/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    headers,
    cache: 'no-store',
  }).catch(() => undefined);
}
