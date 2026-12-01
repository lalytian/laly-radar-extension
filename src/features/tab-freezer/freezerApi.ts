import {
  TAB_ACTIVITY_STORAGE_KEY,
  extractTabHostname,
  loadTabActivityMap,
  sanitizeTabFaviconUrl,
} from '../browser-tools/activity';
import { hasTabsPermission } from '../browser-tools/permissions';
import {
  TAB_FREEZER_PREFS_STORAGE_KEY,
  evaluateTabProtection,
  loadTabFreezerPrefs,
  normalizeWhitelistDomain,
  saveTabFreezerPrefs,
} from '../browser-tools/protection';
import type {
  AutoFreezeMinutes,
  BatchTabOperationResult,
  FreezerScope,
  NormalizeWhitelistResult,
  TabFreezerPrefs,
  TabFreezerSnapshot,
  TabFreezerTabItem,
  TabGroupColor,
  TabGroupInfo,
  WhitelistValidationError,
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

export async function freezeTab(tabId: number): Promise<boolean> {
  if (!Number.isInteger(tabId) || tabId <= 0) return false;
  if (!(await hasTabsPermission())) return false;
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.discard !== 'function') {
    return false;
  }
  try {
    const res = await chrome.tabs.discard(tabId);
    return res?.discarded === true;
  } catch {
    return false;
  }
}

export async function wakeTab(tabId: number): Promise<boolean> {
  if (!Number.isInteger(tabId) || tabId <= 0) return false;
  if (!(await hasTabsPermission())) return false;
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.reload !== 'function') {
    return false;
  }
  try {
    await chrome.tabs.reload(tabId);
    return true;
  } catch {
    return false;
  }
}

export async function freezeAllInactiveTabs(
  tabs: TabFreezerTabItem[],
  prefs?: TabFreezerPrefs
): Promise<BatchTabOperationResult> {
  if (!(await hasTabsPermission())) {
    return { attempted: 0, succeeded: 0, failed: 0, skipped: tabs.length };
  }

  const targets = tabs.filter(
    (tab) =>
      !tab.discarded && (prefs ? evaluateTabProtection(tab, prefs) === null : tab.canFreeze)
  );
  const skipped = tabs.length - targets.length;
  if (targets.length === 0) {
    return { attempted: 0, succeeded: 0, failed: 0, skipped };
  }

  const settled = await Promise.allSettled(targets.map((tab) => freezeTab(tab.id)));
  let succeeded = 0;
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value === true) {
      succeeded += 1;
    }
  }

  return {
    attempted: targets.length,
    succeeded,
    failed: targets.length - succeeded,
    skipped,
  };
}

export async function freezeGroupTabs(
  tabs: TabFreezerTabItem[],
  groupId: number,
  prefs?: TabFreezerPrefs
): Promise<BatchTabOperationResult> {
  const groupTabs = tabs.filter((t) => t.groupId === groupId);
  return freezeAllInactiveTabs(groupTabs, prefs);
}

export async function freezeSelectedTabs(
  tabs: TabFreezerTabItem[],
  tabIds: number[],
  prefs?: TabFreezerPrefs
): Promise<BatchTabOperationResult> {
  const selectedSet = new Set(tabIds);
  const selectedTabs = tabs.filter((t) => selectedSet.has(t.id));
  return freezeAllInactiveTabs(selectedTabs, prefs);
}

export async function wakeSelectedTabs(
  tabs: TabFreezerTabItem[],
  tabIds: number[]
): Promise<BatchTabOperationResult> {
  const selectedSet = new Set(tabIds);
  const selectedTabs = tabs.filter((t) => selectedSet.has(t.id));
  return wakeAllFrozenTabs(selectedTabs);
}

export async function wakeAllFrozenTabs(
  tabs: TabFreezerTabItem[]
): Promise<BatchTabOperationResult> {
  if (!(await hasTabsPermission())) {
    return { attempted: 0, succeeded: 0, failed: 0, skipped: tabs.length };
  }

  const targets = tabs.filter((tab) => tab.discarded);
  const skipped = tabs.length - targets.length;
  if (targets.length === 0) {
    return { attempted: 0, succeeded: 0, failed: 0, skipped };
  }

  const settled = await Promise.allSettled(targets.map((tab) => wakeTab(tab.id)));
  let succeeded = 0;
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value === true) {
      succeeded += 1;
    }
  }

  return {
    attempted: targets.length,
    succeeded,
    failed: targets.length - succeeded,
    skipped,
  };
}

