import { storageGet, storageSet } from './cache';
import {
  ACCOUNT_FOLLOWS_BASE,
  fetchAllFollows,
  loadLocalFollowsByType,
  toggleUnifiedFollow,
} from './follows';

export const DEAL_RESETS_PLATFORMS_API = 'https://lalyvip.com/deal/api/resets/platforms';
export const DEAL_RESETS_EVENTS_BASE = 'https://lalyvip.com/deal/api/resets/events';
export const DEAL_RESETS_CALENDAR_ICS_URL = 'https://lalyvip.com/deal/api/resets/calendar.ics';
export const ACCOUNT_RESET_SUBS_BASE = ACCOUNT_FOLLOWS_BASE;
export const LOCAL_RESET_SUBS_KEY = 'laly_radar_reset_subs_v1';
export const LOCAL_RESET_VOTES_KEY = 'laly_radar_reset_votes_v1';

export interface ResetPlatformStatus {
  key: string;
  name: string;
  status: 'landed' | 'pending' | 'steady' | string;
  statusLabel?: string;
  windowText?: string;
  plans?: string;
  lastResetLabel?: string;
}

export type ResetVoteChoice = 'yes' | 'no' | 'none';

export interface ResetVoteEntry {
  myVote?: 'yes' | 'no';
  yesCount?: number;
  noCount?: number;
}

function unwrapData<T extends object>(raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {} as T;
  const obj = raw as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    return obj.data as T;
  }
  return obj as T;
}

export async function fetchResetPlatforms(): Promise<{
  items: ResetPlatformStatus[];
  fromServer: boolean;
}> {
  try {
    const res = await fetch(DEAL_RESETS_PLATFORMS_API, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { items: [], fromServer: false };
    }
    const json = unwrapData<{ items?: unknown[]; platforms?: unknown[] }>(await res.json());
    const rawList = Array.isArray(json.items)
      ? json.items
      : Array.isArray(json.platforms)
        ? json.platforms
        : [];
    const items = rawList
      .map((row): ResetPlatformStatus | null => {
        if (!row || typeof row !== 'object') return null;
        const r = row as Record<string, unknown>;
        const key = String(r.key ?? r.product_key ?? r.id ?? '').trim();
        const name = String(r.name ?? r.product_name ?? key).trim();
        if (!key || !name) return null;
        return {
          key,
          name,
          status: String(r.status ?? 'steady').trim(),
          statusLabel:
            typeof (r.statusLabel ?? r.status_label) === 'string'
              ? String(r.statusLabel ?? r.status_label).trim()
              : undefined,
          windowText:
            typeof (r.windowText ?? r.window_text ?? r.window_rule) === 'string'
              ? String(r.windowText ?? r.window_text ?? r.window_rule).trim()
              : undefined,
          plans: typeof r.plans === 'string' ? r.plans.trim() : undefined,
          lastResetLabel:
            typeof (r.lastResetLabel ?? r.last_reset_label) === 'string'
              ? String(r.lastResetLabel ?? r.last_reset_label).trim()
              : undefined,
        };
      })
      .filter((x): x is ResetPlatformStatus => x !== null);
    return { items, fromServer: true };
  } catch {
    return { items: [], fromServer: false };
  }
}

export async function loadLocalResetSubscriptions(): Promise<string[]> {
  return loadLocalFollowsByType('reset_product');
}

export async function fetchResetSubscriptions(
  accessToken?: string
): Promise<{ keys: string[]; cloudAvailable: boolean }> {
  const res = await fetchAllFollows(accessToken);
  return { keys: res.reset_products, cloudAvailable: res.cloudAvailable };
}

export async function toggleResetSubscription(
  productKey: string,
  currentlySubscribed: boolean,
  accessToken?: string
): Promise<{ keys: string[]; subscribed: boolean; syncedCloud: boolean }> {
  const res = await toggleUnifiedFollow(
    'reset_product',
    productKey,
    currentlySubscribed,
    accessToken
  );
  return { keys: res.keys, subscribed: res.following, syncedCloud: res.syncedCloud };
}

export async function loadLocalResetVotes(): Promise<Record<string, ResetVoteEntry>> {
  const raw = await storageGet<unknown>(LOCAL_RESET_VOTES_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, ResetVoteEntry>;
}

export async function submitResetEventVote(
  eventId: string,
  vote: ResetVoteChoice,
  accessToken?: string
): Promise<{
  ok: boolean;
  reason?: 'auth_required' | 'network_error';
  myVote?: 'yes' | 'no';
  yesCount?: number;
  noCount?: number;
}> {
  if (!accessToken) {
    return { ok: false, reason: 'auth_required' };
  }
  const cleanId = String(eventId ?? '').replace(/^reset:/, '').trim();
  if (!cleanId) {
    return { ok: false, reason: 'network_error' };
  }

  try {
    const res = await fetch(
      `${DEAL_RESETS_EVENTS_BASE}/${encodeURIComponent(cleanId)}/vote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify({ vote }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: 'auth_required' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'network_error' };
    }
    const json = unwrapData<{
      yes_count?: number;
      yesCount?: number;
      no_count?: number;
      noCount?: number;
      my_vote?: 'yes' | 'no' | null;
      myVote?: 'yes' | 'no' | null;
    }>(await res.json());
    const yesCount = Number(json.yesCount ?? json.yes_count ?? 0);
    const noCount = Number(json.noCount ?? json.no_count ?? 0);
    const rawMyVote = json.myVote ?? json.my_vote ?? (vote === 'none' ? undefined : vote);
    const myVote = rawMyVote === 'yes' || rawMyVote === 'no' ? rawMyVote : undefined;

    const map = await loadLocalResetVotes();
    map[cleanId] = {
      myVote,
      yesCount: Number.isFinite(yesCount) ? yesCount : undefined,
      noCount: Number.isFinite(noCount) ? noCount : undefined,
    };
    await storageSet(LOCAL_RESET_VOTES_KEY, map);

    return {
      ok: true,
      myVote,
      yesCount: map[cleanId].yesCount,
      noCount: map[cleanId].noCount,
    };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}
