import { storageGet, storageSet } from '../../lib/cache';
import { extractTabHostname, isRestrictedTabUrl } from './activity';
import type {
  AutoFreezeMinutes,
  EvaluatableTab,
  TabFreezerPrefs,
  TabProtectionReason,
} from './types';

export const TAB_FREEZER_PREFS_STORAGE_KEY = 'laly_radar_tab_freezer_prefs_v1';

export const AUTO_FREEZE_MINUTES_OPTIONS: readonly AutoFreezeMinutes[] = [0, 5, 15, 30, 60];

export const DEFAULT_TAB_FREEZER_PREFS: TabFreezerPrefs = {
  autoFreezeMinutes: 0,
  lockedTabIds: [],
  domainWhitelist: [],
};

const VALID_AUTO_FREEZE_MINUTES = new Set<number>(AUTO_FREEZE_MINUTES_OPTIONS);

function isValidPortStr(portStr: string): boolean {
  if (!/^\d+$/.test(portStr)) return false;
  const port = Number(portStr);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function normalizeWhitelistDomain(entry: string): string {
  let s = String(entry ?? '').trim().toLowerCase();
  if (!s || /\s/.test(s)) return '';

  if (s.includes('://')) {
    if (!/^https?:\/\//.test(s)) return '';
    const authority = s.replace(/^https?:\/\//, '').split(/[/?#]/)[0]?.split('@').pop() ?? '';
    if (authority.endsWith(':')) return '';
    s = s.replace(/^(https?:\/\/)\*\./, '$1').replace(/^(https?:\/\/)\.+/, '$1');
    try {
      const parsed = new URL(s);
      if (parsed.port && !isValidPortStr(parsed.port)) {
        return '';
      }
      s = parsed.hostname.toLowerCase();
    } catch {
      return '';
    }
  } else {
    s = s.replace(/^\*\./, '').replace(/^\.+/, '');
    s = s.split(/[/?#]/)[0] ?? '';
    if (s.includes('@')) {
      s = s.split('@').pop() ?? '';
    }
    if (s.startsWith('[')) {
      const portMatch = s.match(/\]:(\d+)$/);
      if (portMatch) {
        if (!isValidPortStr(portMatch[1])) return '';
        s = s.slice(0, s.length - portMatch[1].length - 1);
      }
      if (!s.endsWith(']')) return '';
    } else {
      const portMatch = s.match(/:(\d+)$/);
      if (portMatch) {
        if (!isValidPortStr(portMatch[1])) return '';
        s = s.slice(0, s.length - portMatch[1].length - 1);
      }
      if (s.includes(':')) return '';
    }
  }

  s = s.replace(/^\.+|\.+$/g, '');
  if (!s || s.includes('*') || s.includes('..') || /[^a-z0-9.\-:\[\]]/.test(s)) {
    return '';
  }

  try {
    const validated = new URL(`http://${s}`);
    const hostname = validated.hostname.toLowerCase();
    if (!hostname || hostname.includes('..')) {
      return '';
    }
    if (s.startsWith('[') && !hostname.startsWith('[')) {
      return '';
    }
    return hostname;
  } catch {
    return '';
  }
}

export function matchesWhitelistDomain(hostname: string, entry: string): boolean {
  const cleanHost = normalizeWhitelistDomain(hostname);
  const cleanEntry = normalizeWhitelistDomain(entry);
  if (!cleanHost || !cleanEntry) return false;
  return cleanHost === cleanEntry || cleanHost.endsWith(`.${cleanEntry}`);
}

export function evaluateTabProtection(
  tab: EvaluatableTab,
  prefs: Pick<TabFreezerPrefs, 'lockedTabIds' | 'domainWhitelist'>
): TabProtectionReason {
  if (tab.active) return 'active';
  if (tab.pinned) return 'pinned';
  if (tab.audible) return 'audible';
  const tabUrl = String(tab.url || tab.pendingUrl || '').trim();
  if (isRestrictedTabUrl(tabUrl)) return 'system';
  if (
    typeof tab.id === 'number' &&
    Number.isFinite(tab.id) &&
    prefs.lockedTabIds.includes(tab.id)
  ) {
    return 'locked';
  }
  const host = extractTabHostname(tabUrl);
  if (host && prefs.domainWhitelist.some((entry) => matchesWhitelistDomain(host, entry))) {
    return 'whitelist';
  }
  return null;
}

export function sanitizeTabFreezerPrefs(raw: unknown): TabFreezerPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      autoFreezeMinutes: DEFAULT_TAB_FREEZER_PREFS.autoFreezeMinutes,
      lockedTabIds: [],
      domainWhitelist: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawMinutes = obj.autoFreezeMinutes;
  const autoFreezeMinutes: AutoFreezeMinutes =
    typeof rawMinutes === 'number' && VALID_AUTO_FREEZE_MINUTES.has(rawMinutes)
      ? (rawMinutes as AutoFreezeMinutes)
      : 0;

  const lockedTabIds: number[] = [];
  const seenTabIds = new Set<number>();
  if (Array.isArray(obj.lockedTabIds)) {
    for (const item of obj.lockedTabIds) {
      if (typeof item !== 'number' || !Number.isInteger(item) || item <= 0) continue;
      if (seenTabIds.has(item)) continue;
      seenTabIds.add(item);
      lockedTabIds.push(item);
    }
  }

  const domainWhitelist: string[] = [];
  const seenDomains = new Set<string>();
  if (Array.isArray(obj.domainWhitelist)) {
    for (const item of obj.domainWhitelist) {
      if (typeof item !== 'string') continue;
      const clean = normalizeWhitelistDomain(item);
      if (!clean || seenDomains.has(clean)) continue;
      seenDomains.add(clean);
      domainWhitelist.push(clean);
    }
  }

  return {
    autoFreezeMinutes,
    lockedTabIds,
    domainWhitelist,
  };
}

export async function loadTabFreezerPrefs(): Promise<TabFreezerPrefs> {
  const raw = await storageGet<unknown>(TAB_FREEZER_PREFS_STORAGE_KEY);
  return sanitizeTabFreezerPrefs(raw);
}

export async function saveTabFreezerPrefs(prefs: TabFreezerPrefs): Promise<TabFreezerPrefs> {
  const clean = sanitizeTabFreezerPrefs(prefs);
  if (typeof chrome !== 'undefined' && typeof chrome.storage?.local?.set === 'function') {
    await chrome.storage.local.set({ [TAB_FREEZER_PREFS_STORAGE_KEY]: clean });
  } else {
    await storageSet(TAB_FREEZER_PREFS_STORAGE_KEY, clean);
  }
  return clean;
}
