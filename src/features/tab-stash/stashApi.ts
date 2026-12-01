import type { Lang } from '../../types/radar';
import { extractTabHostname } from '../browser-tools';
import {
  createStashId,
  isRestrictedForStash,
  loadStashGroups,
  loadTabStashPrefs,
  normalizeStashableUrl,
  normalizeStashUrlKey,
  sanitizeFavIconUrl,
  saveStashGroups,
} from './storage';
import type {
  ImportStashResult,
  OpenStashableTab,
  RestoreAllStashResult,
  RestoreResult,
  StashedTabItem,
  StashGroup,
  StashImportParseResult,
  StashMode,
  StashMutationResult,
  StashTabsResult,
} from './types';

function ensureChromeTabsApi(): typeof chrome.tabs {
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

function enqueueStashMutation<T>(fn: () => Promise<T>): Promise<T> {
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

function collectExistingUrlKeys(groups: StashGroup[]): Set<string> {
  const keys = new Set<string>();
  for (const group of groups) {
    for (const item of group.tabs) {
      const key = normalizeStashUrlKey(item.url);
      if (key) keys.add(key);
    }
  }
  return keys;
}

export async function listStashableCurrentWindowTabs(): Promise<OpenStashableTab[]> {
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
    return [];
  }
  const allWindowTabs = await chrome.tabs.query({ currentWindow: true });
  const out: OpenStashableTab[] = [];
  for (const tab of allWindowTabs) {
    if (typeof tab.id !== 'number' || tab.pinned) continue;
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
  options?: { dedupe?: boolean; now?: number }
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
    };
  }

  const [existingGroups, prefs] = await Promise.all([
    loadStashGroups(),
    loadTabStashPrefs(),
  ]);

  const useDedupe = options?.dedupe ?? prefs.dedupeOnStash;
  const now =
    typeof options?.now === 'number' && Number.isFinite(options.now)
      ? Math.trunc(options.now)
      : Date.now();

  const seenUrlKeys = useDedupe ? collectExistingUrlKeys(existingGroups) : new Set<string>();
  const newItems: StashedTabItem[] = [];
  let skippedDuplicateCount = 0;

  for (const tab of eligibleTabs) {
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
    newItems.push(item);
  }

  // 1. Persist new stash group FIRST before modifying browser tabs.
  let createdGroup: StashGroup | null = null;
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

  let createdSafetyTab = false;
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

  return {
    group: createdGroup,
    stashedCount: newItems.length,
    skippedRestrictedCount,
    skippedPinnedCount,
    skippedDuplicateCount,
    closedCount: eligibleIds.length,
    createdSafetyTab,
  };
}

export function stashCurrentWindowTabs(
  mode: StashMode,
  options?: { dedupe?: boolean; now?: number }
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
  options?: { dedupe?: boolean; now?: number }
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

export function renameStashGroup(
  groupId: string,
  name: string
): Promise<StashGroup[]> {
  return enqueueStashMutation(async () => {
  const groups = await loadStashGroups();
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return groups;
  }
  let changed = false;
  const next = groups.map((group) => {
    if (group.id !== groupId) return group;
    if (group.name === trimmed) return group;
    changed = true;
    return { ...group, name: trimmed };
  });
  if (!changed) {
    return groups;
  }
  return saveStashGroups(next);
  });
}

export function toggleStashGroupLock(groupId: string): Promise<StashGroup[]> {
  return enqueueStashMutation(async () => {
  const groups = await loadStashGroups();
  let changed = false;
  const next = groups.map((group) => {
    if (group.id !== groupId) return group;
    changed = true;
    return { ...group, locked: !group.locked };
  });
  if (!changed) {
    return groups;
  }
  return saveStashGroups(next);
  });
}

