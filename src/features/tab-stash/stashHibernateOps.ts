import { loadStashGroups, normalizeStashUrlKey, normalizeStashableUrl, saveStashGroups } from './storage';
import type { StashedTabItem, StashGroup } from './types';

export interface HibernateTabsResult {
  chromeGroupId?: number;
  liveTabIdByOldId: Map<number, number>;
  hibernatedCount: number;
  createdSafetyTab: boolean;
}

export const UNIFIED_HIBERNATE_GROUP_TITLE = '📦 休眠收纳';

export function isLalyHibernateGroupTitle(title?: string | null): boolean {
  return String(title ?? '').trim().startsWith('📦');
}

/** Find an existing unified Laly hibernate tab group in the target Chrome window. */
export async function findWindowHibernateChromeGroupId(
  windowId?: number
): Promise<number | undefined> {
  if (typeof chrome === 'undefined' || typeof chrome.tabGroups?.query !== 'function') {
    return undefined;
  }
  try {
    const groups = await chrome.tabGroups.query(
      typeof windowId === 'number' ? { windowId } : {}
    );
    const match = groups.find((g) => isLalyHibernateGroupTitle(g.title));
    return typeof match?.id === 'number' && match.id >= 0 ? match.id : undefined;
  } catch {
    return undefined;
  }
}

async function ensureActiveFocusSafe(
  tabsApi: typeof chrome.tabs,
  allWindowTabs: chrome.tabs.Tab[],
  targetIdSet: Set<number>
): Promise<boolean> {
  const activeTarget = allWindowTabs.find(
    (t) => typeof t.id === 'number' && targetIdSet.has(t.id) && t.active
  );
  if (!activeTarget) return false;

  const targetWindowId = activeTarget.windowId;
  const candidate = allWindowTabs.find(
    (t) =>
      typeof t.id === 'number' &&
      !targetIdSet.has(t.id) &&
      (targetWindowId === undefined || t.windowId === targetWindowId)
  );
  if (candidate && typeof candidate.id === 'number' && typeof tabsApi.update === 'function') {
    await tabsApi.update(candidate.id, { active: true }).catch(() => undefined);
    return false;
  }

  await tabsApi.create({
    ...(typeof targetWindowId === 'number' ? { windowId: targetWindowId } : {}),
    active: true,
  });
  return true;
}

/**
 * Group target live tabs into a collapsed Chrome tab group and discard them so
 * cookies, sessionStorage, and back/forward history stay intact with near-zero RAM.
 */
export async function hibernateTabsInBrowser(
  tabsApi: typeof chrome.tabs,
  allWindowTabs: chrome.tabs.Tab[],
  eligibleTabs: Array<Pick<chrome.tabs.Tab, 'id' | 'windowId' | 'active'>>,
  options?: { groupTitle?: string; existingChromeGroupId?: number; now?: number }
): Promise<HibernateTabsResult> {
  const targetIds = eligibleTabs
    .map((t) => t.id)
    .filter((id): id is number => typeof id === 'number' && id > 0);
  const liveTabIdByOldId = new Map<number, number>();
  if (targetIds.length === 0) {
    return { liveTabIdByOldId, hibernatedCount: 0, createdSafetyTab: false };
  }

  const targetIdSet = new Set<number>(targetIds);
  const createdSafetyTab = await ensureActiveFocusSafe(tabsApi, allWindowTabs, targetIdSet);

  let chromeGroupId: number | undefined;
  const windowId = eligibleTabs[0]?.windowId ?? allWindowTabs[0]?.windowId;
  if (typeof tabsApi.group === 'function') {
    let existingGroupId = options?.existingChromeGroupId;
    let foundUnifiedGroup = false;
    if (existingGroupId === undefined) {
      existingGroupId = await findWindowHibernateChromeGroupId(windowId);
      foundUnifiedGroup = existingGroupId !== undefined;
    }
    if (typeof existingGroupId === 'number' && existingGroupId >= 0) {
      try {
        chromeGroupId = await tabsApi.group({
          tabIds: targetIds as [number, ...number[]],
          groupId: existingGroupId,
        });
      } catch {
        chromeGroupId = undefined;
      }
    }
    if (chromeGroupId === undefined) {
      try {
        chromeGroupId = await tabsApi.group({
          tabIds: targetIds as [number, ...number[]],
          ...(typeof windowId === 'number' ? { createProperties: { windowId } } : {}),
        });
      } catch {
        chromeGroupId = undefined;
      }
    }

    if (
      typeof chromeGroupId === 'number' &&
      typeof chrome !== 'undefined' &&
      typeof chrome.tabGroups?.update === 'function'
    ) {
      const title = foundUnifiedGroup
        ? UNIFIED_HIBERNATE_GROUP_TITLE
        : options?.groupTitle?.trim() || UNIFIED_HIBERNATE_GROUP_TITLE;
      await chrome.tabGroups
        .update(chromeGroupId, { collapsed: true, title, color: 'grey' })
        .catch(() => undefined);
    }
  }

  let hibernatedCount = 0;
  for (const oldId of targetIds) {
    let nextId = oldId;
    if (typeof tabsApi.discard === 'function') {
      try {
        const discarded = await tabsApi.discard(oldId);
        if (discarded && typeof discarded.id === 'number' && discarded.id > 0) {
          nextId = discarded.id;
        }
        hibernatedCount += 1;
      } catch {
        // Tab might already be discarded or protected; still track live ID if still open
      }
    }
    liveTabIdByOldId.set(oldId, nextId);
  }

  return {
    ...(typeof chromeGroupId === 'number' ? { chromeGroupId } : {}),
    liveTabIdByOldId,
    hibernatedCount,
    createdSafetyTab,
  };
  void options?.now;
}

