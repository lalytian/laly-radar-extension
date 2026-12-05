import { evaluateTabProtection } from '../browser-tools';
import {
  normalizeDropUrlKey,
  resolveLiveTabsForDrop,
  type TabDropPayload,
} from '../browser-tools/tabDropProtocol';
import { freezeTab, moveTabToGroup } from './freezerApi';
import type {
  TabFreezerPrefs,
  TabFreezerSnapshot,
  TabFreezerTabItem,
  TabGroupInfo,
} from './types';

export interface FreezerDropResult {
  totalMatched: number;
  movedToGroup: number;
  frozen: number;
  skippedProtected: number;
  unmatched: number;
}

/** Resolve dropped tabs/links to live open tabs, optionally move into a group, and freeze eligible ones. */
export async function executeFreezerDrop(
  payload: TabDropPayload,
  snapshot: TabFreezerSnapshot,
  prefs: TabFreezerPrefs,
  targetGroup?: TabGroupInfo
): Promise<FreezerDropResult> {
  const resolvedItems = await resolveLiveTabsForDrop(payload.items);
  if (resolvedItems.length === 0) {
    return { totalMatched: 0, movedToGroup: 0, frozen: 0, skippedProtected: 0, unmatched: 0 };
  }

  const byId = new Map<number, TabFreezerTabItem>();
  const byUrl = new Map<string, TabFreezerTabItem>();
  for (const tab of snapshot.tabs) {
    byId.set(tab.id, tab);
    if (tab.url) {
      const key = normalizeDropUrlKey(tab.url);
      if (!byUrl.has(key) || tab.active) byUrl.set(key, tab);
    }
  }

  const matchedTabs: TabFreezerTabItem[] = [];
  const seenTabIds = new Set<number>();
  let unmatched = 0;

  for (const item of resolvedItems) {
    let tab: TabFreezerTabItem | undefined;
    if (typeof item.tabId === 'number' && item.tabId > 0) {
      tab = byId.get(item.tabId);
      if (!tab) {
        tab = {
          id: item.tabId,
          windowId: item.windowId,
          groupId: typeof item.groupId === 'number' ? item.groupId : -1,
          index: 0,
          title: item.title,
          url: item.url,
          hostname: '',
          favIconUrl: item.favIconUrl,
          active: false,
          pinned: Boolean(item.pinned),
          audible: false,
          discarded: false,
          locked: false,
          protectionReason: null,
          canFreeze: true,
        };
      }
    } else {
      tab = byUrl.get(normalizeDropUrlKey(item.url));
    }

    if (!tab) {
      unmatched += 1;
      continue;
    }
    if (seenTabIds.has(tab.id)) continue;
    seenTabIds.add(tab.id);
    matchedTabs.push(tab);
  }

  let movedToGroup = 0;
  let frozen = 0;
  let skippedProtected = 0;

  for (const tab of matchedTabs) {
    if (targetGroup && tab.groupId !== targetGroup.id) {
      const moved = await moveTabToGroup(tab.id, targetGroup.id, targetGroup.windowId, tab.windowId);
      if (moved) movedToGroup += 1;
    }

    if (tab.discarded) {
      skippedProtected += 1;
      continue;
    }

    const reason = evaluateTabProtection(tab, prefs);
    if (reason !== null) {
      skippedProtected += 1;
      continue;
    }

    const ok = await freezeTab(tab.id);
    if (ok) frozen += 1;
    else skippedProtected += 1;
  }

  return {
    totalMatched: matchedTabs.length,
    movedToGroup,
    frozen,
    skippedProtected,
    unmatched,
  };
}
