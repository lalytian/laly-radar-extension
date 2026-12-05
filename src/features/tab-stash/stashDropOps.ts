import { extractTabHostname } from '../browser-tools/activity';
import { resolveLiveTabsForDrop, type TabDropItem } from '../browser-tools/tabDropProtocol';
import { enqueueStashMutation } from './stashChromeOps';
import { collectHibernatedLiveTabIds, hibernateTabsInBrowser } from './stashHibernateOps';
import { collectExistingUrlKeys } from './stashParsers';
import {
  createStashId,
  loadStashGroups,
  loadTabStashPrefs,
  normalizeStashableUrl,
  normalizeStashUrlKey,
  sanitizeFavIconUrl,
  saveStashGroups,
} from './storage';
import type { StashActionMode, StashedTabItem, StashGroup } from './types';

export interface StashDropResult {
  ok: boolean;
  reason?: 'empty' | 'not_found' | 'locked';
  group: StashGroup | null;
  groups: StashGroup[];
  addedCount: number;
  skippedDuplicateCount: number;
  closedCount: number;
  hibernatedCount: number;
  createdSafetyTab: boolean;
}

export function stashDroppedItems(
  rawItems: TabDropItem[],
  options?: {
    targetGroupId?: string;
    stashMode?: StashActionMode;
    dedupe?: boolean;
    now?: number;
  }
): Promise<StashDropResult> {
  return enqueueStashMutation(async () => {
    const resolvedItems = await resolveLiveTabsForDrop(rawItems);
    const [existingGroups, prefs] = await Promise.all([
      loadStashGroups(),
      loadTabStashPrefs(),
    ]);

    const targetGroupId = options?.targetGroupId;
    const targetGroup = targetGroupId
      ? existingGroups.find((g) => g.id === targetGroupId)
      : undefined;
    if (targetGroupId && !targetGroup) {
      return {
        ok: false,
        reason: 'not_found',
        group: null,
        groups: existingGroups,
        addedCount: 0,
        skippedDuplicateCount: 0,
        closedCount: 0,
        hibernatedCount: 0,
        createdSafetyTab: false,
      };
    }
    if (targetGroup?.locked) {
      return {
        ok: false,
        reason: 'locked',
        group: targetGroup,
        groups: existingGroups,
        addedCount: 0,
        skippedDuplicateCount: 0,
        closedCount: 0,
        hibernatedCount: 0,
        createdSafetyTab: false,
      };
    }

    const effectiveMode: StashActionMode = options?.stashMode ?? prefs.stashMode;
    const useDedupe = options?.dedupe ?? prefs.dedupeOnStash;
    const now =
      typeof options?.now === 'number' && Number.isFinite(options.now)
        ? Math.trunc(options.now)
        : Date.now();

    const groupById = new Map(existingGroups.map((g) => [g.id, g]));
    const movedIdsByGroup = new Map<string, Set<string>>();
    const candidateItems = resolvedItems.filter((dropItem) => {
      if (dropItem.source === 'stashed_item' && targetGroupId && dropItem.stashGroupId === targetGroupId) {
        return false;
      }
      return true;
    });

    for (const dropItem of candidateItems) {
      if (dropItem.source !== 'stashed_item' || !dropItem.stashGroupId || !dropItem.stashItemId) continue;
      const srcGroup = groupById.get(dropItem.stashGroupId);
      if (!srcGroup || srcGroup.locked) continue;
      const existsInSrc = srcGroup.tabs.some((t) => t.id === dropItem.stashItemId);
      if (!existsInSrc) continue;
      let set = movedIdsByGroup.get(srcGroup.id);
      if (!set) {
        set = new Set<string>();
        movedIdsByGroup.set(srcGroup.id, set);
      }
      set.add(dropItem.stashItemId);
    }

    const groupsAfterPlannedMoves = existingGroups
      .map((g) => {
        const moved = movedIdsByGroup.get(g.id);
        if (!moved || moved.size === 0) return g;
        return { ...g, tabs: g.tabs.filter((t) => !moved.has(t.id)) };
      })
      .filter((g) => g.tabs.length > 0);

    const seenKeys = useDedupe
      ? collectExistingUrlKeys(groupsAfterPlannedMoves)
      : targetGroup
        ? collectExistingUrlKeys([targetGroup])
        : new Set<string>();
    const hibernatedLiveIds = collectHibernatedLiveTabIds(existingGroups);
    const prepared: Array<{ item: StashedTabItem; liveTabId?: number }> = [];
    let skippedDuplicateCount = 0;

    for (const dropItem of candidateItems) {
      const cleanUrl = normalizeStashableUrl(dropItem.url);
      if (!cleanUrl) continue;

      if (
        dropItem.source !== 'stashed_item' &&
        typeof dropItem.tabId === 'number' &&
        hibernatedLiveIds.has(dropItem.tabId)
      ) {
        skippedDuplicateCount += 1;
        continue;
      }

      const key = normalizeStashUrlKey(cleanUrl);
      if ((useDedupe || targetGroup) && seenKeys.has(key)) {
        skippedDuplicateCount += 1;
        continue;
      }
      if (key) seenKeys.add(key);

      if (dropItem.source === 'stashed_item' && dropItem.stashGroupId && dropItem.stashItemId) {
        const srcGroup = groupById.get(dropItem.stashGroupId);
        const srcItem = srcGroup?.tabs.find((t) => t.id === dropItem.stashItemId);
        if (srcGroup && !srcGroup.locked && srcItem) {
          prepared.push({ item: { ...srcItem } });
          continue;
        }
      }

      const favIconUrl = sanitizeFavIconUrl(dropItem.favIconUrl);
      const item: StashedTabItem = {
        id: createStashId('tab'),
        url: cleanUrl,
        title: String(dropItem.title ?? '').trim() || extractTabHostname(cleanUrl) || cleanUrl,
        stashedAt: now,
        ...(favIconUrl ? { favIconUrl } : {}),
      };
      const liveTabId =
        dropItem.source !== 'stashed_item' &&
        typeof dropItem.tabId === 'number' &&
        dropItem.tabId > 0 &&
        !dropItem.pinned
          ? dropItem.tabId
          : undefined;
      prepared.push({
        item,
        ...(liveTabId !== undefined ? { liveTabId } : {}),
      });
    }

    if (prepared.length === 0) {
      return {
        ok: false,
        reason: 'empty',
        group: targetGroup ?? null,
        groups: existingGroups,
        addedCount: 0,
        skippedDuplicateCount,
        closedCount: 0,
        hibernatedCount: 0,
        createdSafetyTab: false,
      };
    }

    const hasTabsApi =
      typeof chrome !== 'undefined' &&
      typeof chrome.tabs?.query === 'function' &&
      typeof chrome.tabs?.remove === 'function';

    let allWindowTabs: chrome.tabs.Tab[] = [];
    const liveTabById = new Map<number, chrome.tabs.Tab>();
    if (hasTabsApi && prepared.some((p) => p.liveTabId !== undefined)) {
      try {
        allWindowTabs = await chrome.tabs.query({ currentWindow: true });
        for (const t of allWindowTabs) {
          if (typeof t.id === 'number' && t.id > 0 && !t.pinned) {
            liveTabById.set(t.id, t);
          }
        }
      } catch {
        allWindowTabs = [];
      }
    }

    const liveTargets: Array<chrome.tabs.Tab & { id: number }> = [];
    for (const entry of prepared) {
      if (entry.liveTabId !== undefined) {
        const live = liveTabById.get(entry.liveTabId);
        if (live && typeof live.id === 'number') {
          liveTargets.push({ ...live, id: live.id });
        }
      }
    }

    let closedCount = 0;
    let hibernatedCount = 0;
    let createdSafetyTab = false;
    let chromeGroupId = targetGroup?.chromeGroupId;

    if (liveTargets.length > 0 && hasTabsApi) {
      if (effectiveMode === 'hibernate') {
        const hibRes = await hibernateTabsInBrowser(chrome.tabs, allWindowTabs, liveTargets, {
          groupTitle: targetGroup?.name || undefined,
          existingChromeGroupId: targetGroup?.chromeGroupId,
          now,
        });
        hibernatedCount = hibRes.hibernatedCount;
        createdSafetyTab = hibRes.createdSafetyTab;
        if (hibRes.chromeGroupId !== undefined) chromeGroupId = hibRes.chromeGroupId;

        for (const entry of prepared) {
          if (entry.liveTabId !== undefined) {
            const newId = hibRes.liveTabIdByOldId.get(entry.liveTabId);
            if (newId !== undefined) {
              entry.item.liveTabId = newId;
              entry.item.hibernated = true;
            }
          }
        }
      } else {
        const targetIds = liveTargets.map((t) => t.id);
        const targetIdSet = new Set(targetIds);
        const remainingCount = allWindowTabs.filter(
          (t) => typeof t.id === 'number' && !targetIdSet.has(t.id)
        ).length;
        if (remainingCount === 0) {
          const windowId = liveTargets[0]?.windowId ?? allWindowTabs[0]?.windowId;
          await chrome.tabs.create({
            ...(typeof windowId === 'number' ? { windowId } : {}),
            active: true,
          });
          createdSafetyTab = true;
        }
        await chrome.tabs.remove(targetIds);
        closedCount = targetIds.length;
      }
    }

    const reconciledBase = existingGroups
      .map((g) => {
        const moved = movedIdsByGroup.get(g.id);
        if (!moved || moved.size === 0) return g;
        const remainingTabs = g.tabs.filter((t) => !moved.has(t.id));
        if (remainingTabs.length === 0) return null;
        const stillHib = remainingTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
        return {
          ...g,
          tabs: remainingTabs,
          ...(stillHib ? { hibernated: true, chromeGroupId: g.chromeGroupId } : { hibernated: undefined, chromeGroupId: undefined }),
        };
      })
      .filter((g): g is StashGroup => g !== null);

    const newItems = prepared.map((p) => p.item);
    let nextGroups: StashGroup[];
    let resultGroup: StashGroup;
    if (targetGroup) {
      const hasHib =
        Boolean(targetGroup.hibernated) || newItems.some((it) => Boolean(it.hibernated));
      resultGroup = {
        ...targetGroup,
        tabs: [...targetGroup.tabs, ...newItems],
        ...(hasHib ? { hibernated: true } : {}),
        ...(hasHib && chromeGroupId !== undefined ? { chromeGroupId } : {}),
      };
      nextGroups = reconciledBase.map((g) => (g.id === targetGroup.id ? resultGroup : g));
    } else {
      const hasHib = newItems.some((it) => Boolean(it.hibernated));
      resultGroup = {
        id: createStashId('grp'),
        name: '',
        createdAt: now,
        locked: false,
        tabs: newItems,
        ...(hasHib ? { hibernated: true } : {}),
        ...(hasHib && chromeGroupId !== undefined ? { chromeGroupId } : {}),
      };
      nextGroups = [resultGroup, ...reconciledBase];
    }

    const saved = await saveStashGroups(nextGroups);
    return {
      ok: true,
      group: resultGroup,
      groups: saved,
      addedCount: newItems.length,
      skippedDuplicateCount,
      closedCount,
      hibernatedCount,
      createdSafetyTab,
    };
  });
}