function isValidPortNumberStr(portStr: string): boolean {
  if (!/^\d+$/.test(portStr)) return false;
  const port = Number(portStr);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function extractRawHostFragment(trimmedLower: string): string {
  let hostPart = trimmedLower;
  if (hostPart.includes('://')) {
    if (!/^https?:\/\//.test(hostPart)) return '';
    hostPart = hostPart.replace(/^https?:\/\//, '');
    hostPart = hostPart.split(/[/?#]/)[0] ?? '';
  } else {
    hostPart = hostPart.split(/[/?#]/)[0] ?? '';
  }
  if (hostPart.includes('@')) {
    hostPart = hostPart.split('@').pop() ?? '';
  }
  if (hostPart.startsWith('*.')) {
    hostPart = hostPart.slice(2);
  }
  if (hostPart.startsWith('[')) {
    const portMatch = hostPart.match(/\]:(\d+)$/);
    if (portMatch) {
      if (!isValidPortNumberStr(portMatch[1])) return '';
      hostPart = hostPart.slice(0, hostPart.length - portMatch[1].length - 1);
    }
    if (!hostPart.endsWith(']')) return '';
  } else {
    const portMatch = hostPart.match(/:(\d+)$/);
    if (portMatch) {
      if (!isValidPortNumberStr(portMatch[1])) return '';
      hostPart = hostPart.slice(0, hostPart.length - portMatch[1].length - 1);
    }
    if (hostPart.includes(':')) return '';
  }
  return hostPart;
}

export function validateWhitelistDomainInput(rawInput: string): NormalizeWhitelistResult {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'empty' };
  }

  const lower = trimmed.toLowerCase();
  if (/\s/.test(lower)) {
    return { ok: false, error: 'invalid_domain' };
  }

  if (lower.includes('://') && !/^https?:\/\//.test(lower)) {
    return { ok: false, error: 'invalid_domain' };
  }

  const rawHost = extractRawHostFragment(lower);
  if (!rawHost) {
    return { ok: false, error: 'invalid_domain' };
  }

  if (rawHost.startsWith('.') || rawHost.endsWith('.') || rawHost.includes('..')) {
    return { ok: false, error: 'invalid_domain' };
  }

  const normalized = normalizeWhitelistDomain(trimmed);
  if (!normalized) {
    return { ok: false, error: 'invalid_domain' };
  }

  if (normalized.startsWith('[')) {
    if (
      !/^\[[0-9a-f:]+\]$/.test(normalized) ||
      !normalized.includes(':') ||
      !/[0-9a-f]/.test(normalized)
    ) {
      return { ok: false, error: 'invalid_domain' };
    }
    try {
      const parsed = new URL(`http://${normalized}`);
      if (!parsed.hostname.startsWith('[')) {
        return { ok: false, error: 'invalid_domain' };
      }
      return { ok: true, domain: parsed.hostname.toLowerCase() };
    } catch {
      return { ok: false, error: 'invalid_domain' };
    }
  }

  // Reject unbracketed colons (e.g. '::1', 'foo:bar', 'example.com:abc', 'about:blank')
  if (normalized.includes(':') || normalized.includes('[') || normalized.includes(']')) {
    return { ok: false, error: 'invalid_domain' };
  }

  const labels = normalized.split('.');
  if (labels.some((label) => !label || label.startsWith('-') || label.endsWith('-'))) {
    return { ok: false, error: 'invalid_domain' };
  }

  return { ok: true, domain: normalized };
}

export type WhitelistMutationResult =
  | { ok: true; prefs: TabFreezerPrefs; domain: string; added: boolean }
  | { ok: false; error: WhitelistValidationError; prefs: TabFreezerPrefs };

export async function addWhitelistDomain(
  prefs: TabFreezerPrefs,
  rawInput: string
): Promise<WhitelistMutationResult> {
  const validation = validateWhitelistDomainInput(rawInput);
  if (!validation.ok) {
    return { ok: false, error: validation.error, prefs };
  }

  if (prefs.domainWhitelist.includes(validation.domain)) {
    return { ok: true, prefs, domain: validation.domain, added: false };
  }

  const saved = await saveTabFreezerPrefs({
    ...prefs,
    domainWhitelist: [...prefs.domainWhitelist, validation.domain],
  });

  return { ok: true, prefs: saved, domain: validation.domain, added: true };
}

export async function whitelistActiveTabDomain(
  prefs: TabFreezerPrefs,
  activeTabUrlOrHost?: string | null
): Promise<WhitelistMutationResult> {
  const raw = String(activeTabUrlOrHost ?? '').trim();
  if (!raw) {
    return { ok: false, error: 'empty', prefs };
  }

  const candidate = raw.includes('://') ? extractTabHostname(raw) : raw;
  if (!candidate) {
    return { ok: false, error: 'invalid_domain', prefs };
  }

  return addWhitelistDomain(prefs, candidate);
}

export async function removeWhitelistDomain(
  prefs: TabFreezerPrefs,
  domain: string
): Promise<TabFreezerPrefs> {
  const target = normalizeWhitelistDomain(domain);
  return saveTabFreezerPrefs({
    ...prefs,
    domainWhitelist: prefs.domainWhitelist.filter((item) => item !== target && item !== domain),
  });
}

export async function toggleTabLock(
  prefs: TabFreezerPrefs,
  tabId: number
): Promise<TabFreezerPrefs> {
  if (!Number.isInteger(tabId) || tabId <= 0) return prefs;
  const exists = prefs.lockedTabIds.includes(tabId);
  const nextIds = exists
    ? prefs.lockedTabIds.filter((id) => id !== tabId)
    : [...prefs.lockedTabIds, tabId];
  return saveTabFreezerPrefs({
    ...prefs,
    lockedTabIds: nextIds,
  });
}

export async function updateAutoFreezeMinutes(
  prefs: TabFreezerPrefs,
  minutes: AutoFreezeMinutes
): Promise<TabFreezerPrefs> {
  return saveTabFreezerPrefs({
    ...prefs,
    autoFreezeMinutes: minutes,
  });
}

export function subscribeTabFreezerEvents(
  onTabsChanged: () => void,
  onPrefsOrActivityChanged: () => void
): () => void {
  const cleanups: Array<() => void> = [];

  if (hasTabsApi() && typeof chrome !== 'undefined' && chrome.tabs) {
    const handleTabEvent = () => {
      onTabsChanged();
    };
    chrome.tabs.onCreated?.addListener?.(handleTabEvent);
    chrome.tabs.onRemoved?.addListener?.(handleTabEvent);
    chrome.tabs.onUpdated?.addListener?.(handleTabEvent);
    chrome.tabs.onActivated?.addListener?.(handleTabEvent);
    chrome.tabs.onReplaced?.addListener?.(handleTabEvent);
    chrome.tabs.onMoved?.addListener?.(handleTabEvent);

    cleanups.push(() => {
      chrome.tabs?.onCreated?.removeListener?.(handleTabEvent);
      chrome.tabs?.onRemoved?.removeListener?.(handleTabEvent);
      chrome.tabs?.onUpdated?.removeListener?.(handleTabEvent);
      chrome.tabs?.onActivated?.removeListener?.(handleTabEvent);
      chrome.tabs?.onReplaced?.removeListener?.(handleTabEvent);
      chrome.tabs?.onMoved?.removeListener?.(handleTabEvent);
    });
  }

  if (typeof chrome !== 'undefined' && chrome.tabGroups) {
    const handleGroupEvent = () => {
      onTabsChanged();
    };
    chrome.tabGroups.onCreated?.addListener?.(handleGroupEvent);
    chrome.tabGroups.onUpdated?.addListener?.(handleGroupEvent);
    chrome.tabGroups.onRemoved?.addListener?.(handleGroupEvent);
    chrome.tabGroups.onMoved?.addListener?.(handleGroupEvent);

    cleanups.push(() => {
      chrome.tabGroups?.onCreated?.removeListener?.(handleGroupEvent);
      chrome.tabGroups?.onUpdated?.removeListener?.(handleGroupEvent);
      chrome.tabGroups?.onRemoved?.removeListener?.(handleGroupEvent);
      chrome.tabGroups?.onMoved?.removeListener?.(handleGroupEvent);
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    const handleStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (TAB_FREEZER_PREFS_STORAGE_KEY in changes || TAB_ACTIVITY_STORAGE_KEY in changes) {
        onPrefsOrActivityChanged();
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChanged);
    cleanups.push(() => {
      chrome.storage?.onChanged?.removeListener?.(handleStorageChanged);
    });
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