export function deleteStashItem(
  groupId: string,
  itemId: string
): Promise<StashMutationResult> {
  return enqueueStashMutation(async () => {
  const groups = await loadStashGroups();
  const targetGroup = groups.find((group) => group.id === groupId);
  if (!targetGroup) {
    return { deleted: false, reason: 'not_found', groups };
  }
  if (targetGroup.locked) {
    return { deleted: false, reason: 'locked', groups };
  }
  const hasItem = targetGroup.tabs.some((item) => item.id === itemId);
  if (!hasItem) {
    return { deleted: false, reason: 'not_found', groups };
  }

  const nextGroups = groups
    .map((group) => {
      if (group.id !== groupId) return group;
      const remainingTabs = group.tabs.filter((item) => item.id !== itemId);
      if (remainingTabs.length === 0) return null;
      return { ...group, tabs: remainingTabs };
    })
    .filter((group): group is StashGroup => group !== null);

  const saved = await saveStashGroups(nextGroups);
  return { deleted: true, groups: saved };
  });
}

export function deleteStashGroup(groupId: string): Promise<StashMutationResult> {
  return enqueueStashMutation(async () => {
  const groups = await loadStashGroups();
  const targetGroup = groups.find((group) => group.id === groupId);
  if (!targetGroup) {
    return { deleted: false, reason: 'not_found', groups };
  }
  if (targetGroup.locked) {
    return { deleted: false, reason: 'locked', groups };
  }

  const nextGroups = groups.filter((group) => group.id !== groupId);
  const saved = await saveStashGroups(nextGroups);
  return { deleted: true, groups: saved };
  });
}

export function restoreStashItem(
  groupId: string,
  itemId: string,
  removeOnRestore?: boolean
): Promise<RestoreResult> {
  return enqueueStashMutation(async () => {
  const [groups, prefs] = await Promise.all([
    loadStashGroups(),
    loadTabStashPrefs(),
  ]);
  const targetGroup = groups.find((group) => group.id === groupId);
  const targetItem = targetGroup?.tabs.find((item) => item.id === itemId);
  if (!targetGroup || !targetItem) {
    return { restoredCount: 0, keptInStash: true, groups };
  }

  const safeUrl = normalizeStashableUrl(targetItem.url);
  if (!safeUrl || isRestrictedForStash(safeUrl)) {
    return { restoredCount: 0, keptInStash: true, groups };
  }

  const tabsApi = ensureChromeTabsApi();
  await tabsApi.create({ url: safeUrl, active: true });

  const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
  if (!shouldRemove) {
    return { restoredCount: 1, keptInStash: true, groups };
  }

  const nextGroups = groups
    .map((group) => {
      if (group.id !== groupId) return group;
      const remainingTabs = group.tabs.filter((item) => item.id !== itemId);
      if (remainingTabs.length === 0) return null;
      return { ...group, tabs: remainingTabs };
    })
    .filter((group): group is StashGroup => group !== null);

  const saved = await saveStashGroups(nextGroups);
  return { restoredCount: 1, keptInStash: false, groups: saved };
  });
}

export function restoreStashItems(
  groupId: string,
  itemIds: string[],
  removeOnRestore?: boolean
): Promise<RestoreResult> {
  return enqueueStashMutation(async () => {
    const selectedSet = new Set(itemIds.filter(Boolean));
    const [groups, prefs] = await Promise.all([
      loadStashGroups(),
      loadTabStashPrefs(),
    ]);
    if (selectedSet.size === 0) {
      return { restoredCount: 0, keptInStash: true, groups };
    }

    const targetGroup = groups.find((group) => group.id === groupId);
    if (!targetGroup) {
      return { restoredCount: 0, keptInStash: true, groups };
    }

    const restorable: Array<{ id: string; url: string }> = [];
    for (const item of targetGroup.tabs) {
      if (!selectedSet.has(item.id)) continue;
      const safeUrl = normalizeStashableUrl(item.url);
      if (!safeUrl || isRestrictedForStash(safeUrl)) continue;
      restorable.push({ id: item.id, url: safeUrl });
    }

    if (restorable.length === 0) {
      return { restoredCount: 0, keptInStash: true, groups };
    }

    const tabsApi = ensureChromeTabsApi();
    const succeededIds = new Set<string>();
    for (let i = 0; i < restorable.length; i += 1) {
      const entry = restorable[i];
      await tabsApi.create({ url: entry.url, active: restorable.length === 1 });
      succeededIds.add(entry.id);
    }

    const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
    if (!shouldRemove || succeededIds.size === 0) {
      return { restoredCount: succeededIds.size, keptInStash: true, groups };
    }

    const nextGroups = groups
      .map((group) => {
        if (group.id !== groupId) return group;
        const remainingTabs = group.tabs.filter((item) => !succeededIds.has(item.id));
        if (remainingTabs.length === 0) return null;
        return { ...group, tabs: remainingTabs };
      })
      .filter((group): group is StashGroup => group !== null);

    const saved = await saveStashGroups(nextGroups);
    return { restoredCount: succeededIds.size, keptInStash: false, groups: saved };
  });
}

