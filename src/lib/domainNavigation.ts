import type { Lang, MainTabId } from '../types/radar';
import {
  DEFAULT_ENABLED_TABS,
  TAB_REGISTRY,
  TAB_REGISTRY_MAP,
  isValidMainTabId,
  splitMenuAndGameTabs,
  type TabGroupId,
} from './tabRegistry';

export type TabDomainId = 'tools' | 'radar' | 'games';
export type StartupDomainMode = 'remember' | TabDomainId;

export interface TabDomainMeta {
  id: TabDomainId;
  labels: Record<Lang, string>;
  shortLabels: Record<Lang, string>;
  groups: readonly TabGroupId[];
}

export const MAX_PINNED_TOOLS = 6;

export const DEFAULT_PINNED_TOOL_IDS: readonly MainTabId[] = [
  'bookmarks',
  'tab-stash',
  'tab-freezer',
  'notes',
];

export const TAB_DOMAINS: readonly TabDomainMeta[] = [
  {
    id: 'tools',
    labels: { zh: '工具类', en: 'Tools' },
    shortLabels: { zh: '工具', en: 'Tools' },
    groups: ['browser', 'workspace'],
  },
  {
    id: 'radar',
    labels: { zh: '雷达网站导航', en: 'Radar & Nav' },
    shortLabels: { zh: '雷达导航', en: 'Radar' },
    groups: ['radar', 'guides', 'resources'],
  },
  {
    id: 'games',
    labels: { zh: '游戏类', en: 'Games' },
    shortLabels: { zh: '游戏', en: 'Games' },
    groups: ['games'],
  },
];

export const GROUP_TO_DOMAIN: Record<TabGroupId, TabDomainId> = {
  browser: 'tools',
  workspace: 'tools',
  radar: 'radar',
  guides: 'radar',
  resources: 'radar',
  games: 'games',
};

export const ALL_TOOL_TAB_IDS: readonly MainTabId[] = TAB_REGISTRY.filter(
  (entry) => GROUP_TO_DOMAIN[entry.group] === 'tools'
).map((entry) => entry.id);

export const ALL_RADAR_TAB_IDS: readonly MainTabId[] = TAB_REGISTRY.filter(
  (entry) => GROUP_TO_DOMAIN[entry.group] === 'radar'
).map((entry) => entry.id);

export const ALL_GAME_TAB_IDS: readonly MainTabId[] = TAB_REGISTRY.filter(
  (entry) => GROUP_TO_DOMAIN[entry.group] === 'games'
).map((entry) => entry.id);

const TOOL_TAB_SET = new Set<MainTabId>(ALL_TOOL_TAB_IDS);

export function isValidTabDomain(val: unknown): val is TabDomainId {
  return val === 'tools' || val === 'radar' || val === 'games';
}

export function isValidStartupDomainMode(val: unknown): val is StartupDomainMode {
  return val === 'remember' || isValidTabDomain(val);
}

export function getTabDomain(tabId: MainTabId): TabDomainId {
  const entry = TAB_REGISTRY_MAP[tabId];
  return entry ? GROUP_TO_DOMAIN[entry.group] : 'radar';
}

export function isToolTab(tabId: MainTabId): boolean {
  return TOOL_TAB_SET.has(tabId);
}

export function splitTabsByDomain(enabledTabs: readonly MainTabId[]): {
  tools: MainTabId[];
  radar: MainTabId[];
  games: MainTabId[];
} {
  const { menuTabs, gameTabs } = splitMenuAndGameTabs(enabledTabs);
  const tools: MainTabId[] = [];
  const radar: MainTabId[] = [];
  for (const id of menuTabs) {
    if (TOOL_TAB_SET.has(id)) {
      tools.push(id);
    } else {
      radar.push(id);
    }
  }
  return { tools, radar, games: gameTabs };
}

export function normalizePinnedToolIds(
  raw: unknown,
  fallback: readonly MainTabId[] = DEFAULT_PINNED_TOOL_IDS
): MainTabId[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<MainTabId>();
  const out: MainTabId[] = [];
  for (const item of raw) {
    if (isValidMainTabId(item) && TOOL_TAB_SET.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= MAX_PINNED_TOOLS) break;
    }
  }
  return out.length > 0 ? out : [...fallback];
}

