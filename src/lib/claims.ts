import { storageGet, storageSet } from './cache';
import { safeUrl } from './format';
import type {
  ClaimBadgeItem,
  ClaimBadgeMode,
  ClaimLogItem,
  ClaimSourceTab,
  MainTabId,
  RadarCard,
} from '../types/radar';

export const ACCOUNT_CLAIMS_BASE = 'https://lalyvip.com/account/api/claims';
export const CLAIMS_STORAGE_KEY = 'laly_radar_claims_v1';

const CLAIM_KEY_RE = /^(ai|cloud|deal):[a-zA-Z0-9:._/-]{1,180}$/;
const CLAIM_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_SOURCE_TABS = new Set<ClaimSourceTab>([
  'deals',
  'ai-cn',
  'ai-global',
  'cloud-cn',
  'cloud-global',
]);

export interface LocalClaimsState {
  logs: ClaimLogItem[];
  badges: ClaimBadgeItem[];
}

export interface ClaimBadgeTarget {
  claim_key: string;
  source_tab: ClaimSourceTab | '';
  title: string;
  vendor: string;
  url: string;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidClaimDate(val: string): boolean {
  return CLAIM_DATE_RE.test(val);
}

function sanitizeClaimKey(raw: string): string | null {
  const m = raw.trim().match(/^(ai|cloud|deal):(.+)$/);
  if (!m) return null;
  const suffix = m[2].replace(/[^a-zA-Z0-9:._/-]/g, '-').slice(0, 170);
  if (!suffix) return null;
  const full = `${m[1]}:${suffix}`;
  return CLAIM_KEY_RE.test(full) ? full : null;
}

export function deriveClaimKey(card: RadarCard): string | null {
  if (card.claimKey) {
    const k = sanitizeClaimKey(card.claimKey);
    if (k) return k;
  }
  return sanitizeClaimKey(card.id);
}

export function deriveClaimSourceTab(
  card: RadarCard,
  fallbackTab?: MainTabId
): ClaimSourceTab | '' {
  if (card.claimSourceTab && VALID_SOURCE_TABS.has(card.claimSourceTab)) {
    return card.claimSourceTab;
  }
  if (fallbackTab && VALID_SOURCE_TABS.has(fallbackTab as ClaimSourceTab)) {
    return fallbackTab as ClaimSourceTab;
  }
  if (card.id.startsWith('deal:')) return 'deals';
  if (card.id.startsWith('ai:cn:')) return 'ai-cn';
  if (card.id.startsWith('ai:global:')) return 'ai-global';
  if (card.id.startsWith('cloud:')) return 'cloud-global';
  return '';
}

export function isClaimableCard(card: RadarCard): boolean {
  return Boolean(deriveClaimKey(card));
}

export function getActiveClaimLogs(logs: ClaimLogItem[]): ClaimLogItem[] {
  return logs.filter((x) => Boolean(x && !x.deleted_at));
}

export function getActiveClaimBadges(badges: ClaimBadgeItem[]): ClaimBadgeItem[] {
  return badges.filter((x) => Boolean(x && !x.deleted_at));
}

export async function loadLocalClaimsState(): Promise<LocalClaimsState> {
  const saved = await storageGet<Partial<LocalClaimsState>>(CLAIMS_STORAGE_KEY);
  const logs = Array.isArray(saved?.logs)
    ? saved.logs.filter(
        (x): x is ClaimLogItem =>
          Boolean(x && typeof x.claim_key === 'string' && isValidClaimDate(String(x.claim_date ?? '')))
      )
    : [];
  const badges = Array.isArray(saved?.badges)
    ? saved.badges.filter(
        (x): x is ClaimBadgeItem => Boolean(x && typeof x.claim_key === 'string')
      )
    : [];
  return { logs, badges };
}

export async function saveLocalClaimsState(state: LocalClaimsState): Promise<void> {
  await storageSet(CLAIMS_STORAGE_KEY, {
    logs: state.logs,
    badges: state.badges,
  });
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

/**
 * Counts consecutive days with >=1 active claim ending today,
 * or ending yesterday if today has no claims yet.
 */
export function computeClaimStreak(
  logs: ClaimLogItem[],
  todayKey: string = getLocalDateKey()
): number {
  const activeDates = new Set(getActiveClaimLogs(logs).map((l) => l.claim_date));
  if (activeDates.size === 0) return 0;

  let cursor = activeDates.has(todayKey)
    ? todayKey
    : shiftDateKey(todayKey, -1);
  if (!activeDates.has(cursor)) return 0;

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

function buildClaimHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Laly-Client': 'ext',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function stampClaim(
  card: RadarCard,
  opts: {
    dateKey?: string;
    sourceTab?: MainTabId;
    accessToken?: string;
    authenticated?: boolean;
  } = {}
): Promise<{
  logs: ClaimLogItem[];
  badges: ClaimBadgeItem[];
  alreadyStamped: boolean;
}> {
  const claimKey = deriveClaimKey(card);
  const cur = await loadLocalClaimsState();
  if (!claimKey) {
    return {
      logs: getActiveClaimLogs(cur.logs),
      badges: getActiveClaimBadges(cur.badges),
      alreadyStamped: false,
    };
  }

  const dateKey =
    opts.dateKey && isValidClaimDate(opts.dateKey) ? opts.dateKey : getLocalDateKey();
  const existing = cur.logs.find(
    (x) => x.claim_key === claimKey && x.claim_date === dateKey
  );
  if (existing && !existing.deleted_at) {
    return {
      logs: getActiveClaimLogs(cur.logs),
      badges: getActiveClaimBadges(cur.badges),
      alreadyStamped: true,
    };
  }

  const now = new Date().toISOString();
  const entry: ClaimLogItem = {
    claim_key: claimKey,
    claim_date: dateKey,
    source_tab: deriveClaimSourceTab(card, opts.sourceTab),
    title: card.title.slice(0, 300),
    vendor: String(card.vendor ?? '').slice(0, 120),
    url: safeUrl(card.url).slice(0, 1000),
    created_at: existing?.created_at ?? now,
    updated_at: now,
    deleted_at: null,
  };

  const nextLogs = [
    entry,
    ...cur.logs.filter((x) => !(x.claim_key === claimKey && x.claim_date === dateKey)),
  ];
  await saveLocalClaimsState({ logs: nextLogs, badges: cur.badges });

  if (opts.authenticated || opts.accessToken) {
    try {
      await fetch(`${ACCOUNT_CLAIMS_BASE}/stamp`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildClaimHeaders(opts.accessToken),
        body: JSON.stringify(entry),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Local stamp remains queued for next sync
    }
  }

  return {
    logs: getActiveClaimLogs(nextLogs),
    badges: getActiveClaimBadges(cur.badges),
    alreadyStamped: false,
  };
}

export async function unstampClaim(
  claimKey: string,
  dateKey: string,
  opts: { accessToken?: string; authenticated?: boolean } = {}
): Promise<{ logs: ClaimLogItem[]; badges: ClaimBadgeItem[] }> {
  const cur = await loadLocalClaimsState();
  const now = new Date().toISOString();
  let changed = false;

  const nextLogs = cur.logs.map((x) => {
    if (x.claim_key === claimKey && x.claim_date === dateKey && !x.deleted_at) {
      changed = true;
      return { ...x, deleted_at: now, updated_at: now };
    }
    return x;
  });

  if (changed) {
    await saveLocalClaimsState({ logs: nextLogs, badges: cur.badges });
  }

  if (opts.authenticated || opts.accessToken) {
    try {
      await fetch(`${ACCOUNT_CLAIMS_BASE}/unstamp`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildClaimHeaders(opts.accessToken),
        body: JSON.stringify({ claim_key: claimKey, claim_date: dateKey }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Soft-deleted tombstone remains for next sync
    }
  }

  return {
    logs: getActiveClaimLogs(nextLogs),
    badges: getActiveClaimBadges(cur.badges),
  };
}

export async function setClaimBadgeMode(
  target: ClaimBadgeTarget,
  badgeMode: ClaimBadgeMode,
  opts: { accessToken?: string; authenticated?: boolean } = {}
): Promise<{ logs: ClaimLogItem[]; badges: ClaimBadgeItem[] }> {
  const cur = await loadLocalClaimsState();
  const claimKey = sanitizeClaimKey(target.claim_key);
  if (!claimKey) {
    return {
      logs: getActiveClaimLogs(cur.logs),
      badges: getActiveClaimBadges(cur.badges),
    };
  }

  const now = new Date().toISOString();
  const existing = cur.badges.find((x) => x.claim_key === claimKey);
  const entry: ClaimBadgeItem = {
    claim_key: claimKey,
    badge_mode: badgeMode,
    source_tab: target.source_tab || existing?.source_tab || '',
    title: (target.title || existing?.title || '').slice(0, 300),
    vendor: (target.vendor || existing?.vendor || '').slice(0, 120),
    url: safeUrl(target.url || existing?.url || '').slice(0, 1000),
    created_at: existing?.created_at ?? now,
    updated_at: now,
    deleted_at: null,
  };

  const nextBadges = [entry, ...cur.badges.filter((x) => x.claim_key !== claimKey)];
  await saveLocalClaimsState({ logs: cur.logs, badges: nextBadges });

  if (opts.authenticated || opts.accessToken) {
    try {
      await fetch(`${ACCOUNT_CLAIMS_BASE}/badge`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: buildClaimHeaders(opts.accessToken),
        body: JSON.stringify(entry),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Local badge change remains queued for next sync
    }
  }

  return {
    logs: getActiveClaimLogs(cur.logs),
    badges: getActiveClaimBadges(nextBadges),
  };
}

export async function syncClaimsWithAccount(accessToken?: string): Promise<{
  logs: ClaimLogItem[];
  badges: ClaimBadgeItem[];
  synced: boolean;
  unavailable?: boolean;
}> {
  const cur = await loadLocalClaimsState();
  try {
    const resp = await fetch(`${ACCOUNT_CLAIMS_BASE}/sync`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: buildClaimHeaders(accessToken),
      body: JSON.stringify({ logs: cur.logs, badges: cur.badges }),
      signal: AbortSignal.timeout(10000),
    });
    if (resp.status === 404) {
      return {
        logs: getActiveClaimLogs(cur.logs),
        badges: getActiveClaimBadges(cur.badges),
        synced: false,
        unavailable: true,
      };
    }
    if (!resp.ok) {
      return {
        logs: getActiveClaimLogs(cur.logs),
        badges: getActiveClaimBadges(cur.badges),
        synced: false,
      };
    }
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      logs?: ClaimLogItem[];
      badges?: ClaimBadgeItem[];
    };
    if (Array.isArray(data.logs) && Array.isArray(data.badges)) {
      await saveLocalClaimsState({ logs: data.logs, badges: data.badges });
      return {
        logs: getActiveClaimLogs(data.logs),
        badges: getActiveClaimBadges(data.badges),
        synced: true,
      };
    }
  } catch {
    // Keep local claim logs and badges when offline or server unavailable
  }
  return {
    logs: getActiveClaimLogs(cur.logs),
    badges: getActiveClaimBadges(cur.badges),
    synced: false,
  };
}
