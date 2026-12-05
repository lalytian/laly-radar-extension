import { extractTabHostname } from '../browser-tools/activity';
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
import type {
  OpenStashableTab,
  StashActionMode,
  StashedTabItem,
  StashGroup,
  StashMode,
  StashTabsResult,
} from './types';

export function ensureChromeTabsApi(): typeof chrome.tabs {
  if (
    typeof chrome === 'undefined' ||
    typeof chrome.tabs?.query !== 'function' ||
    typeof chrome.tabs?.create !== 'function' ||
    typeof chrome.tabs?.remove !== 'function'
  ) {
    throw new Error('Chrome tabs API is unavailable');
  }
  return chrome.tabs;
}

let stashMutationTail: Promise<unknown> = Promise.resolve();

export function enqueueStashMutation<T>(fn: () => Promise<T>): Promise<T> {
  const next = stashMutationTail.then(fn, fn);
  stashMutationTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function isTabEligibleForStash(
  tab: Partial<Pick<chrome.tabs.Tab, 'id' | 'active' | 'pinned' | 'url' | 'pendingUrl'>>,
  mode: StashMode
): boolean {
  if (typeof tab.id !== 'number') return false;
  if (tab.pinned) return false;
  if (mode === 'others' && tab.active) return false;
  const rawUrl = (tab.url || tab.pendingUrl || '').trim();
  return normalizeStashableUrl(rawUrl) !== null;
}

export async function listStashableCurrentWindowTabs(): Promise<OpenStashableTab[]> {
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
    return [];
  }
  const [allWindowTabs, existingGroups] = await Promise.all([
    chrome.tabs.query({ currentWindow: true }),
    loadStashGroups().catch(() => [] as StashGroup[]),
  ]);
  const hibernatedLiveIds = collectHibernatedLiveTabIds(existingGroups);
  const out: OpenStashableTab[] = [];
  for (const tab of allWindowTabs) {
    if (typeof tab.id !== 'number' || tab.pinned || hibernatedLiveIds.has(tab.id)) continue;
    const rawUrl = (tab.url || tab.pendingUrl || '').trim();
    const resolvedUrl = normalizeStashableUrl(rawUrl);
    if (!resolvedUrl) continue;
    const title =
      String(tab.title ?? '').trim() ||
      extractTabHostname(resolvedUrl) ||
      resolvedUrl;
    const favIconUrl = sanitizeFavIconUrl(tab.favIconUrl);
    out.push({
      id: tab.id,
      windowId: tab.windowId,
      url: resolvedUrl,
      title,
      ...(favIconUrl ? { favIconUrl } : {}),
      active: Boolean(tab.active),
    });
  }
  return out;
}

async function persistAndCloseEligibleTabs(
  tabsApi: typeof chrome.tabs,
  allWindowTabs: chrome.tabs.Tab[],
  eligibleTabs: Array<chrome.tabs.Tab & { id: number; resolvedUrl: string }>,
  skippedRestrictedCount: number,
  skippedPinnedCount: number,
  options?: { dedupe?: boolean; now?: number; stashMode?: StashActionMode }
): Promise<StashTabsResult> {
  if (eligibleTabs.length === 0) {
    return {
      group: null,
      stashedCount: 0,
      skippedRestrictedCount,
      skippedPinnedCount,
      skippedDuplicateCount: 0,
      closedCount: 0,
      createdSafetyTab: false,
      hibernatedCount: 0,
    };
  }

  const [existingGroups, prefs] = await Promise.all([
    loadStashGroups(),
    loadTabStashPrefs(),
  ]);

  const effectiveMode: StashActionMode = options?.stashMode ?? prefs.stashMode;
  const useDedupe = options?.dedupe ?? prefs.dedupeOnStash;
  const now =
    typeof options?.now === 'number' && Number.isFinite(options.now)
      ? Math.trunc(options.now)
      : Date.now();

  const seenUrlKeys = useDedupe ? collectExistingUrlKeys(existingGroups) : new Set<string>();
  const hibernatedLiveIds = collectHibernatedLiveTabIds(existingGroups);
  const keptPairs: Array<{ item: StashedTabItem; oldTab: chrome.tabs.Tab & { id: number } }> = [];
  let skippedDuplicateCount = 0;

  for (const tab of eligibleTabs) {
    if (hibernatedLiveIds.has(tab.id)) {
      skippedDuplicateCount += 1;
      continue;
    }
    const key = normalizeStashUrlKey(tab.resolvedUrl);
    if (useDedupe && seenUrlKeys.has(key)) {
      skippedDuplicateCount += 1;
      continue;
    }
    if (useDedupe && key) {
      seenUrlKeys.add(key);
    }

    const title =
      String(tab.title ?? '').trim() ||
      extractTabHostname(tab.resolvedUrl) ||
      tab.resolvedUrl;
    const favIconUrl = sanitizeFavIconUrl(tab.favIconUrl);
    const item: StashedTabItem = {
      id: createStashId('tab'),
      url: tab.resolvedUrl,
      title,
      stashedAt: now,
    };
    if (favIconUrl) {
      item.favIconUrl = favIconUrl;
    }
    keptPairs.push({ item, oldTab: tab });
  }

  let createdGroup: StashGroup | null = null;
  let createdSafetyTab = false;
  let closedCount = 0;
  let hibernatedCount = 0;
  let chromeGroupId: number | undefined;

  if (effectiveMode === 'hibernate') {
    const hibTargets = keptPairs.map((p) => p.oldTab);
    if (hibTargets.length > 0) {
      const hibRes = await hibernateTabsInBrowser(tabsApi, allWindowTabs, hibTargets, { now });
      hibernatedCount = hibRes.hibernatedCount;
      createdSafetyTab = hibRes.createdSafetyTab;
      chromeGroupId = hibRes.chromeGroupId;
      for (const pair of keptPairs) {
        const nextId = hibRes.liveTabIdByOldId.get(pair.oldTab.id);
        if (nextId !== undefined) {
          pair.item.liveTabId = nextId;
          pair.item.hibernated = true;
        }
      }
    }
    const newItems = keptPairs.map((p) => p.item);
    if (newItems.length > 0) {
      createdGroup = {
        id: createStashId('grp'),
        name: '',
        createdAt: now,
        locked: false,
        tabs: newItems,
        hibernated: true,
        ...(chromeGroupId !== undefined ? { chromeGroupId } : {}),
      };
      await saveStashGroups([createdGroup, ...existingGroups]);
    }
  } else {
    const newItems = keptPairs.map((p) => p.item);
    // 1. Persist new stash group FIRST before closing browser tabs.
    if (newItems.length > 0) {
      createdGroup = {
        id: createStashId('grp'),
        name: '',
        createdAt: now,
        locked: false,
        tabs: newItems,
      };
      await saveStashGroups([createdGroup, ...existingGroups]);
    }

    // 2. Anti-window-close guard: create a fallback tab strictly BEFORE closing all window tabs.
    const eligibleIds = eligibleTabs.map((tab) => tab.id);
    const eligibleIdSet = new Set<number>(eligibleIds);
    const remainingTabsCount = allWindowTabs.filter(
      (tab) => typeof tab.id === 'number' && !eligibleIdSet.has(tab.id)
    ).length;

    if (remainingTabsCount === 0) {
      const windowId = eligibleTabs[0]?.windowId ?? allWindowTabs[0]?.windowId;
      await tabsApi.create({
        ...(typeof windowId === 'number' ? { windowId } : {}),
        active: true,
      });
      createdSafetyTab = true;
    }

    // 3. Remove stashed tabs from the window.
    await tabsApi.remove(eligibleIds);
    closedCount = eligibleIds.length;
  }

  return {
    group: createdGroup,
    stashedCount: keptPairs.length,
    skippedRestrictedCount,
    skippedPinnedCount,
    skippedDuplicateCount,
    closedCount,
    createdSafetyTab,
    hibernatedCount,
    ...(chromeGroupId !== undefined ? { chromeGroupId } : {}),
  };
}