export function togglePinnedTool(
  current: readonly MainTabId[],
  tabId: MainTabId
): { pinned: MainTabId[]; changed: boolean; limitReached: boolean } {
  const list = normalizePinnedToolIds(current);
  if (!TOOL_TAB_SET.has(tabId)) {
    return { pinned: list, changed: false, limitReached: false };
  }
  if (list.includes(tabId)) {
    if (list.length <= 1) {
      return { pinned: list, changed: false, limitReached: false };
    }
    return {
      pinned: list.filter((id) => id !== tabId),
      changed: true,
      limitReached: false,
    };
  }
  if (list.length >= MAX_PINNED_TOOLS) {
    return { pinned: list, changed: false, limitReached: true };
  }
  return {
    pinned: [...list, tabId],
    changed: true,
    limitReached: false,
  };
}

export function reorderPinnedTools(
  current: readonly MainTabId[],
  fromId: MainTabId,
  toId: MainTabId
): MainTabId[] {
  const list = normalizePinnedToolIds(current);
  const fromIdx = list.indexOf(fromId);
  const toIdx = list.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return list;
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function movePinnedTool(
  current: readonly MainTabId[],
  tabId: MainTabId,
  direction: 'left' | 'right'
): MainTabId[] {
  const list = normalizePinnedToolIds(current);
  const idx = list.indexOf(tabId);
  if (idx === -1) return list;
  const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function pickTabForDomain(
  domain: TabDomainId,
  opts: {
    enabledTabs: readonly MainTabId[];
    pinnedToolIds: readonly MainTabId[];
    lastTabByDomain?: Partial<Record<TabDomainId, MainTabId>>;
  }
): MainTabId | null {
  const byDomain = splitTabsByDomain(opts.enabledTabs);
  const last = opts.lastTabByDomain?.[domain];

  if (domain === 'tools') {
    if (last && TOOL_TAB_SET.has(last)) return last;
    const pinned = normalizePinnedToolIds(opts.pinnedToolIds);
    return pinned[0] ?? byDomain.tools[0] ?? 'bookmarks';
  }
  if (domain === 'radar') {
    if (last && byDomain.radar.includes(last)) return last;
    return byDomain.radar[0] ?? 'deals';
  }
  if (byDomain.games.length === 0) return null;
  if (last && byDomain.games.includes(last)) return last;
  return byDomain.games[0];
}

export function resolveStartupNavigation(params: {
  hasSavedPrefs: boolean;
  savedActiveTab?: unknown;
  lastTabByDomain?: Partial<Record<TabDomainId, MainTabId>>;
  startupDomainMode: StartupDomainMode;
  enabledTabs: readonly MainTabId[];
  pinnedToolIds: readonly MainTabId[];
}): { domain: TabDomainId; tab: MainTabId } {
  const enabled = params.enabledTabs.length > 0 ? params.enabledTabs : DEFAULT_ENABLED_TABS;
  const pinned = normalizePinnedToolIds(params.pinnedToolIds);

  // Brand-new user: default cleanly to Tools domain (first pinned tool)
  if (!params.hasSavedPrefs) {
    const defaultTool = pinned[0] ?? 'bookmarks';
    return { domain: 'tools', tab: defaultTool };
  }

  if (params.startupDomainMode !== 'remember') {
    const targetTab = pickTabForDomain(params.startupDomainMode, {
      enabledTabs: enabled,
      pinnedToolIds: pinned,
      lastTabByDomain: params.lastTabByDomain,
    });
    if (targetTab) {
      return { domain: params.startupDomainMode, tab: targetTab };
    }
    const fallbackTool = pinned[0] ?? 'bookmarks';
    return { domain: 'tools', tab: fallbackTool };
  }

  if (isValidMainTabId(params.savedActiveTab)) {
    const tab = params.savedActiveTab;
    const domain = getTabDomain(tab);
    if (domain === 'tools' || enabled.includes(tab)) {
      return { domain, tab };
    }
  }

  const fallbackTool = pickTabForDomain('tools', {
    enabledTabs: enabled,
    pinnedToolIds: pinned,
    lastTabByDomain: params.lastTabByDomain,
  });
  return { domain: 'tools', tab: fallbackTool ?? 'bookmarks' };
}
