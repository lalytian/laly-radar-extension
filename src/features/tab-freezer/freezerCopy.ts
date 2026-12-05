import type { Lang } from '../../types/radar';
import type { AutoFreezeMinutes, TabProtectionReason } from '../browser-tools';
import type { TabGroupColor } from './types';

export interface FreezerCopy {
  loadingLabel: string;
  permUnavailable: string;
  permDenied: string;
  totalLabel: (n: number) => string;
  activeLabel: (n: number) => string;
  frozenLabel: (n: number) => string;
  protectedLabel: (n: number) => string;
  freezeAllBtn: string;
  freezeAllCountBtn: (n: number) => string;
  wakeAllBtn: string;
  scopeCurrent: string;
  scopeAll: string;
  freezeDoneNotice: (succeeded: number, skipped: number) => string;
  wakeDoneNotice: (succeeded: number) => string;
  autoFreezeLabel: string;
  autoOptions: Record<AutoFreezeMinutes, string>;
  whitelistTitle: string;
  whitelistCurrentBtn: string;
  whitelistCurrentDone: string;
  whitelistInputPlaceholder: string;
  whitelistAddBtn: string;
  whitelistEmptyHint: string;
  whitelistEmptyError: string;
  whitelistInvalidError: string;
  emptyTabsTitle: string;
  emptyTabsHint: string;
  statusFrozen: string;
  statusFreezable: string;
  protectionLabels: Record<Exclude<TabProtectionReason, null>, string>;
  freezeBtn: string;
  wakeBtn: string;
  lockTitle: string;
  unlockTitle: string;
  removeWhitelistTitle: (domain: string) => string;
  actionErrorFallback: string;
  retryBtn: string;
  nativeTip: string;
  activateTabTitle: string;
  untitledGroup: string;
  ungroupedTitle: string;
  freezeGroupBtn: string;
  bookmarkBtnTitle: string;
  dragTabTitle: string;
  movedToGroupNotice: (groupTitle: string) => string;
  ungroupedNotice: string;
  bookmarkSavedNotice: string;
  bookmarkAlreadyNotice: string;
  enterMultiSelect: string;
  exitMultiSelect: string;
  selectAllShort: string;
  clearSelectShort: string;
  selectedSummary: (count: number) => string;
  freezeSelectedBtn: (count: number) => string;
  wakeSelectedBtn: (count: number) => string;
  selectTabAria: string;
  dropFreezeNotice: (frozen: number, protectedCount: number, unmatched: number) => string;
  dropGroupFreezeNotice: (groupTitle: string, moved: number, frozen: number, protectedCount: number) => string;
  dropUnmatchedNotice: string;
  dropHint: string;
}

export const TAB_GROUP_COLOR_HEX: Record<TabGroupColor, string> = {
  grey: '#5f6368',
  blue: '#1a73e8',
  red: '#d93025',
  yellow: '#f9ab00',
  green: '#1e8e3e',
  pink: '#d01884',
  purple: '#9334e6',
  cyan: '#007b83',
  orange: '#e8710a',
};