/**
 * Wake a hibernated live tab in-place (preserving sessionStorage & history) when still
 * present in Chrome; otherwise fall back cleanly to creating a fresh tab.
 */
export async function restoreOrWakeStashItemTab(
  tabsApi: typeof chrome.tabs,
  item: StashedTabItem,
  options?: { active?: boolean }
): Promise<{ wokeLive: boolean }> {
  const safeUrl = normalizeStashableUrl(item.url);
  if (!safeUrl) {
    throw new Error('Cannot restore invalid stash URL');
  }
  const active = Boolean(options?.active);
  const expectedKey = normalizeStashUrlKey(safeUrl);

  if (
    item.hibernated &&
    typeof item.liveTabId === 'number' &&
    item.liveTabId > 0 &&
    typeof tabsApi.get === 'function'
  ) {
    try {
      const liveTab = await tabsApi.get(item.liveTabId);
      const liveUrl = normalizeStashableUrl(liveTab?.url || liveTab?.pendingUrl || '');
      if (liveTab && liveUrl && normalizeStashUrlKey(liveUrl) === expectedKey) {
        if (typeof tabsApi.ungroup === 'function') {
          await tabsApi.ungroup(item.liveTabId).catch(() => undefined);
        }
        if (typeof tabsApi.update === 'function' && active) {
          await tabsApi.update(item.liveTabId, { active: true }).catch(() => undefined);
        }
        return { wokeLive: true };
      }
    } catch {
      // Live tab no longer exists; fall through to create
    }
  }

  await tabsApi.create({ url: safeUrl, active });
  return { wokeLive: false };
}

/**
 * Strategy A on delete: detach hibernated tabs from their stash tab group without
 * closing the user's live browser tabs.
 */
export async function detachHibernatedItemsOnDelete(items: StashedTabItem[]): Promise<void> {
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.ungroup !== 'function') return;
  const liveIds = Array.from(
    new Set(
      items
        .map((it) => (it.hibernated ? it.liveTabId : undefined))
        .filter((id): id is number => typeof id === 'number' && id > 0)
    )
  );
  if (liveIds.length === 0) return;
  try {
    await chrome.tabs.ungroup(liveIds as [number, ...number[]]);
  } catch {
    for (const id of liveIds) {
      await chrome.tabs.ungroup(id).catch(() => undefined);
    }
  }
}

export function clearHibernationMarks(
  groups: StashGroup[],
  groupId: string,
  itemIds: Set<string>
): StashGroup[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group;
    const nextTabs = group.tabs.map((item) => {
      if (!itemIds.has(item.id) || (!item.hibernated && !item.liveTabId)) return item;
      const copy = { ...item };
      delete copy.hibernated;
      delete copy.liveTabId;
      return copy;
    });
    const stillHibernated = nextTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
    return {
      ...group,
      tabs: nextTabs,
      hibernated: stillHibernated ? true : undefined,
      chromeGroupId: stillHibernated ? group.chromeGroupId : undefined,
    };
  });
}

/** Clear stale hibernated/liveTabId flags when live browser tabs were closed externally. */
export async function reconcileHibernatedGroups(
  existingGroups?: StashGroup[]
): Promise<{ groups: StashGroup[]; changed: boolean }> {
  const groups = existingGroups ?? (await loadStashGroups());
  const hasHibernated = groups.some((g) => g.tabs.some((t) => Boolean(t.hibernated && t.liveTabId)));
  if (!hasHibernated || typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
    return { groups, changed: false };
  }

  let openTabs: chrome.tabs.Tab[] = [];
  try {
    openTabs = await chrome.tabs.query({});
  } catch {
    return { groups, changed: false };
  }

  const openIdSet = new Set(
    openTabs.map((t) => t.id).filter((id): id is number => typeof id === 'number' && id > 0)
  );
  let changed = false;

  const nextGroups = groups.map((group) => {
    let groupChanged = false;
    const nextTabs = group.tabs.map((item) => {
      if (item.hibernated && typeof item.liveTabId === 'number' && !openIdSet.has(item.liveTabId)) {
        changed = true;
        groupChanged = true;
        const copy = { ...item };
        delete copy.hibernated;
        delete copy.liveTabId;
        return copy;
      }
      return item;
    });
    const stillHibernated = nextTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
    if (!groupChanged && Boolean(group.hibernated) === stillHibernated) {
      return group;
    }
    changed = true;
    return {
      ...group,
      tabs: nextTabs,
      hibernated: stillHibernated ? true : undefined,
      chromeGroupId: stillHibernated ? group.chromeGroupId : undefined,
    };
  });

  if (!changed) {
    return { groups, changed: false };
  }
  const saved = await saveStashGroups(nextGroups);
  return { groups: saved, changed: true };
}

/** Collect live Chrome tab IDs currently tracked as hibernated across all stash groups. */
export function collectHibernatedLiveTabIds(groups: StashGroup[]): Set<number> {
  const ids = new Set<number>();
  for (const group of groups) {
    for (const item of group.tabs) {
      if (item.hibernated && typeof item.liveTabId === 'number' && item.liveTabId > 0) {
        ids.add(item.liveTabId);
      }
    }
  }
  return ids;
}
