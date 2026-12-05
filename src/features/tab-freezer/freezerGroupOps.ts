import { extractTabHostname, loadTabActivityMap, sanitizeTabFaviconUrl } from '../browser-tools/activity';
import { hasTabsPermission } from '../browser-tools/permissions';
import { evaluateTabProtection, loadTabFreezerPrefs } from '../browser-tools/protection';
import type {
  FreezerScope,
  TabFreezerPrefs,
  TabFreezerSnapshot,
  TabFreezerTabItem,
  TabGroupColor,
  TabGroupInfo,
} from './types';

export const TAB_GROUP_ID_NONE = -1;

const VALID_GROUP_COLORS = new Set<TabGroupColor>([
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange',
]);

export const EMPTY_TAB_FREEZER_SNAPSHOT: TabFreezerSnapshot = {
  tabs: [],
  groups: [],
  activeTabHostname: '',
  summary: {
    total: 0,
    active: 0,
    frozen: 0,
    protectedCount: 0,
    freezable: 0,
  },
};

export function hasTabsApi(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.tabs?.query === 'function';
}

function normalizeGroupColor(raw: unknown): TabGroupColor {
  if (typeof raw === 'string' && VALID_GROUP_COLORS.has(raw as TabGroupColor)) {
    return raw as TabGroupColor;
  }
  return 'grey';
}

export function buildTabFreezerSnapshot(
  rawTabs: chrome.tabs.Tab[],
  prefs: TabFreezerPrefs,
  activityMap: Record<string, number>,
  rawGroups: ReadonlyArray<TabGroupInfo> = []
): TabFreezerSnapshot {
  const lockedSet = new Set(prefs.lockedTabIds);
  const tabs: TabFreezerTabItem[] = [];

  for (const tab of rawTabs) {
    if (typeof tab.id !== 'number' || !Number.isInteger(tab.id) || tab.id <= 0) continue;
    const url = String(tab.url || tab.pendingUrl || '').trim();
    const title = String(tab.title ?? '').trim() || url || 'Untitled';
    const hostname = extractTabHostname(url);
    const discarded = Boolean(tab.discarded);
    const protectionReason = evaluateTabProtection({ ...tab, url }, prefs);
    const canFreeze = !discarded && protectionReason === null;
    const groupId =
      typeof tab.groupId === 'number' && Number.isInteger(tab.groupId) && tab.groupId >= 0
        ? tab.groupId
        : TAB_GROUP_ID_NONE;

    tabs.push({
      id: tab.id,
      windowId: tab.windowId,
      groupId,
      index: typeof tab.index === 'number' ? tab.index : 0,
      title,
      url,
      hostname,
      favIconUrl: sanitizeTabFaviconUrl(tab.favIconUrl) ?? undefined,
      active: Boolean(tab.active),
      pinned: Boolean(tab.pinned),
      audible: Boolean(tab.audible),
      discarded,
      locked: lockedSet.has(tab.id),
      protectionReason,
      canFreeze,
      lastActiveAt: activityMap[String(tab.id)],
    });
  }

  tabs.sort((a, b) => {
    const wa = typeof a.windowId === 'number' ? a.windowId : 0;
    const wb = typeof b.windowId === 'number' ? b.windowId : 0;
    if (wa !== wb) return wa - wb;
    return a.index - b.index;
  });

  const groupMap = new Map<number, TabGroupInfo>();
  for (const g of rawGroups) {
    if (typeof g.id === 'number' && Number.isInteger(g.id) && g.id >= 0) {
      groupMap.set(g.id, {
        id: g.id,
        windowId: typeof g.windowId === 'number' ? g.windowId : 1,
        title: String(g.title ?? ''),
        color: normalizeGroupColor(g.color),
        collapsed: Boolean(g.collapsed),
      });
    }
  }

  const orderedGroups: TabGroupInfo[] = [];
  const seenGroupIds = new Set<number>();
  for (const t of tabs) {
    if (t.groupId >= 0 && !seenGroupIds.has(t.groupId)) {
      const meta = groupMap.get(t.groupId);
      if (meta) {
        seenGroupIds.add(t.groupId);
        orderedGroups.push(meta);
      }
    }
  }
  for (const g of groupMap.values()) {
    if (!seenGroupIds.has(g.id)) {
      seenGroupIds.add(g.id);
      orderedGroups.push(g);
    }
  }

  const activeTab = rawTabs.find((t) => t.active);
  const activeTabUrl = String(activeTab?.url || activeTab?.pendingUrl || '').trim();
  const activeTabHostname = extractTabHostname(activeTabUrl);

  let frozen = 0;
  let active = 0;
  let protectedCount = 0;
  let freezable = 0;

  for (const item of tabs) {
    if (item.discarded) {
      frozen += 1;
    } else {
      active += 1;
      if (item.protectionReason !== null) {
        protectedCount += 1;
      }
      if (item.canFreeze) {
        freezable += 1;
      }
    }
  }

  return {
    tabs,
    groups: orderedGroups,
    activeTabHostname,
    summary: {
      total: tabs.length,
      active,
      frozen,
      protectedCount,
      freezable,
    },
  };
}