export const FREEZER_COPY: Record<Lang, FreezerCopy> = {
  zh: {
    loadingLabel: '正在检查浏览器权限…',
    permUnavailable: '当前环境不支持可选权限申请，请在 Chrome 扩展侧边栏中打开。',
    permDenied: '未授予 tabs 与 tabGroups 权限，无法读取或冻结标签页。请点击下方按钮重试授权。',
    totalLabel: (n) => `共 ${n} 页`,
    activeLabel: (n) => `活跃 ${n}`,
    frozenLabel: (n) => `已冻结 ${n}`,
    protectedLabel: (n) => `受保护 ${n}`,
    freezeAllBtn: '一键冻结',
    freezeAllCountBtn: (n) => `一键冻结 (${n})`,
    wakeAllBtn: '全部唤醒',
    scopeCurrent: '当前窗口',
    scopeAll: '全部窗口',
    freezeDoneNotice: (succeeded, skipped) =>
      succeeded > 0
        ? `已一键冻结 ${succeeded} 个非活跃标签页（跳过受保护 ${skipped} 个）`
        : '当前范围暂无可冻结的非活跃标签页',
    wakeDoneNotice: (succeeded) =>
      succeeded > 0 ? `已唤醒 ${succeeded} 个已冻结标签页` : '当前没有需要唤醒的标签页',
    autoFreezeLabel: '后台定时自动冻结',
    autoOptions: {
      0: '关闭',
      5: '空闲 5 分钟',
      15: '空闲 15 分钟',
      30: '空闲 30 分钟',
      60: '空闲 60 分钟',
    },
    whitelistTitle: '域名白名单',
    whitelistCurrentBtn: '加白当前页',
    whitelistCurrentDone: '当前页已加白',
    whitelistInputPlaceholder: '输入域名，如 github.com 或 [::1]',
    whitelistAddBtn: '添加',
    whitelistEmptyHint: '白名单域名下的标签页不会被手动批冻或后台自动冻结。',
    whitelistEmptyError: '请输入需要保护的域名。',
    whitelistInvalidError: '域名格式无效（禁止空白、非 http/https 协议或未加方括号的冒号）。',
    emptyTabsTitle: '当前窗口暂无可展示的标签页',
    emptyTabsHint: '打开网页标签后，将在此实时显示冻结与保护状态。',
    statusFrozen: '已冻结',
    statusFreezable: '可冻结',
    protectionLabels: {
      active: '当前页',
      pinned: '已固定',
      audible: '播放音频',
      system: '系统页',
      locked: '已锁定',
      whitelist: '白名单',
    },
    freezeBtn: '冻结',
    wakeBtn: '唤醒',
    lockTitle: '锁定防冻结',
    unlockTitle: '取消锁定',
    removeWhitelistTitle: (domain) => `移除白名单域名 ${domain}`,
    actionErrorFallback: '读取或保存冻结配置失败，请重试。',
    retryBtn: '重试',
    nativeTip: '点击标签页可立即切换激活（冻结页会自动唤醒）；使用 Chrome 原生 discard 释放内存，卸载扩展不丢标签。',
    activateTabTitle: '点击切换到该标签页（冻结页会自动唤醒）',
    untitledGroup: '未命名标签组',
    ungroupedTitle: '未分组标签页',
    freezeGroupBtn: '冻结本组',
    bookmarkBtnTitle: '收藏到浏览器书签 / Laly 收藏',
    dragTabTitle: '拖拽移动到标签组或未分组区域',
    movedToGroupNotice: (groupTitle) => `已移入标签组「${groupTitle}」`,
    ungroupedNotice: '已移出标签组',
    bookmarkSavedNotice: '已收藏到 Chrome 书签',
    bookmarkAlreadyNotice: '该网页已在目标书签目录中',
    enterMultiSelect: '多选',
    exitMultiSelect: '单选',
    selectAllShort: '全选',
    clearSelectShort: '取消',
    selectedSummary: (count) => `已选 ${count}`,
    freezeSelectedBtn: (count) => (count > 0 ? `冻结选中 (${count})` : '冻结选中'),
    wakeSelectedBtn: (count) => (count > 0 ? `唤醒选中 (${count})` : '唤醒选中'),
    selectTabAria: '选择标签',
    dropFreezeNotice: (frozen, protectedCount, unmatched) => {
      const parts: string[] = [];
      if (frozen > 0) parts.push(`已冻结 ${frozen} 个标签页`);
      if (protectedCount > 0) parts.push(`跳过受保护/已冻结 ${protectedCount} 个`);
      if (unmatched > 0) parts.push(`未匹配打开标签 ${unmatched} 项`);
      return parts.join(' · ') || '拖入标签暂无法冻结';
    },
    dropGroupFreezeNotice: (groupTitle, moved, frozen, protectedCount) => {
      const parts: string[] = [];
      if (moved > 0) parts.push(`已移入「${groupTitle}」${moved} 页`);
      if (frozen > 0) parts.push(`冻结 ${frozen} 页`);
      if (protectedCount > 0) parts.push(`受保护跳过 ${protectedCount} 页`);
      return parts.join(' · ') || `已归入「${groupTitle}」`;
    },
    dropUnmatchedNotice: '未在当前打开标签中匹配到可冻结页面（可先在浏览器中打开后再拖入）',
    dropHint: '松开即可冻结匹配标签（拖到标签组卡片上可同时归组）',
  },
  en: {
    loadingLabel: 'Checking browser permissions…',
    permUnavailable: 'Optional permissions API is unavailable in this environment.',
    permDenied: 'tabs and tabGroups permissions were not granted. Click below to retry.',
    totalLabel: (n) => `${n} tabs`,
    activeLabel: (n) => `Active ${n}`,
    frozenLabel: (n) => `Frozen ${n}`,
    protectedLabel: (n) => `Protected ${n}`,
    freezeAllBtn: 'One-Click Freeze',
    freezeAllCountBtn: (n) => `One-Click Freeze (${n})`,
    wakeAllBtn: 'Wake All',
    scopeCurrent: 'Current Window',
    scopeAll: 'All Windows',
    freezeDoneNotice: (succeeded, skipped) =>
      succeeded > 0
        ? `Froze ${succeeded} idle tab${succeeded === 1 ? '' : 's'} (skipped ${skipped} protected)`
        : 'No freezable idle tabs in this scope',
    wakeDoneNotice: (succeeded) =>
      succeeded > 0
        ? `Woke ${succeeded} frozen tab${succeeded === 1 ? '' : 's'}`
        : 'No frozen tabs to wake',
    autoFreezeLabel: 'Auto-freeze idle tabs',
    autoOptions: {
      0: 'Off',
      5: 'After 5 min',
      15: 'After 15 min',
      30: 'After 30 min',
      60: 'After 60 min',
    },
    whitelistTitle: 'Domain Whitelist',
    whitelistCurrentBtn: 'Whitelist Current',
    whitelistCurrentDone: 'Current Whitelisted',
    whitelistInputPlaceholder: 'Domain e.g. github.com or [::1]',
    whitelistAddBtn: 'Add',
    whitelistEmptyHint: 'Tabs matching whitelisted domains are skipped during batch and auto-freeze.',
    whitelistEmptyError: 'Enter a domain to whitelist.',
    whitelistInvalidError: 'Invalid domain (no spaces, restricted schemes, or unbracketed colons).',
    emptyTabsTitle: 'No open tabs in current window',
    emptyTabsHint: 'Open tabs will appear here with live freeze and protection status.',
    statusFrozen: 'Frozen',
    statusFreezable: 'Idle',
    protectionLabels: {
      active: 'Active',
      pinned: 'Pinned',
      audible: 'Audible',
      system: 'System',
      locked: 'Locked',
      whitelist: 'Whitelist',
    },
    freezeBtn: 'Freeze',
    wakeBtn: 'Wake',
    lockTitle: 'Lock from freezing',
    unlockTitle: 'Unlock tab',
    removeWhitelistTitle: (domain) => `Remove ${domain} from whitelist`,
    actionErrorFallback: 'Failed to read or update tab freezer state. Please retry.',
    retryBtn: 'Retry',
    nativeTip: 'Click any tab row to focus it (frozen tabs wake automatically); uses native chrome.tabs.discard.',
    activateTabTitle: 'Click to switch to tab (wakes if frozen)',
    untitledGroup: 'Untitled Group',
    ungroupedTitle: 'Ungrouped Tabs',
    freezeGroupBtn: 'Freeze Group',
    bookmarkBtnTitle: 'Save to Chrome Bookmarks / Laly Favorites',
    dragTabTitle: 'Drag to move into or out of a tab group',
    movedToGroupNotice: (groupTitle) => `Moved into group "${groupTitle}"`,
    ungroupedNotice: 'Removed from tab group',
    bookmarkSavedNotice: 'Saved to Chrome Bookmarks',
    bookmarkAlreadyNotice: 'Already exists in target bookmark folder',
    enterMultiSelect: 'Multi-Select',
    exitMultiSelect: 'Single',
    selectAllShort: 'All',
    clearSelectShort: 'Clear',
    selectedSummary: (count) => `${count} selected`,
    freezeSelectedBtn: (count) => (count > 0 ? `Freeze (${count})` : 'Freeze'),
    wakeSelectedBtn: (count) => (count > 0 ? `Wake (${count})` : 'Wake'),
    selectTabAria: 'Select tab',
    dropFreezeNotice: (frozen, protectedCount, unmatched) => {
      const parts: string[] = [];
      if (frozen > 0) parts.push(`Froze ${frozen} tab(s)`);
      if (protectedCount > 0) parts.push(`skipped ${protectedCount} protected/frozen`);
      if (unmatched > 0) parts.push(`${unmatched} unmatched URL(s)`);
      return parts.join(' · ') || 'No freezable tabs matched drop';
    },
    dropGroupFreezeNotice: (groupTitle, moved, frozen, protectedCount) => {
      const parts: string[] = [];
      if (moved > 0) parts.push(`Moved ${moved} to "${groupTitle}"`);
      if (frozen > 0) parts.push(`froze ${frozen}`);
      if (protectedCount > 0) parts.push(`skipped ${protectedCount} protected`);
      return parts.join(' · ') || `Processed drop for "${groupTitle}"`;
    },
    dropUnmatchedNotice: 'No open browser tab matched the dropped link.',
    dropHint: 'Drop here to freeze matching open tabs (or drop onto a group card to group + freeze)',
  },
};