export function restoreStashGroup(
  groupId: string,
  removeOnRestore?: boolean
): Promise<RestoreResult> {
  return enqueueStashMutation(async () => {
  const [groups, prefs] = await Promise.all([
    loadStashGroups(),
    loadTabStashPrefs(),
  ]);
  const targetGroup = groups.find((group) => group.id === groupId);
  if (!targetGroup) {
    return { restoredCount: 0, keptInStash: true, groups };
  }

  const restorableUrls = targetGroup.tabs
    .map((item) => normalizeStashableUrl(item.url))
    .filter((url): url is string => Boolean(url) && !isRestrictedForStash(url));

  if (restorableUrls.length === 0) {
    return { restoredCount: 0, keptInStash: true, groups };
  }

  const tabsApi = ensureChromeTabsApi();
  for (const url of restorableUrls) {
    await tabsApi.create({ url, active: false });
  }

  const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
  if (!shouldRemove) {
    return { restoredCount: restorableUrls.length, keptInStash: true, groups };
  }

  const nextGroups = groups.filter((group) => group.id !== groupId);
  const saved = await saveStashGroups(nextGroups);
  return { restoredCount: restorableUrls.length, keptInStash: false, groups: saved };
  });
}

export function restoreAllStashGroups(
  removeOnRestore?: boolean
): Promise<RestoreAllStashResult> {
  return enqueueStashMutation(async () => {
    const [groups, prefs] = await Promise.all([
      loadStashGroups(),
      loadTabStashPrefs(),
    ]);
    if (groups.length === 0) {
      return {
        groups: [],
        restoredCount: 0,
        failedCount: 0,
        keptLockedGroups: 0,
        keptInStash: false,
      };
    }

    const tabsApi = ensureChromeTabsApi();
    const shouldRemove = removeOnRestore ?? prefs.removeOnRestore;
    let restoredCount = 0;
    let failedCount = 0;
    let keptLockedGroups = 0;

    const succeededIdsByGroup = new Map<string, Set<string>>();

    for (const group of groups) {
      const succeededIds = new Set<string>();
      for (const item of group.tabs) {
        const safeUrl = normalizeStashableUrl(item.url);
        if (!safeUrl || isRestrictedForStash(safeUrl)) {
          failedCount += 1;
          continue;
        }
        try {
          await tabsApi.create({ url: safeUrl, active: false });
          restoredCount += 1;
          succeededIds.add(item.id);
        } catch {
          failedCount += 1;
        }
      }
      succeededIdsByGroup.set(group.id, succeededIds);
    }

    if (!shouldRemove) {
      return {
        groups,
        restoredCount,
        failedCount,
        keptLockedGroups: groups.filter((g) => g.locked).length,
        keptInStash: true,
      };
    }

    const nextGroups: StashGroup[] = [];
    for (const group of groups) {
      if (group.locked) {
        keptLockedGroups += 1;
        nextGroups.push(group);
        continue;
      }
      const succeeded = succeededIdsByGroup.get(group.id);
      const remaining = succeeded
        ? group.tabs.filter((item) => !succeeded.has(item.id))
        : group.tabs;
      if (remaining.length > 0) {
        nextGroups.push({ ...group, tabs: remaining });
      }
    }

    const saved = await saveStashGroups(nextGroups);
    return {
      groups: saved,
      restoredCount,
      failedCount,
      keptLockedGroups,
      keptInStash: false,
    };
  });
}

