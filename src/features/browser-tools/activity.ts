import { storageGet, storageSet } from '../../lib/cache';
import type { Lang } from '../../types/radar';

export const TAB_ACTIVITY_STORAGE_KEY = 'laly_radar_tab_activity_v1';

const RESTRICTED_URL_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'chrome-untrusted://',
  'chrome-search://',
  'about:',
  'edge://',
  'devtools://',
  'view-source:',
  'javascript:',
  'data:',
] as const;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeTabFaviconUrl(url?: string | null): string | null {
  const raw = String(url ?? '').trim();
  if (!raw || hasControlChars(raw)) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function isRestrictedTabUrl(url?: string | null): boolean {
  const raw = String(url ?? '').trim();
  if (!raw || hasControlChars(raw)) return true;
  const lower = raw.toLowerCase();
  return RESTRICTED_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function extractTabHostname(url?: string | null): string {
  const raw = String(url ?? '').trim();
  if (!raw || isRestrictedTabUrl(raw)) return '';
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function formatIdleDuration(
  lastActiveAt: number | undefined,
  now: number,
  lang: Lang
): string {
  if (lastActiveAt === undefined || !Number.isFinite(lastActiveAt) || lastActiveAt <= 0) {
    return '—';
  }
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const diffMs = Math.max(0, safeNow - lastActiveAt);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) {
    return lang === 'zh' ? '刚刚' : 'Just now';
  }
  if (mins < 60) {
    return lang === 'zh' ? `${mins} 分钟` : `${mins}m`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return lang === 'zh' ? `${hours} 小时` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return lang === 'zh' ? `${days} 天` : `${days}d`;
}

export function sanitizeTabActivityMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d+$/.test(key)) continue;
    const tabId = Number(key);
    if (!Number.isSafeInteger(tabId) || tabId <= 0) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    out[key] = Math.trunc(value);
  }
  return out;
}

export async function loadTabActivityMap(): Promise<Record<string, number>> {
  try {
    const raw = await storageGet<unknown>(TAB_ACTIVITY_STORAGE_KEY);
    return sanitizeTabActivityMap(raw);
  } catch {
    return {};
  }
}

export async function saveTabActivityMap(map: Record<string, number>): Promise<void> {
  const clean = sanitizeTabActivityMap(map);
  await storageSet(TAB_ACTIVITY_STORAGE_KEY, clean);
}