export async function queryTabGroups(
  scope: FreezerScope = 'current',
  currentWindowId?: number
): Promise<TabGroupInfo[]> {
  if (typeof chrome === 'undefined' || typeof chrome.tabGroups?.query !== 'function') {
    return [];
  }
  try {
    const queryInfo: chrome.tabGroups.QueryInfo =
      scope === 'all'
        ? {}
        : typeof currentWindowId === 'number'
          ? { windowId: currentWindowId }
          : {};
    const raw = await chrome.tabGroups.query(queryInfo);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((g) => typeof g?.id === 'number' && Number.isInteger(g.id) && g.id >= 0)
      .map((g) => ({
        id: g.id,
        windowId: typeof g.windowId === 'number' ? g.windowId : 1,
        title: String(g.title ?? ''),
        color: normalizeGroupColor(g.color),
        collapsed: Boolean(g.collapsed),
      }));
  } catch {
    return [];
  }
}

export async function queryFreezerSnapshot(
  prefs?: TabFreezerPrefs,
  activityMap?: Record<string, number>,
  scope: FreezerScope = 'current'
): Promise<TabFreezerSnapshot> {
  if (!hasTabsApi() || !(await hasTabsPermission())) {
    return EMPTY_TAB_FREEZER_SNAPSHOT;
  }

  let rawTabs: chrome.tabs.Tab[];
  try {
    rawTabs = await chrome.tabs.query(scope === 'all' ? {} : { currentWindow: true });
  } catch {
    return EMPTY_TAB_FREEZER_SNAPSHOT;
  }

  const currentWindowId = rawTabs.find((t) => typeof t.windowId === 'number')?.windowId;

  const [resolvedPrefs, resolvedActivity, resolvedGroups] = await Promise.all([
    prefs ? Promise.resolve(prefs) : loadTabFreezerPrefs(),
    activityMap ? Promise.resolve(activityMap) : loadTabActivityMap(),
    queryTabGroups(scope, currentWindowId),
  ]);

  return buildTabFreezerSnapshot(rawTabs, resolvedPrefs, resolvedActivity, resolvedGroups);
}

export async function activateTab(tabId: number, windowId?: number): Promise<boolean> {
  if (!Number.isInteger(tabId) || tabId <= 0) return false;
  if (!(await hasTabsPermission())) return false;
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.update !== 'function') {
    return false;
  }
  try {
    await chrome.tabs.update(tabId, { active: true });
    if (
      typeof windowId === 'number' &&
      Number.isInteger(windowId) &&
      windowId > 0 &&
      typeof chrome.windows?.update === 'function'
    ) {
      await chrome.windows.update(windowId, { focused: true }).catch(() => undefined);
    }
    return true;
  } catch {
    return false;
  }
}

export async function moveTabToGroup(
  tabId: number,
  targetGroupId: number,
  targetWindowId?: number,
  sourceWindowId?: number
): Promise<boolean> {
  if (!Number.isInteger(tabId) || tabId <= 0) return false;
  if (!Number.isInteger(targetGroupId) || targetGroupId < 0) return false;
  if (!(await hasTabsPermission())) return false;
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.group !== 'function') {
    return false;
  }
  try {
    if (
      typeof targetWindowId === 'number' &&
      typeof sourceWindowId === 'number' &&
      targetWindowId !== sourceWindowId &&
      typeof chrome.tabs?.move === 'function'
    ) {
      await chrome.tabs.move(tabId, { windowId: targetWindowId, index: -1 });
    }
    await chrome.tabs.group({ groupId: targetGroupId, tabIds: tabId });
    return true;
  } catch {
    return false;
  }
}

export async function ungroupTab(tabId: number): Promise<boolean> {
  if (!Number.isInteger(tabId) || tabId <= 0) return false;
  if (!(await hasTabsPermission())) return false;
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.ungroup !== 'function') {
    return false;
  }
  try {
    await chrome.tabs.ungroup(tabId);
    return true;
  } catch {
    return false;
  }
}

export function deriveFreezerViewData(
  snapshot: TabFreezerSnapshot,
  prefs: TabFreezerPrefs,
  selectedTabIds: number[]
): {
  selectableTabs: TabFreezerTabItem[];
  selectedTabSet: Set<number>;
  selectedCounts: { freezable: number; frozen: number };
  allSelectableSelected: boolean;
  currentTabWhitelisted: boolean;
  ungroupedTabs: TabFreezerTabItem[];
  tabsByGroupId: Map<number, TabFreezerTabItem[]>;
} {
  const selectableTabs = snapshot.tabs.filter((t) => t.canFreeze || t.discarded);
  const selectedTabSet = new Set(selectedTabIds);

  let freezable = 0;
  let frozen = 0;
  for (const tab of snapshot.tabs) {
    if (!selectedTabSet.has(tab.id)) continue;
    if (tab.discarded) frozen += 1;
    else if (tab.canFreeze) freezable += 1;
  }

  const allSelectableSelected =
    selectableTabs.length > 0 && selectableTabs.every((t) => selectedTabSet.has(t.id));

  const currentTabWhitelisted = Boolean(
    snapshot.activeTabHostname &&
      prefs.domainWhitelist.some(
        (d) =>
          snapshot.activeTabHostname === d ||
          snapshot.activeTabHostname.endsWith(`.${d}`)
      )
  );

  const ungroupedTabs: TabFreezerTabItem[] = [];
  const tabsByGroupId = new Map<number, TabFreezerTabItem[]>();
  for (const tab of snapshot.tabs) {
    if (tab.groupId < 0) {
      ungroupedTabs.push(tab);
    } else {
      const list = tabsByGroupId.get(tab.groupId);
      if (list) list.push(tab);
      else tabsByGroupId.set(tab.groupId, [tab]);
    }
  }

  return {
    selectableTabs,
    selectedTabSet,
    selectedCounts: { freezable, frozen },
    allSelectableSelected,
    currentTabWhitelisted,
    ungroupedTabs,
    tabsByGroupId,
  };
}