export function filterStashGroups(groups: StashGroup[], query: string): StashGroup[] {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) {
    return groups;
  }

  const out: StashGroup[] = [];
  for (const group of groups) {
    if (group.name.toLowerCase().includes(q)) {
      out.push(group);
      continue;
    }
    const matchingTabs = group.tabs.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
    );
    if (matchingTabs.length > 0) {
      out.push({ ...group, tabs: matchingTabs });
    }
  }
  return out;
}

export function exportStashAsOneTabText(groups: StashGroup[]): string {
  return groups
    .filter((group) => group.tabs.length > 0)
    .map((group) =>
      group.tabs
        .map((item) => {
          const singleLineTitle =
            item.title.replace(/[\r\n]+/g, ' ').trim() ||
            extractTabHostname(item.url) ||
            item.url;
          return `${item.url} | ${singleLineTitle}`;
        })
        .join('\n')
    )
    .join('\n\n');
}

export function exportStashAsJson(
  groups: StashGroup[],
  now: number = Date.now()
): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: now,
      groups,
    },
    null,
    2
  );
}

function makeImportError(
  errorCode: 'empty_input' | 'invalid_json' | 'invalid_schema' | 'no_valid_items'
): StashImportParseResult {
  switch (errorCode) {
    case 'empty_input':
      return {
        ok: false,
        errorCode,
        messageZh: '请先粘贴 OneTab 文本或 JSON 备份内容',
        messageEn: 'Paste OneTab text or JSON backup content first.',
      };
    case 'invalid_json':
      return {
        ok: false,
        errorCode,
        messageZh: 'JSON 格式解析失败，请检查括号与引号是否完整',
        messageEn: 'Invalid JSON syntax. Please check braces and quotes.',
      };
    case 'invalid_schema':
      return {
        ok: false,
        errorCode,
        messageZh: 'JSON 结构不支持，需包含 version: 1 与 groups 数组或分组列表',
        messageEn: 'Unsupported JSON schema. Expected { version: 1, groups: [...] } or group array.',
      };
    case 'no_valid_items':
      return {
        ok: false,
        errorCode,
        messageZh: '未检测到可导入的有效网页链接（或全部因重复/受限被跳过）',
        messageEn: 'No valid importable URLs found (all lines were invalid, restricted, or duplicates).',
      };
  }
}