export function stashCurrentWindowTabs(
  mode: StashMode,
  options?: { dedupe?: boolean; now?: number; stashMode?: StashActionMode }
): Promise<StashTabsResult> {
  return enqueueStashMutation(async () => {
    const tabsApi = ensureChromeTabsApi();
    const allWindowTabs = await tabsApi.query({ currentWindow: true });

    let skippedPinnedCount = 0;
    let skippedRestrictedCount = 0;
    const eligibleTabs: Array<chrome.tabs.Tab & { id: number; resolvedUrl: string }> = [];

    for (const tab of allWindowTabs) {
      if (mode === 'others' && tab.active) {
        continue;
      }
      if (tab.pinned) {
        skippedPinnedCount += 1;
        continue;
      }
      const rawUrl = (tab.url || tab.pendingUrl || '').trim();
      const resolvedUrl = normalizeStashableUrl(rawUrl);
      if (!resolvedUrl) {
        skippedRestrictedCount += 1;
        continue;
      }
      if (typeof tab.id !== 'number') {
        continue;
      }
      eligibleTabs.push({ ...tab, id: tab.id, resolvedUrl });
    }

    return persistAndCloseEligibleTabs(
      tabsApi,
      allWindowTabs,
      eligibleTabs,
      skippedRestrictedCount,
      skippedPinnedCount,
      options
    );
  });
}

export function stashSelectedTabs(
  tabIds: number[],
  options?: { dedupe?: boolean; now?: number; stashMode?: StashActionMode }
): Promise<StashTabsResult> {
  return enqueueStashMutation(async () => {
    const selectedSet = new Set(tabIds.filter((id) => typeof id === 'number'));
    if (selectedSet.size === 0) {
      return {
        group: null,
        stashedCount: 0,
        skippedRestrictedCount: 0,
        skippedPinnedCount: 0,
        skippedDuplicateCount: 0,
        closedCount: 0,
        createdSafetyTab: false,
      };
    }

    const tabsApi = ensureChromeTabsApi();
    const allWindowTabs = await tabsApi.query({ currentWindow: true });
    let skippedPinnedCount = 0;
    let skippedRestrictedCount = 0;
    const eligibleTabs: Array<chrome.tabs.Tab & { id: number; resolvedUrl: string }> = [];

    for (const tab of allWindowTabs) {
      if (typeof tab.id !== 'number' || !selectedSet.has(tab.id)) {
        continue;
      }
      if (tab.pinned) {
        skippedPinnedCount += 1;
        continue;
      }
      const rawUrl = (tab.url || tab.pendingUrl || '').trim();
      const resolvedUrl = normalizeStashableUrl(rawUrl);
      if (!resolvedUrl) {
        skippedRestrictedCount += 1;
        continue;
      }
      eligibleTabs.push({ ...tab, id: tab.id, resolvedUrl });
    }

    return persistAndCloseEligibleTabs(
      tabsApi,
      allWindowTabs,
      eligibleTabs,
      skippedRestrictedCount,
      skippedPinnedCount,
      options
    );
  });
}
