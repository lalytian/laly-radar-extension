import type { Lang, MainTabId } from '../types/radar';

export type TabGroupId = 'radar' | 'guides' | 'resources' | 'browser' | 'workspace' | 'games';

export interface TabGroupMeta {
  id: TabGroupId;
  labels: Record<Lang, string>;
}

export interface TabRegistryEntry {
  id: MainTabId;
  group: TabGroupId;
  labels: Record<Lang, string>;
  descriptions: Record<Lang, string>;
  defaultEnabled: boolean;
  defaultSubTab: string;
  isLocalWorkspace: boolean;
}

export const TAB_GROUPS: readonly TabGroupMeta[] = [
  { id: 'radar', labels: { zh: '实时雷达', en: 'Live Radar' } },
  { id: 'guides', labels: { zh: 'AI 与云指南', en: 'AI & Cloud Guides' } },
  { id: 'resources', labels: { zh: '导航与阅读', en: 'Directory & Reading' } },
  { id: 'browser', labels: { zh: '浏览器工具', en: 'Browser Tools' } },
  { id: 'workspace', labels: { zh: '本地工作区', en: 'Local Workspace' } },
  { id: 'games', labels: { zh: '解压小游戏', en: 'Mini Games' } },
];

export const TAB_REGISTRY: readonly TabRegistryEntry[] = [
  {
    id: 'deals',
    group: 'radar',
    labels: { zh: '福利雷达', en: 'Deals' },
    descriptions: {
      zh: '全网 AI 额度、白嫖优惠与今日必抢线索',
      en: 'Live AI credits, freebies, and daily must-grab deals',
    },
    defaultEnabled: true,
    defaultSubTab: 'clues',
    isLocalWorkspace: false,
  },
  {
    id: 'ai-news',
    group: 'radar',
    labels: { zh: 'AI热点', en: 'AI News' },
    descriptions: {
      zh: 'AI 行业热点事件聚合、高价值信号流与事件追更',
      en: 'Live AI industry event clusters, high-signal feed & event follows',
    },
    defaultEnabled: false,
    defaultSubTab: 'events',
    isLocalWorkspace: false,
  },
  {
    id: 'reset',
    group: 'radar',
    labels: { zh: '重置雷达', en: 'Resets' },
    descriptions: {
      zh: '主流 AI 工具限额重置与加量动态追踪',
      en: 'Live AI quota resets, refills, and teaser tracker',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'trending',
    group: 'radar',
    labels: { zh: '开源热点', en: 'GitHub' },
    descriptions: {
      zh: 'GitHub 高速飙升仓库与个人关注榜',
      en: 'Fast-rising GitHub repos and personal watchlist',
    },
    defaultEnabled: false,
    defaultSubTab: 'hot',
    isLocalWorkspace: false,
  },
  {
    id: 'rankings',
    group: 'radar',
    labels: { zh: '排行榜', en: 'Rankings' },
    descriptions: {
      zh: '大模型综合能力与第三方权威评测榜单',
      en: 'LLM leaderboards and 3rd-party coding benchmarks',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'ai-cn',
    group: 'guides',
    labels: { zh: '国内AI', en: 'CN AI' },
    descriptions: {
      zh: '国内大模型厂商免费额度与开发权益指南',
      en: 'Chinese AI provider free tiers and dev perks',
    },
    defaultEnabled: false,
    defaultSubTab: 'benefits',
    isLocalWorkspace: false,
  },
  {
    id: 'ai-global',
    group: 'guides',
    labels: { zh: '海外AI', en: 'Intl AI' },
    descriptions: {
      zh: '海外 AI 平台免费试用、API 额度与模型清单',
      en: 'Global AI free trials, API credits, and model guides',
    },
    defaultEnabled: false,
    defaultSubTab: 'benefits',
    isLocalWorkspace: false,
  },
  {
    id: 'cloud-cn',
    group: 'guides',
    labels: { zh: '国内云', en: 'CN Cloud' },
    descriptions: {
      zh: '国内云厂商轻量服务器与免费试用对比',
      en: 'Chinese cloud free tiers, VPS promos, and notes',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'cloud-global',
    group: 'guides',
    labels: { zh: '国外云', en: 'Intl Cloud' },
    descriptions: {
      zh: '海外永久免费云资源与高性价比 VPS 指南',
      en: 'Global Always Free cloud tiers and VPS deals',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'relays',
    group: 'guides',
    labels: { zh: '中转站', en: 'Relays' },
    descriptions: {
      zh: 'API 中转站归档名录、框架探测、延迟测速与全库域名检索',
      en: 'API relay directory, framework probes, HTTP latency & domain lookup',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'nav',
    group: 'resources',
    labels: { zh: '导航', en: 'Nav' },
    descriptions: {
      zh: '精选开发者导航树与全量站群分类检索',
      en: 'Curated developer directory tree and full index',
    },
    defaultEnabled: false,
    defaultSubTab: 'tree',
    isLocalWorkspace: false,
  },
  {
    id: 'blog',
    group: 'resources',
    labels: { zh: '博客', en: 'Blog' },
    descriptions: {
      zh: 'Laly 博客深度教程、测评与避坑文章',
      en: 'Laly blog tutorials, reviews, and field guides',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'bookmarks',
    group: 'browser',
    labels: { zh: '浏览器书签', en: 'Bookmarks' },
    descriptions: {
      zh: '本地管理 Chrome 书签树、置顶与目录筛选',
      en: 'Manage Chrome bookmark tree, pins, and folder filters',
    },
    defaultEnabled: true,
    defaultSubTab: 'all',
    isLocalWorkspace: true,
  },
  {
    id: 'tab-stash',
    group: 'browser',
    labels: { zh: '标签收纳', en: 'Tab Stash' },
    descriptions: {
      zh: 'OneTab 风格一键收纳标签页、分组恢复与导入导出',
      en: 'OneTab-style tab stashing, grouped restore, and import/export',
    },
    defaultEnabled: true,
    defaultSubTab: 'all',
    isLocalWorkspace: true,
  },
  {
    id: 'tab-freezer',
    group: 'browser',
    labels: { zh: '内存冻结', en: 'Tab Freezer' },
    descriptions: {
      zh: '原生 discard 冻结非活跃标签页释放内存并支持白名单保护',
      en: 'Native tab discard to free RAM with smart & whitelist protection',
    },
    defaultEnabled: true,
    defaultSubTab: 'all',
    isLocalWorkspace: true,
  },
  {
    id: 'ip-check',
    group: 'browser',
    labels: { zh: 'IP 检测', en: 'IP Check' },
    descriptions: {
      zh: '按需检测出口 IP 纯净度、多路分流、WebRTC 泄露与 AI 防风控环境',
      en: 'On-demand exit IP purity, split-routing, WebRTC leak & AI anti-risk audit',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: true,
  },
  {
    id: 'qr-shortlink', group: 'browser', defaultEnabled: false, defaultSubTab: 'all', isLocalWorkspace: true,
    labels: { zh: '二维码 & 短链', en: 'QR & Shortlink' },
    descriptions: { zh: '离线二维码生成与识图解码 + 阅后即焚 / 定时失效短链', en: 'Offline QR studio & ephemeral expiring shortlinks' },
  },
  {
    id: 'totp-calc', group: 'browser', defaultEnabled: false, defaultSubTab: 'all', isLocalWorkspace: true,
    labels: { zh: '2FA 换算', en: '2FA Calc' },
    descriptions: { zh: '纯内存离线 TOTP 验证码实时换算，支持密钥、otpauth 与截图识码', en: 'Zero-storage offline TOTP calculator for secrets, otpauth & QR images' },
  },
  {
    id: 'notes',
    group: 'workspace',
    labels: { zh: '便签', en: 'Notes' },
    descriptions: {
      zh: '本地草稿本，支持截图粘贴与快速导出',
      en: 'Local scratchpad with image paste and quick export',
    },
    defaultEnabled: true,
    defaultSubTab: 'default',
    isLocalWorkspace: true,
  },
  {
    id: 'saved',
    group: 'workspace',
    labels: { zh: '收藏', en: 'Saved' },
    descriptions: {
      zh: '跨频道收藏的内容、导航站点与 GitHub 仓库',
      en: 'Saved deals, sites, and watched GitHub repos',
    },
    defaultEnabled: true,
    defaultSubTab: 'all',
    isLocalWorkspace: true,
  },
  {
    id: 'subscriptions',
    group: 'workspace',
    labels: { zh: '订阅账单', en: 'Subscriptions' },
    descriptions: {
      zh: 'AI/云服务订阅管家：多币种月度折算、扣款倒计时、续费推进与日历导入导出',
      en: 'Multi-currency subscription ledger, renewal alerts, cycle roll & Wallos import',
    },
    defaultEnabled: false,
    defaultSubTab: 'all',
    isLocalWorkspace: false,
  },
  {
    id: 'wooden-fish',
    group: 'games',
    labels: { zh: '敲木鱼', en: 'Wooden Fish' },
    descriptions: {
      zh: '赛博敲木鱼：多皮肤、自定义功德飘字与自动连敲',
      en: 'Cyber wooden fish with skins, custom popups, and auto-tap',
    },
    defaultEnabled: false,
    defaultSubTab: 'default',
    isLocalWorkspace: true,
  },
  {
    id: 'weapon-forge',
    group: 'games',
    labels: { zh: '强化打造', en: 'Weapon Forge' },
    descriptions: {
      zh: '经典武器 +0~+15 强化、垫子仪式与保护券系统',
      en: 'Classic +0~+15 weapon forging with fodder streaks and tickets',
    },
    defaultEnabled: false,
    defaultSubTab: 'default',
    isLocalWorkspace: true,
  },
  {
    id: 'gold-mines',
    group: 'games',
    labels: { zh: '翻金寻宝', en: 'Gold Mines' },
    descriptions: {
      zh: '筹码升阶扩图至 10×10：随机事件格、固化倍率与负债风控',
      en: 'Level-scaling treasure mines up to 10x10 with random events, lock & debt risk',
    },
    defaultEnabled: false,
    defaultSubTab: 'default',
    isLocalWorkspace: true,
  },
  {
    id: 'game-mall',
    group: 'games',
    labels: { zh: '游戏商城', en: 'Game Mall' },
    descriptions: {
      zh: '统一积分与筹码兑换、木鱼/木槌升级、武器胚子与保护券交易中枢',
      en: 'Unified points & chips desk, woodfish/mallet upgrades, weapon blanks & tickets shop',
    },
    defaultEnabled: false,
    defaultSubTab: 'exchange',
    isLocalWorkspace: true,
  },
];

export const ALL_MAIN_TAB_IDS: readonly MainTabId[] = TAB_REGISTRY.map((entry) => entry.id);

export const DEFAULT_ENABLED_TABS: readonly MainTabId[] = [
  'deals',
  'bookmarks',
  'tab-stash',
  'tab-freezer',
  'notes',
  'saved',
];

export const TAB_REGISTRY_MAP: Record<MainTabId, TabRegistryEntry> = TAB_REGISTRY.reduce(
  (acc, entry) => {
    acc[entry.id] = entry;
    return acc;
  },
  {} as Record<MainTabId, TabRegistryEntry>
);

const VALID_TAB_ID_SET = new Set<string>(ALL_MAIN_TAB_IDS);

export function isValidMainTabId(value: unknown): value is MainTabId {
  return typeof value === 'string' && VALID_TAB_ID_SET.has(value);
}

export function isLocalWorkspaceTab(tab: MainTabId): boolean {
  return TAB_REGISTRY_MAP[tab].isLocalWorkspace;
}

export function isGameTab(tab: MainTabId): boolean {
  return TAB_REGISTRY_MAP[tab]?.group === 'games';
}

export function isPlayableGameTab(tab: MainTabId): boolean {
  return isGameTab(tab) && tab !== 'game-mall';
}

function enforceGameMallInvariant(list: MainTabId[]): MainTabId[] {
  const withoutMall = list.filter((id) => id !== 'game-mall');
  const firstGameIdx = withoutMall.findIndex(isPlayableGameTab);
  if (firstGameIdx === -1) {
    return withoutMall;
  }
  return [
    ...withoutMall.slice(0, firstGameIdx),
    'game-mall',
    ...withoutMall.slice(firstGameIdx),
  ];
}

/** Partition enabled tabs into non-game menu tabs and game-area tabs; forces game-mall #1 whenever any game is active. */
export function splitMenuAndGameTabs(enabledTabs: readonly MainTabId[]): {
  menuTabs: MainTabId[];
  gameTabs: MainTabId[];
} {
  const menuTabs: MainTabId[] = [];
  const playableGames: MainTabId[] = [];
  for (const id of enabledTabs) {
    if (isPlayableGameTab(id)) {
      playableGames.push(id);
    } else if (!isGameTab(id)) {
      menuTabs.push(id);
    }
  }
  return {
    menuTabs,
    gameTabs: playableGames.length > 0 ? ['game-mall', ...playableGames] : [],
  };
}

export function getTabDefaultSubTabs(): Record<MainTabId, string> {
  const out = {} as Record<MainTabId, string>;
  for (const entry of TAB_REGISTRY) {
    out[entry.id] = entry.defaultSubTab;
  }
  return out;
}

export function normalizeEnabledTabs(
  raw: unknown,
  fallback: readonly MainTabId[] = DEFAULT_ENABLED_TABS
): MainTabId[] {
  if (!Array.isArray(raw)) {
    return [...fallback];
  }
  const seen = new Set<MainTabId>();
  const out: MainTabId[] = [];
  for (const item of raw) {
    if (item === 'mini-games') {
      for (const migrated of ['wooden-fish', 'weapon-forge'] as const) {
        if (!seen.has(migrated)) {
          seen.add(migrated);
          out.push(migrated);
        }
      }
      continue;
    }
    if (isValidMainTabId(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  const normalized = enforceGameMallInvariant(out);
  if (normalized.length === 0) {
    return [...fallback];
  }
  return normalized;
}

export function resolveActiveTab(
  candidate: unknown,
  enabledTabs: readonly MainTabId[]
): MainTabId {
  const normalized = enforceGameMallInvariant(
    enabledTabs.length > 0 ? [...enabledTabs] : [...DEFAULT_ENABLED_TABS]
  );
  const safe = normalized.length > 0 ? normalized : DEFAULT_ENABLED_TABS;
  if (candidate === 'mini-games') {
    if (safe.includes('wooden-fish')) return 'wooden-fish';
    if (safe.includes('weapon-forge')) return 'weapon-forge';
    return safe[0];
  }
  if (isValidMainTabId(candidate) && safe.includes(candidate)) {
    return candidate;
  }
  return safe[0];
}

export function toggleTabEnabled(
  enabledTabs: readonly MainTabId[],
  tabId: MainTabId,
  activeTab: MainTabId
): { enabledTabs: MainTabId[]; activeTab: MainTabId; changed: boolean } {
  const current = normalizeEnabledTabs(enabledTabs, DEFAULT_ENABLED_TABS);
  if (tabId === 'game-mall') {
    return {
      enabledTabs: current,
      activeTab: resolveActiveTab(activeTab, current),
      changed: false,
    };
  }
  if (current.includes(tabId)) {
    const remainingWithoutMall = current.filter((id) => id !== 'game-mall');
    if (remainingWithoutMall.length <= 1) {
      return {
        enabledTabs: current,
        activeTab: resolveActiveTab(activeTab, current),
        changed: false,
      };
    }
    const nextEnabled = enforceGameMallInvariant(current.filter((id) => id !== tabId));
    const nextActive = nextEnabled.includes(activeTab)
      ? activeTab
      : nextEnabled[0];
    return {
      enabledTabs: nextEnabled,
      activeTab: nextActive,
      changed: true,
    };
  }
  const nextEnabled = enforceGameMallInvariant([...current, tabId]);
  return {
    enabledTabs: nextEnabled,
    activeTab: resolveActiveTab(activeTab, nextEnabled),
    changed: true,
  };
}

export function moveTabOrder(
  enabledTabs: readonly MainTabId[],
  tabId: MainTabId,
  direction: 'up' | 'down'
): MainTabId[] {
  const list = normalizeEnabledTabs(enabledTabs, DEFAULT_ENABLED_TABS);
  const idx = list.indexOf(tabId);
  if (idx === -1) return list;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) return list;
  const next = [...list];
  const tmp = next[idx];
  next[idx] = next[swapIdx];
  next[swapIdx] = tmp;
  return next;
}

/** Moves fromTabId to the slot occupied by toTabId, shifting intervening tabs smoothly. */
export function reorderTabOrder(
  enabledTabs: readonly MainTabId[],
  fromTabId: MainTabId,
  toTabId: MainTabId
): MainTabId[] {
  const list = normalizeEnabledTabs(enabledTabs, DEFAULT_ENABLED_TABS);
  const fromIdx = list.indexOf(fromTabId);
  const toIdx = list.indexOf(toTabId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

/** Pins an enabled tab to position #1 if present and not already first. */
export function moveTabToFirst(
  enabledTabs: readonly MainTabId[],
  tabId: MainTabId
): MainTabId[] {
  const list = normalizeEnabledTabs(enabledTabs, DEFAULT_ENABLED_TABS);
  const idx = list.indexOf(tabId);
  if (idx <= 0) return list;
  return [list[idx], ...list.slice(0, idx), ...list.slice(idx + 1)];
}

export function selectAllTabs(): MainTabId[] {
  return [...ALL_MAIN_TAB_IDS];
}

export function resetDefaultTabs(): MainTabId[] {
  return [...DEFAULT_ENABLED_TABS];
}

export function getGridColsForCount(count: number): 1 | 2 | 3 | 4 {
  if (count <= 1) return 1;
  if (count === 2) return 2;
  if (count === 3) return 3;
  return 4;
}

export function getGridColsClass(
  count: number
): 'grid-cols-1' | 'grid-cols-2' | 'grid-cols-3' | 'grid-cols-4' {
  const cols = getGridColsForCount(count);
  switch (cols) {
    case 1:
      return 'grid-cols-1';
    case 2:
      return 'grid-cols-2';
    case 3:
      return 'grid-cols-3';
    default:
      return 'grid-cols-4';
  }
}

export function hasGridBottomBorder(idx: number, totalCount: number): boolean {
  if (idx < 0 || totalCount <= 0 || idx >= totalCount) return false;
  const cols = getGridColsForCount(totalCount);
  const totalRows = Math.ceil(totalCount / cols);
  const rowIdx = Math.floor(idx / cols);
  return rowIdx < totalRows - 1;
}

/** Computes how many tabs stay pinned on the single-row MainTabBar before overflowing to the dropdown. */
export function computePinnedTabCount(containerWidthPx: number, totalTabs: number): number {
  if (totalTabs <= 0) return 1;
  if (totalTabs <= 4) return totalTabs;
  return containerWidthPx > 0 && containerWidthPx < 340 ? 3 : 4;
}

export function shouldPollDeals(prefs: unknown): boolean {
  if (!prefs || typeof prefs !== 'object') {
    return true;
  }
  const rawTabs = (prefs as { enabledTabs?: unknown }).enabledTabs;
  if (!Array.isArray(rawTabs)) {
    return true;
  }
  const valid = normalizeEnabledTabs(rawTabs, DEFAULT_ENABLED_TABS);
  return valid.includes('deals');
}