function collectExistingIds(groups: StashGroup[]): {
  groupIds: Set<string>;
  itemIds: Set<string>;
} {
  const groupIds = new Set<string>();
  const itemIds = new Set<string>();
  for (const group of groups) {
    groupIds.add(group.id);
    for (const item of group.tabs) {
      itemIds.add(item.id);
    }
  }
  return { groupIds, itemIds };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseStashImportPayload(
  rawInput: string,
  existingGroups: StashGroup[],
  dedupe: boolean,
  now: number = Date.now()
): StashImportParseResult {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return makeImportError('empty_input');
  }

  const seenUrlKeys = dedupe ? collectExistingUrlKeys(existingGroups) : new Set<string>();
  const { groupIds: seenGroupIds, itemIds: seenItemIds } =
    collectExistingIds(existingGroups);
  const safeNow =
    typeof now === 'number' && Number.isFinite(now) && now > 0
      ? Math.trunc(now)
      : Date.now();

  let addedTabs = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;
  const newGroups: StashGroup[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return makeImportError('invalid_json');
    }

    let rawGroups: unknown[];
    if (Array.isArray(parsed)) {
      rawGroups = parsed;
    } else if (isPlainObject(parsed)) {
      if ('version' in parsed && parsed.version !== undefined && parsed.version !== 1) {
        return makeImportError('invalid_schema');
      }
      if (Array.isArray(parsed.groups)) {
        rawGroups = parsed.groups;
      } else if (Array.isArray(parsed.tabs)) {
        rawGroups = [
          {
            name: typeof parsed.name === 'string' ? parsed.name : '',
            locked: Boolean(parsed.locked),
            createdAt: parsed.createdAt,
            tabs: parsed.tabs,
          },
        ];
      } else if (Array.isArray(parsed.items)) {
        rawGroups = [
          {
            name:
              typeof parsed.name === 'string'
                ? parsed.name
                : typeof parsed.title === 'string'
                  ? parsed.title
                  : '',
            locked: Boolean(parsed.locked),
            createdAt: parsed.createdAt,
            tabs: parsed.items,
          },
        ];
      } else {
        return makeImportError('invalid_schema');
      }
    } else {
      return makeImportError('invalid_schema');
    }

    if (rawGroups.length === 0) {
      return makeImportError('no_valid_items');
    }

    let validGroupShapeSeen = false;
    for (const rawGroup of rawGroups) {
      if (!isPlainObject(rawGroup)) {
        skippedInvalid += 1;
        continue;
      }
      const rawTabList = Array.isArray(rawGroup.tabs)
        ? rawGroup.tabs
        : Array.isArray(rawGroup.items)
          ? rawGroup.items
          : null;
      if (!rawTabList) {
        skippedInvalid += 1;
        continue;
      }
      validGroupShapeSeen = true;

      const createdAt =
        typeof rawGroup.createdAt === 'number' &&
        Number.isFinite(rawGroup.createdAt) &&
        rawGroup.createdAt > 0
          ? Math.trunc(rawGroup.createdAt)
          : safeNow;

      const importedTabs: StashedTabItem[] = [];
      for (const rawTab of rawTabList) {
        if (!isPlainObject(rawTab)) {
          skippedInvalid += 1;
          continue;
        }
        const cleanUrl = normalizeStashableUrl(
          typeof rawTab.url === 'string' ? rawTab.url : null
        );
        if (!cleanUrl) {
          skippedInvalid += 1;
          continue;
        }
        const urlKey = normalizeStashUrlKey(cleanUrl);
        if (dedupe && seenUrlKeys.has(urlKey)) {
          skippedDuplicates += 1;
          continue;
        }
        if (dedupe && urlKey) {
          seenUrlKeys.add(urlKey);
        }

        let itemId = typeof rawTab.id === 'string' ? rawTab.id.trim() : '';
        if (!itemId || seenItemIds.has(itemId)) {
          itemId = createStashId('tab');
          while (seenItemIds.has(itemId)) {
            itemId = createStashId('tab');
          }
        }
        seenItemIds.add(itemId);

        const title =
          typeof rawTab.title === 'string' && rawTab.title.trim()
            ? rawTab.title.trim()
            : extractTabHostname(cleanUrl) || cleanUrl;
        const favIconUrl = sanitizeFavIconUrl(
          typeof rawTab.favIconUrl === 'string' ? rawTab.favIconUrl : undefined
        );
        const rawStashedAt = rawTab.stashedAt ?? rawTab.addedAt;
        const stashedAt =
          typeof rawStashedAt === 'number' &&
          Number.isFinite(rawStashedAt) &&
          rawStashedAt > 0
            ? Math.trunc(rawStashedAt)
            : createdAt;

        const item: StashedTabItem = {
          id: itemId,
          url: cleanUrl,
          title,
          stashedAt,
        };
        if (favIconUrl) {
          item.favIconUrl = favIconUrl;
        }
        importedTabs.push(item);
        addedTabs += 1;
      }

      if (importedTabs.length > 0) {
        let groupId = typeof rawGroup.id === 'string' ? rawGroup.id.trim() : '';
        if (!groupId || seenGroupIds.has(groupId)) {
          groupId = createStashId('grp');
          while (seenGroupIds.has(groupId)) {
            groupId = createStashId('grp');
          }
        }
        seenGroupIds.add(groupId);

        const groupName =
          typeof rawGroup.name === 'string'
            ? rawGroup.name.trim()
            : typeof rawGroup.title === 'string'
              ? rawGroup.title.trim()
              : '';

        newGroups.push({
          id: groupId,
          name: groupName,
          createdAt,
          locked: Boolean(rawGroup.locked),
          tabs: importedTabs,
        });
      }
    }

    if (!validGroupShapeSeen) {
      return makeImportError('invalid_schema');
    }
    if (addedTabs === 0) {
      return makeImportError('no_valid_items');
    }

    return {
      ok: true,
      newGroups,
      addedTabs,
      skippedDuplicates,
      skippedInvalid,
    };
  }

  // OneTab text format: groups separated by blank lines; each line "URL | Title" or bare URL
  const lines = trimmed.split(/\r?\n/);
  const blocks: string[][] = [];
  let currentBlock: string[] = [];

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) {
      if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
      continue;
    }
    currentBlock.push(cleanLine);
  }
  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  for (let blockIdx = 0; blockIdx < blocks.length; blockIdx += 1) {
    const block = blocks[blockIdx];
    const blockTabs: StashedTabItem[] = [];
    const blockTimestamp = safeNow - blockIdx;

    for (const line of block) {
      const pipeMatch =
        line.match(/^(\S+?)\s*\|\s*(.*)$/) ?? line.match(/^(.+?)\s+\|\s*(.*)$/);
      const candidateUrl = pipeMatch ? pipeMatch[1] : line;
      const rawTitle = pipeMatch ? pipeMatch[2].trim() : '';

      const cleanUrl = normalizeStashableUrl(candidateUrl);
      if (!cleanUrl) {
        skippedInvalid += 1;
        continue;
      }

      const urlKey = normalizeStashUrlKey(cleanUrl);
      if (dedupe && seenUrlKeys.has(urlKey)) {
        skippedDuplicates += 1;
        continue;
      }
      if (dedupe && urlKey) {
        seenUrlKeys.add(urlKey);
      }

      let itemId = createStashId('tab');
      while (seenItemIds.has(itemId)) {
        itemId = createStashId('tab');
      }
      seenItemIds.add(itemId);

      blockTabs.push({
        id: itemId,
        url: cleanUrl,
        title: rawTitle || extractTabHostname(cleanUrl) || cleanUrl,
        stashedAt: blockTimestamp,
      });
      addedTabs += 1;
    }

    if (blockTabs.length > 0) {
      let groupId = createStashId('grp');
      while (seenGroupIds.has(groupId)) {
        groupId = createStashId('grp');
      }
      seenGroupIds.add(groupId);

      newGroups.push({
        id: groupId,
        name: '',
        createdAt: blockTimestamp,
        locked: false,
        tabs: blockTabs,
      });
    }
  }

  if (addedTabs === 0) {
    return makeImportError('no_valid_items');
  }

  return {
    ok: true,
    newGroups,
    addedTabs,
    skippedDuplicates,
    skippedInvalid,
  };
}

export function importStashPayload(
  rawInput: string,
  options?: { dedupe?: boolean; now?: number }
): Promise<ImportStashResult> {
  return enqueueStashMutation(async () => {
  const [existingGroups, prefs] = await Promise.all([
    loadStashGroups(),
    loadTabStashPrefs(),
  ]);
  const useDedupe = options?.dedupe ?? prefs.dedupeOnStash;
  const parsed = parseStashImportPayload(
    rawInput,
    existingGroups,
    useDedupe,
    options?.now
  );
  if (!parsed.ok) {
    return parsed;
  }

  const saved = await saveStashGroups([...parsed.newGroups, ...existingGroups]);
  return {
    ok: true,
    addedGroups: parsed.newGroups.length,
    addedTabs: parsed.addedTabs,
    skippedDuplicates: parsed.skippedDuplicates,
    skippedInvalid: parsed.skippedInvalid,
    groups: saved,
  };
  });
}

export function formatStashGroupDate(createdAt: number, lang: Lang): string {
  if (!Number.isFinite(createdAt) || createdAt <= 0) {
    return lang === 'zh' ? '未知时间' : 'Unknown time';
  }
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) {
    return lang === 'zh' ? '未知时间' : 'Unknown time';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}
