import { storageGet, storageSet } from './cache';
import type { ApiEnvelope, FollowTargetType, FollowsResponseV2 } from '../types/contracts';

export type { FollowTargetType };

export const ACCOUNT_FOLLOWS_BASE = 'https://lalyvip.com/account/api/me/follows';

export const LOCAL_GITHUB_FOLLOWS_KEY = 'laly_radar_github_follows_v1';

const LOCAL_KEY_BY_TYPE: Record<FollowTargetType, string> = {
  ai_news_event: 'laly_radar_event_follows_v1',
  reset_product: 'laly_radar_reset_subs_v1',
  github_repo: LOCAL_GITHUB_FOLLOWS_KEY,
};

export interface AllFollowsState extends FollowsResponseV2 {
  cloudAvailable: boolean;
}

function normalizeFollowList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const val =
      item && typeof item === 'object'
        ? String(
            (item as Record<string, unknown>).target_key ??
              (item as Record<string, unknown>).key ??
              (item as Record<string, unknown>).id ??
              ''
          ).trim()
        : String(item ?? '').trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

export async function loadLocalFollowsByType(targetType: FollowTargetType): Promise<string[]> {
  const raw = await storageGet<unknown>(LOCAL_KEY_BY_TYPE[targetType]);
  return normalizeFollowList(raw);
}

export async function saveLocalFollowsByType(
  targetType: FollowTargetType,
  keys: string[]
): Promise<string[]> {
  const clean = normalizeFollowList(keys);
  await storageSet(LOCAL_KEY_BY_TYPE[targetType], clean);
  return clean;
}

export async function fetchAllFollows(accessToken?: string): Promise<AllFollowsState> {
  const [localEvents, localResets, localRepos] = await Promise.all([
    loadLocalFollowsByType('ai_news_event'),
    loadLocalFollowsByType('reset_product'),
    loadLocalFollowsByType('github_repo'),
  ]);
  if (!accessToken) {
    return {
      ai_news_events: localEvents,
      reset_products: localResets,
      github_repos: localRepos,
      cloudAvailable: false,
    };
  }
  try {
    const res = await fetch(ACCOUNT_FOLLOWS_BASE, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        ai_news_events: localEvents,
        reset_products: localResets,
        github_repos: localRepos,
        cloudAvailable: false,
      };
    }
    const raw = (await res.json()) as ApiEnvelope<Partial<FollowsResponseV2>> &
      Partial<FollowsResponseV2>;
    const payload =
      raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? raw.data
        : raw;

    const events = Array.isArray(payload.ai_news_events)
      ? normalizeFollowList(payload.ai_news_events)
      : localEvents;
    const resets = Array.isArray(payload.reset_products)
      ? normalizeFollowList(payload.reset_products)
      : localResets;
    const repos = Array.isArray(payload.github_repos)
      ? normalizeFollowList(payload.github_repos)
      : localRepos;

    await Promise.all([
      saveLocalFollowsByType('ai_news_event', events),
      saveLocalFollowsByType('reset_product', resets),
      saveLocalFollowsByType('github_repo', repos),
    ]);

    return {
      ai_news_events: events,
      reset_products: resets,
      github_repos: repos,
      cloudAvailable: true,
    };
  } catch {
    return {
      ai_news_events: localEvents,
      reset_products: localResets,
      github_repos: localRepos,
      cloudAvailable: false,
    };
  }
}

export async function toggleUnifiedFollow(
  targetType: FollowTargetType,
  targetKey: string,
  currentlyFollowing: boolean,
  accessToken?: string
): Promise<{ keys: string[]; following: boolean; syncedCloud: boolean }> {
  const cleanKey = String(targetKey ?? '').trim();
  const local = await loadLocalFollowsByType(targetType);
  const nextFollowing = !currentlyFollowing;
  const set = new Set(local);
  if (cleanKey) {
    if (nextFollowing) set.add(cleanKey);
    else set.delete(cleanKey);
  }
  const nextKeys = await saveLocalFollowsByType(targetType, Array.from(set));

  if (!accessToken || !cleanKey) {
    return { keys: nextKeys, following: nextFollowing, syncedCloud: false };
  }

  try {
    const res = await fetch(ACCOUNT_FOLLOWS_BASE, {
      method: nextFollowing ? 'POST' : 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify({
        target_type: targetType,
        target_key: cleanKey,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return { keys: nextKeys, following: nextFollowing, syncedCloud: res.ok };
  } catch {
    return { keys: nextKeys, following: nextFollowing, syncedCloud: false };
  }
}
