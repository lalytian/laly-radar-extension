import { enqueueStashMutation, ensureChromeTabsApi } from './stashChromeOps';
import {
  clearHibernationMarks,
  detachHibernatedItemsOnDelete,
  restoreOrWakeStashItemTab,
} from './stashHibernateOps';
import { parseStashImportPayload } from './stashParsers';
import {
  isRestrictedForStash,
  loadStashGroups,
  loadTabStashPrefs,
  normalizeStashableUrl,
  saveStashGroups,
} from './storage';
import type {
  ImportStashResult,
  RestoreAllStashResult,
  RestoreResult,
  StashGroup,
  StashMutationResult,
} from './types';

export {
  isTabEligibleForStash,
  listStashableCurrentWindowTabs,
  stashCurrentWindowTabs,
  stashSelectedTabs,
} from './stashChromeOps';

export {
  exportStashAsJson,
  exportStashAsOneTabText,
  filterStashGroups,
  formatStashGroupDate,
  parseStashImportPayload,
} from './stashParsers';

export { stashDroppedItems, type StashDropResult } from './stashDropOps';
export {
  consolidateChromeHibernateGroups,
  convertHibernatedGroupToColdStash,
  listCurrentWindowChromeGroups,
  stashWholeChromeGroup,
  toggleChromeTabGroupCollapsed,
  type WindowChromeTabGroup,
} from './stashChromeGroups';
export { reconcileHibernatedGroups } from './stashHibernateOps';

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
    const removedItem = targetGroup.tabs.find((item) => item.id === itemId);
    if (!removedItem) {
      return { deleted: false, reason: 'not_found', groups };
    }
    await detachHibernatedItemsOnDelete([removedItem]);

    const nextGroups = groups
      .map((group) => {
        if (group.id !== groupId) return group;
        const remainingTabs = group.tabs.filter((item) => item.id !== itemId);
        if (remainingTabs.length === 0) return null;
        const stillHib = remainingTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
        return {
          ...group,
          tabs: remainingTabs,
          ...(stillHib ? { hibernated: true } : { hibernated: undefined, chromeGroupId: undefined }),
        };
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

    await detachHibernatedItemsOnDelete(targetGroup.tabs);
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
    await restoreOrWakeStashItemTab(tabsApi, targetItem, { active: true });

    const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
    if (!shouldRemove) {
      if (targetItem.hibernated) {
        const cleaned = clearHibernationMarks(groups, groupId, new Set([itemId]));
        const saved = await saveStashGroups(cleaned);
        return { restoredCount: 1, keptInStash: true, groups: saved };
      }
      return { restoredCount: 1, keptInStash: true, groups };
    }

    const nextGroups = groups
      .map((group) => {
        if (group.id !== groupId) return group;
        const remainingTabs = group.tabs.filter((item) => item.id !== itemId);
        if (remainingTabs.length === 0) return null;
        const stillHib = remainingTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
        return {
          ...group,
          tabs: remainingTabs,
          ...(stillHib ? { hibernated: true } : { hibernated: undefined, chromeGroupId: undefined }),
        };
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

    const restorable = targetGroup.tabs.filter((item) => {
      if (!selectedSet.has(item.id)) return false;
      const safeUrl = normalizeStashableUrl(item.url);
      return Boolean(safeUrl && !isRestrictedForStash(safeUrl));
    });

    if (restorable.length === 0) {
      return { restoredCount: 0, keptInStash: true, groups };
    }

    const tabsApi = ensureChromeTabsApi();
    const succeededIds = new Set<string>();
    for (const item of restorable) {
      await restoreOrWakeStashItemTab(tabsApi, item, { active: restorable.length === 1 });
      succeededIds.add(item.id);
    }

    const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
    if (!shouldRemove || succeededIds.size === 0) {
      if (targetGroup.tabs.some((t) => succeededIds.has(t.id) && t.hibernated)) {
        const cleaned = clearHibernationMarks(groups, groupId, succeededIds);
        const saved = await saveStashGroups(cleaned);
        return { restoredCount: succeededIds.size, keptInStash: true, groups: saved };
      }
      return { restoredCount: succeededIds.size, keptInStash: true, groups };
    }

    const nextGroups = groups
      .map((group) => {
        if (group.id !== groupId) return group;
        const remainingTabs = group.tabs.filter((item) => !succeededIds.has(item.id));
        if (remainingTabs.length === 0) return null;
        const stillHib = remainingTabs.some((t) => Boolean(t.hibernated && t.liveTabId));
        return {
          ...group,
          tabs: remainingTabs,
          ...(stillHib ? { hibernated: true } : { hibernated: undefined, chromeGroupId: undefined }),
        };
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

    const restorableItems = targetGroup.tabs.filter((item) => {
      const url = normalizeStashableUrl(item.url);
      return Boolean(url && !isRestrictedForStash(url));
    });

    if (restorableItems.length === 0) {
      return { restoredCount: 0, keptInStash: true, groups };
    }

    const tabsApi = ensureChromeTabsApi();
    const succeededIds = new Set<string>();
    for (const item of restorableItems) {
      await restoreOrWakeStashItemTab(tabsApi, item, { active: false });
      succeededIds.add(item.id);
    }

    const shouldRemove = (removeOnRestore ?? prefs.removeOnRestore) && !targetGroup.locked;
    if (!shouldRemove) {
      if (targetGroup.hibernated) {
        const cleaned = clearHibernationMarks(groups, groupId, succeededIds);
        const saved = await saveStashGroups(cleaned);
        return { restoredCount: restorableItems.length, keptInStash: true, groups: saved };
      }
      return { restoredCount: restorableItems.length, keptInStash: true, groups };
    }

    const nextGroups = groups.filter((group) => group.id !== groupId);
    const saved = await saveStashGroups(nextGroups);
    return { restoredCount: restorableItems.length, keptInStash: false, groups: saved };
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
          await restoreOrWakeStashItemTab(tabsApi, item, { active: false });
          restoredCount += 1;
          succeededIds.add(item.id);
        } catch {
          failedCount += 1;
        }
      }
      succeededIdsByGroup.set(group.id, succeededIds);
    }

    if (!shouldRemove) {
      let next = groups;
      for (const group of groups) {
        if (group.hibernated) {
          const ids = succeededIdsByGroup.get(group.id) ?? new Set<string>();
          if (ids.size > 0) next = clearHibernationMarks(next, group.id, ids);
        }
      }
      if (next !== groups) {
        next = await saveStashGroups(next);
      }
      return {
        groups: next,
        restoredCount,
        failedCount,
        keptLockedGroups: next.filter((g) => g.locked).length,
        keptInStash: true,
      };
    }

    const nextGroups: StashGroup[] = [];
    for (const group of groups) {
      if (group.locked) {
        keptLockedGroups += 1;
        const ids = succeededIdsByGroup.get(group.id);
        nextGroups.push(
          group.hibernated && ids && ids.size > 0
            ? clearHibernationMarks([group], group.id, ids)[0]
            : group
        );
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
