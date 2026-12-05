import { extractTabHostname } from '../browser-tools/activity';
import { enqueueStashMutation, ensureChromeTabsApi, isTabEligibleForStash } from './stashChromeOps';
import {
  clearHibernationMarks,
  collectHibernatedLiveTabIds,
  hibernateTabsInBrowser,
  isLalyHibernateGroupTitle,
  UNIFIED_HIBERNATE_GROUP_TITLE,
} from './stashHibernateOps';
import {
  createStashId,
  loadStashGroups,
  loadTabStashPrefs,
  normalizeStashableUrl,
  sanitizeFavIconUrl,
  saveStashGroups,
} from './storage';
import type { StashActionMode, StashedTabItem, StashGroup } from './types';

export interface WindowChromeTabGroup {
  id: number;
  title: string;
  color: string;
  collapsed: boolean;
  tabCount: number;
  eligibleTabIds: number[];
  isLalyHibernate: boolean;
  untrackedCount: number;
}

/** List Chrome native tab groups in the active window alongside untracked hibernate tabs. */
export async function listCurrentWindowChromeGroups(): Promise<WindowChromeTabGroup[]> {
  if (
    typeof chrome === 'undefined' ||
    typeof chrome.tabs?.query !== 'function' ||
    typeof chrome.tabGroups?.query !== 'function'
  ) {
    return [];
  }
  try {
    const [tabs, existingGroups] = await Promise.all([
      chrome.tabs.query({ currentWindow: true }),
      loadStashGroups().catch(() => [] as StashGroup[]),
    ]);
    const windowId = tabs[0]?.windowId;
    const rawGroups = await chrome.tabGroups.query(
      typeof windowId === 'number' ? { windowId } : {}
    );
    const trackedLiveIds = collectHibernatedLiveTabIds(existingGroups);
    const tabsByGroup = new Map<number, chrome.tabs.Tab[]>();
    for (const tab of tabs) {
      if (typeof tab.groupId !== 'number' || tab.groupId < 0) continue;
      const bucket = tabsByGroup.get(tab.groupId) ?? [];
      bucket.push(tab);
      tabsByGroup.set(tab.groupId, bucket);
    }

    const out: WindowChromeTabGroup[] = [];
    for (const g of rawGroups) {
      const groupTabs = tabsByGroup.get(g.id) ?? [];
      if (groupTabs.length === 0) continue;
      const isHib = isLalyHibernateGroupTitle(g.title);
      const eligibleTabIds = groupTabs
        .filter((t) => isTabEligibleForStash(t, 'all'))
        .map((t) => t.id)
        .filter((id): id is number => typeof id === 'number');
      const untrackedCount = isHib
        ? eligibleTabIds.filter((id) => !trackedLiveIds.has(id)).length
        : 0;
      out.push({
        id: g.id,
        title: String(g.title ?? '').trim(),
        color: String(g.color ?? 'grey'),
        collapsed: Boolean(g.collapsed),
        tabCount: groupTabs.length,
        eligibleTabIds,
        isLalyHibernate: isHib,
        untrackedCount,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Expand or collapse a Chrome native tab group, focusing its first tab when expanded. */
export async function toggleChromeTabGroupCollapsed(
  groupId: number,
  collapsed: boolean
): Promise<void> {
  if (typeof chrome === 'undefined' || typeof chrome.tabGroups?.update !== 'function') return;
  await chrome.tabGroups.update(groupId, { collapsed }).catch(() => undefined);
  if (!collapsed && typeof chrome.tabs?.query === 'function') {
    const groupTabs = await chrome.tabs.query({ groupId }).catch(() => [] as chrome.tabs.Tab[]);
    const firstId = groupTabs.find((t) => typeof t.id === 'number' && t.id > 0)?.id;
    if (firstId !== undefined && typeof chrome.tabs?.update === 'function') {
      await chrome.tabs.update(firstId, { active: true }).catch(() => undefined);
    }
  }
}

/** Archive an entire Chrome native tab group into Tab Stash, preserving its group title. */
export function stashWholeChromeGroup(
  chromeGroupId: number,
  groupTitle: string,
  stashMode?: StashActionMode
): Promise<{ groups: StashGroup[]; stashedCount: number }> {
  return enqueueStashMutation(async () => {
    const tabsApi = ensureChromeTabsApi();
    const [allWindowTabs, existingGroups, prefs] = await Promise.all([
      tabsApi.query({ currentWindow: true }),
      loadStashGroups(),
      loadTabStashPrefs(),
    ]);
    const effectiveMode = stashMode ?? prefs.stashMode;
    const now = Date.now();
    const eligible = allWindowTabs.filter(
      (t): t is chrome.tabs.Tab & { id: number } =>
        t.groupId === chromeGroupId && isTabEligibleForStash(t, 'all') && typeof t.id === 'number'
    );
    if (eligible.length === 0) {
      return { groups: existingGroups, stashedCount: 0 };
    }

    const items: StashedTabItem[] = eligible.map((tab) => {
      const resolvedUrl = normalizeStashableUrl(tab.url || tab.pendingUrl || '')!;
      const favIconUrl = sanitizeFavIconUrl(tab.favIconUrl);
      return {
        id: createStashId('tab'),
        url: resolvedUrl,
        title: String(tab.title ?? '').trim() || extractTabHostname(resolvedUrl) || resolvedUrl,
        stashedAt: now,
        ...(favIconUrl ? { favIconUrl } : {}),
      };
    });

    let hibChromeGroupId: number | undefined;
    if (effectiveMode === 'hibernate') {
      const hibRes = await hibernateTabsInBrowser(tabsApi, allWindowTabs, eligible, { now });
      hibChromeGroupId = hibRes.chromeGroupId;
      eligible.forEach((tab, idx) => {
        const nextId = hibRes.liveTabIdByOldId.get(tab.id);
        if (nextId !== undefined) {
          items[idx].liveTabId = nextId;
          items[idx].hibernated = true;
        }
      });
    } else {
      const targetIds = eligible.map((t) => t.id);
      const idSet = new Set(targetIds);
      const remaining = allWindowTabs.filter((t) => typeof t.id === 'number' && !idSet.has(t.id));
      if (remaining.length === 0) {
        const windowId = eligible[0]?.windowId ?? allWindowTabs[0]?.windowId;
        await tabsApi.create({
          ...(typeof windowId === 'number' ? { windowId } : {}),
          active: true,
        });
      }
      await tabsApi.remove(targetIds);
    }

    const created: StashGroup = {
      id: createStashId('grp'),
      name: groupTitle.trim(),
      createdAt: now,
      locked: false,
      tabs: items,
      ...(effectiveMode === 'hibernate'
        ? { hibernated: true, ...(hibChromeGroupId !== undefined ? { chromeGroupId: hibChromeGroupId } : {}) }
        : {}),
    };
    const saved = await saveStashGroups([created, ...existingGroups]);
    return { groups: saved, stashedCount: items.length };
  });
}

/**
 * Merge multiple legacy `📦 ...` Chrome hibernate groups in the active window into
 * one collapsed `📦 休眠收纳` group and adopt any untracked tabs into StashGroups.
 */
export function consolidateChromeHibernateGroups(): Promise<{
  groups: StashGroup[];
  mergedGroupCount: number;
  adoptedTabCount: number;
}> {
  return enqueueStashMutation(async () => {
    const existingGroups = await loadStashGroups();
    if (
      typeof chrome === 'undefined' ||
      typeof chrome.tabs?.query !== 'function' ||
      typeof chrome.tabGroups?.query !== 'function'
    ) {
      return { groups: existingGroups, mergedGroupCount: 0, adoptedTabCount: 0 };
    }

    const allWindowTabs = await chrome.tabs.query({ currentWindow: true });
    const windowId = allWindowTabs[0]?.windowId;
    const chromeGroups = await chrome.tabGroups.query(
      typeof windowId === 'number' ? { windowId } : {}
    );
    const hibGroups = chromeGroups.filter((g) => isLalyHibernateGroupTitle(g.title));
    if (hibGroups.length === 0) {
      return { groups: existingGroups, mergedGroupCount: 0, adoptedTabCount: 0 };
    }

    const primaryId = hibGroups[0].id;
    const hibTitleById = new Map<number, string>(
      hibGroups.map((g) => [g.id, String(g.title ?? '').trim() || UNIFIED_HIBERNATE_GROUP_TITLE])
    );

    let mergedGroupCount = 0;
    for (const extra of hibGroups.slice(1)) {
      const moveIds = allWindowTabs
        .filter((t) => t.groupId === extra.id && typeof t.id === 'number' && t.id > 0)
        .map((t) => t.id as number);
      if (moveIds.length > 0 && typeof chrome.tabs.group === 'function') {
        await chrome.tabs
          .group({ tabIds: moveIds as [number, ...number[]], groupId: primaryId })
          .catch(() => undefined);
      }
      mergedGroupCount += 1;
    }

    if (typeof chrome.tabGroups.update === 'function') {
      await chrome.tabGroups
        .update(primaryId, { title: UNIFIED_HIBERNATE_GROUP_TITLE, collapsed: true, color: 'grey' })
        .catch(() => undefined);
    }

    const trackedLiveIds = collectHibernatedLiveTabIds(existingGroups);
    const hibWindowTabs = allWindowTabs.filter(
      (t) => typeof t.groupId === 'number' && hibTitleById.has(t.groupId) && typeof t.id === 'number'
    );

    const newLiveIdByOldId = new Map<number, number>();
    for (const tab of hibWindowTabs) {
      const oldId = tab.id as number;
      let nextId = oldId;
      if (!tab.discarded && typeof chrome.tabs.discard === 'function') {
        try {
          const discarded = await chrome.tabs.discard(oldId);
          if (discarded && typeof discarded.id === 'number' && discarded.id > 0) {
            nextId = discarded.id;
          }
        } catch {
          // Ignore non-discardable tab
        }
      }
      newLiveIdByOldId.set(oldId, nextId);
    }

    const updatedGroups = existingGroups.map((group) => {
      const hasMergedGroup =
        typeof group.chromeGroupId === 'number' && hibTitleById.has(group.chromeGroupId);
      const nextTabs = group.tabs.map((item) => {
        if (!item.hibernated || typeof item.liveTabId !== 'number') return item;
        const replacedId = newLiveIdByOldId.get(item.liveTabId);
        return replacedId !== undefined && replacedId !== item.liveTabId
          ? { ...item, liveTabId: replacedId }
          : item;
      });
      return hasMergedGroup || group.hibernated
        ? { ...group, tabs: nextTabs, chromeGroupId: primaryId }
        : group;
    });

    const adoptedByChromeGroup = new Map<number, StashedTabItem[]>();
    const now = Date.now();
    for (const tab of hibWindowTabs) {
      const oldId = tab.id as number;
      if (trackedLiveIds.has(oldId)) continue;
      const resolvedUrl = normalizeStashableUrl(tab.url || tab.pendingUrl || '');
      if (!resolvedUrl) continue;
      const origGroupId = tab.groupId as number;
      const favIconUrl = sanitizeFavIconUrl(tab.favIconUrl);
      const bucket = adoptedByChromeGroup.get(origGroupId) ?? [];
      bucket.push({
        id: createStashId('tab'),
        url: resolvedUrl,
        title: String(tab.title ?? '').trim() || extractTabHostname(resolvedUrl) || resolvedUrl,
        stashedAt: now,
        liveTabId: newLiveIdByOldId.get(oldId) ?? oldId,
        hibernated: true,
        ...(favIconUrl ? { favIconUrl } : {}),
      });
      adoptedByChromeGroup.set(origGroupId, bucket);
    }

    const adoptedGroups: StashGroup[] = [];
    let adoptedTabCount = 0;
    adoptedByChromeGroup.forEach((items, origGid) => {
      if (items.length === 0) return;
      adoptedTabCount += items.length;
      const origTitle = hibTitleById.get(origGid) || UNIFIED_HIBERNATE_GROUP_TITLE;
      adoptedGroups.push({
        id: createStashId('grp'),
        name: origTitle === UNIFIED_HIBERNATE_GROUP_TITLE ? '' : origTitle,
        createdAt: now,
        locked: false,
        tabs: items,
        hibernated: true,
        chromeGroupId: primaryId,
      });
    });

    const saved = await saveStashGroups([...adoptedGroups, ...updatedGroups]);
    return { groups: saved, mergedGroupCount, adoptedTabCount };
  });
}

/** Close a group's hibernated Chrome live tabs while keeping the saved StashGroup record. */
export function convertHibernatedGroupToColdStash(
  groupId: string
): Promise<{ groups: StashGroup[]; closedCount: number }> {
  return enqueueStashMutation(async () => {
    const groups = await loadStashGroups();
    const target = groups.find((g) => g.id === groupId);
    if (!target) return { groups, closedCount: 0 };

    const hibLiveIds = target.tabs
      .map((t) => (t.hibernated ? t.liveTabId : undefined))
      .filter((id): id is number => typeof id === 'number' && id > 0);

    let closedCount = 0;
    if (
      hibLiveIds.length > 0 &&
      typeof chrome !== 'undefined' &&
      typeof chrome.tabs?.query === 'function' &&
      typeof chrome.tabs?.remove === 'function'
    ) {
      const openTabs = await chrome.tabs.query({}).catch(() => [] as chrome.tabs.Tab[]);
      const closeSet = new Set(hibLiveIds);
      const liveMatches = openTabs.filter(
        (t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number' && closeSet.has(t.id)
      );
      if (liveMatches.length > 0) {
        const byWindow = new Map<number | undefined, number[]>();
        for (const t of liveMatches) {
          const list = byWindow.get(t.windowId) ?? [];
          list.push(t.id);
          byWindow.set(t.windowId, list);
        }
        for (const [winId, winCloseIds] of byWindow.entries()) {
          const winCloseSet = new Set(winCloseIds);
          const remaining = openTabs.filter(
            (t) => t.windowId === winId && typeof t.id === 'number' && !winCloseSet.has(t.id)
          );
          if (remaining.length === 0 && typeof chrome.tabs.create === 'function') {
            await chrome.tabs
              .create({ ...(typeof winId === 'number' ? { windowId: winId } : {}), active: true })
              .catch(() => undefined);
          }
        }
        await chrome.tabs.remove(liveMatches.map((t) => t.id)).catch(() => undefined);
        closedCount = liveMatches.length;
      }
    }

    const nextGroups = clearHibernationMarks(
      groups,
      groupId,
      new Set(target.tabs.map((t) => t.id))
    );
    const saved = await saveStashGroups(nextGroups);
    return { groups: saved, closedCount };
  });
}
