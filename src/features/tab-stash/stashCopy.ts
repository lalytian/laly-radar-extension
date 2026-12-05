import type { Lang } from '../../types/radar';

export interface StashCopy {
  loadingLabel: string;
  permUnavailable: string;
  permDenied: string;
  stashAll: string;
  stashOthers: string;
  restoreAllBtn: string;
  restoreAllCountBtn: (count: number) => string;
  stashing: string;
  restoreRemove: string;
  restoreKeep: string;
  dedupeOn: string;
  dedupeOff: string;
  exportText: string;
  exportJson: string;
  importBtn: string;
  searchPlaceholder: string;
  clearSearchTitle: string;
  emptyTitle: string;
  emptyHint: string;
  emptySearchTitle: string;
  emptySearchHint: string;
  lockedBadge: string;
  restoreGroupTitle: string;
  lockGroupTitle: string;
  unlockGroupTitle: string;
  renameGroupTitle: string;
  deleteGroupTitle: string;
  deleteGroupLockedTitle: string;
  deleteItemTitle: string;
  bookmarkItemTitle: string;
  bookmarkSavedNotice: string;
  bookmarkAlreadyNotice: string;
  saveRenameTitle: string;
  cancelRenameTitle: string;
  renamePlaceholder: string;
  importDialogTitle: string;
  importDialogHint: string;
  importPlaceholder: string;
  importCancel: string;
  importSubmit: string;
  importing: string;
  exportPreviewTextTitle: string;
  exportPreviewJsonTitle: string;
  exportDownloadBtn: string;
  exportCloseBtn: string;
  exportCopiedSuffix: string;
  exportFallbackSuffix: string;
  quotaError: string;
  storageError: string;
  stashEmptyNotice: string;
  stashDoneNotice: (
    stashed: number,
    closed: number,
    dupes: number,
    safety: boolean,
    hibernated?: number
  ) => string;
  importDoneNotice: (groups: number, tabs: number, dupes: number, invalid: number) => string;
  restoreDoneNotice: (count: number, kept: boolean) => string;
  restoreAllDoneNotice: (count: number, kept: boolean, lockedGroups: number) => string;
  noGroupsToExport: string;
  lockedDeleteBlocked: string;
  tabUnit: (count: number) => string;
  openTabsHeader: string;
  openTabsEmpty: string;
  activeTabBadge: string;
  selectAllShort: string;
  clearSelectShort: string;
  stashSelectedBtn: (count: number) => string;
  collapseOpenTabsTitle: string;
  expandOpenTabsTitle: string;
  stashedGroupsHeader: (count: number) => string;
  collapseAllGroups: string;
  expandAllGroups: string;
  collapseGroupTitle: string;
  expandGroupTitle: string;
  groupSelectedSummary: (selected: number, total: number) => string;
  restoreSelectedBtn: (count: number) => string;
  selectItemAria: string;
  enterMultiSelect: string;
  exitMultiSelect: string;
  stashSingleTabTitle: string;
  stashModeClose: string;
  stashModeHibernate: string;
  stashModeTitle: string;
  hibernateModeBanner: string;
  hibernatedBadge: string;
  dropNewGroupHint: string;
  dropNewGroupHibernateHint: string;
  dropIntoGroupHint: string;
  dropLockedHint: string;
  dragTabHint: string;
  newGroupBadge: string;
  updatedGroupBadge: string;
}

export const STASH_COPY: Record<Lang, StashCopy> = {
  zh: {
    loadingLabel: '正在检查标签页权限…',
    permUnavailable: '当前环境不支持 Chrome 可选权限接口，请在扩展侧边栏中重试。',
    permDenied: '未授予 tabs 与 tabGroups 权限，无法收纳或恢复标签页。',
    stashAll: '收纳全部',
    stashOthers: '收纳除当前页',
    restoreAllBtn: '一键全部恢复',
    restoreAllCountBtn: (count) => `一键全部恢复 (${count})`,
    stashing: '收纳中…',
    restoreRemove: '恢复后移除',
    restoreKeep: '恢复保留副本',
    dedupeOn: '去重: 开',
    dedupeOff: '去重: 关',
    exportText: '导出文本',
    exportJson: '导出 JSON',
    importBtn: '导入',
    searchPlaceholder: '搜索分组名、标题或网址…',
    clearSearchTitle: '清空搜索',
    emptyTitle: '暂无已收纳标签组',
    emptyHint: '点击上方「收纳全部」或「收纳除当前页」整理当前窗口标签页，也可导入 OneTab 列表。',
    emptySearchTitle: '没有匹配的收纳标签',
    emptySearchHint: '请尝试更换搜索关键词或清空搜索条件。',
    lockedBadge: '已锁定',
    restoreGroupTitle: '恢复整组标签页',
    lockGroupTitle: '锁定分组（防删除且恢复保留）',
    unlockGroupTitle: '解锁分组',
    renameGroupTitle: '重命名分组',
    deleteGroupTitle: '删除分组',
    deleteGroupLockedTitle: '分组已锁定，解锁后才可删除',
    deleteItemTitle: '移除该条标签',
    bookmarkItemTitle: '收藏到浏览器书签 / Laly 收藏',
    bookmarkSavedNotice: '已收藏到浏览器书签',
    bookmarkAlreadyNotice: '该网页已在目标书签目录中',
    saveRenameTitle: '保存名称',
    cancelRenameTitle: '取消重命名',
    renamePlaceholder: '输入分组名称…',
    importDialogTitle: '导入 OneTab 文本或 JSON',
    importDialogHint: '支持 OneTab「URL | 标题」行格式（空行分组）或导出的 JSON 备份。',
    importPlaceholder: 'https://example.com | 示例网页\nhttps://docs.example.com | 文档',
    importCancel: '取消',
    importSubmit: '确认导入',
    importing: '导入中…',
    exportPreviewTextTitle: 'OneTab 文本导出结果',
    exportPreviewJsonTitle: 'JSON 导出结果',
    exportDownloadBtn: '下载文件',
    exportCloseBtn: '关闭',
    exportCopiedSuffix: '（已复制到剪贴板）',
    exportFallbackSuffix: '（剪贴板不可用，可在下方预览或下载）',
    quotaError: '本地存储空间已满，无法保存更多收纳标签，请先清理部分旧分组。',
    storageError: '写入本地存储失败，请稍后重试。',
    stashEmptyNotice: '当前窗口没有可收纳的普通网页标签（已跳过固定页和系统内置页）。',
    stashDoneNotice: (stashed, closed, dupes, safety, hibernated = 0) => {
      const parts: string[] = [];
      if (hibernated > 0) parts.push(`已保态休眠 ${hibernated} 个标签（保留登录态）`);
      else if (stashed > 0) parts.push(`已收纳 ${stashed} 个标签`);
      else if (closed > 0) parts.push(`已关闭 ${closed} 个重复标签`);
      if (dupes > 0) parts.push(`去重跳过 ${dupes} 个`);
      if (safety) parts.push('已新建防关窗空白页');
      return parts.join('，') || '操作已完成';
    },
    importDoneNotice: (groups, tabs, dupes, invalid) => {
      const parts = [`已导入 ${groups} 组 / ${tabs} 个标签`];
      if (dupes > 0) parts.push(`跳过重复 ${dupes}`);
      if (invalid > 0) parts.push(`跳过无效 ${invalid}`);
      return parts.join('，');
    },
    restoreDoneNotice: (count, kept) =>
      kept ? `已恢复 ${count} 个标签（列表中保留副本）` : `已恢复 ${count} 个标签`,
    restoreAllDoneNotice: (count, kept, lockedGroups) => {
      if (count === 0) return '当前没有可恢复的收纳标签';
      const base = kept ? `已全部恢复 ${count} 个标签（保留收纳副本）` : `已全部恢复 ${count} 个标签`;
      return lockedGroups > 0 && !kept ? `${base}（已保留 ${lockedGroups} 个锁定分组）` : base;
    },
    noGroupsToExport: '当前没有可导出的收纳标签。',
    lockedDeleteBlocked: '该分组已锁定，无法删除。',
    tabUnit: (count) => `${count} 项`,
    openTabsHeader: '当前窗口标签页',
    openTabsEmpty: '当前窗口暂无可收纳网页标签',
    activeTabBadge: '当前',
    selectAllShort: '全选',
    clearSelectShort: '取消',
    stashSelectedBtn: (count) => (count > 0 ? `收纳选中 (${count})` : '收纳选中'),
    collapseOpenTabsTitle: '收起当前标签页列表',
    expandOpenTabsTitle: '展开当前标签页列表',
    stashedGroupsHeader: (count) => `已收纳分组 (${count})`,
    collapseAllGroups: '全部收起',
    expandAllGroups: '全部展开',
    collapseGroupTitle: '收起分组内容',
    expandGroupTitle: '展开分组内容',
    groupSelectedSummary: (selected, total) => `已选 ${selected}/${total}`,
    restoreSelectedBtn: (count) => `恢复选中 (${count})`,
    selectItemAria: '选择标签',
    enterMultiSelect: '多选',
    exitMultiSelect: '单选',
    stashSingleTabTitle: '点击收纳该标签页',
    stashModeClose: '保态休眠: 关',
    stashModeHibernate: '保态休眠: 开',
    stashModeTitle: '开启后：通过原生折叠标签组+冻结释放内存，保留 Cookie 与 sessionStorage 登录态',
    hibernateModeBanner: '保态休眠模式已开启：收纳将折叠进原生标签组并冻结释放内存，保留 Cookie / 登录态',
    hibernatedBadge: '保态休眠',
    dropNewGroupHint: '松手新建收纳分组',
    dropNewGroupHibernateHint: '松手新建保态休眠分组（保留登录态）',
    dropIntoGroupHint: '松手加入此分组',
    dropLockedHint: '分组已锁定，无法拖入',
    dragTabHint: '可拖拽到分组 / 书签 / 冻结',
    newGroupBadge: '新建分组',
    updatedGroupBadge: '已加入',
  },
  en: {
    loadingLabel: 'Checking browser tab permissions…',
    permUnavailable: 'Chrome permissions API is unavailable in this context.',
    permDenied: 'tabs & tabGroups permissions were not granted. Tab Stash remains disabled.',
    stashAll: 'Stash All',
    stashOthers: 'Stash Others',
    restoreAllBtn: 'Restore All',
    restoreAllCountBtn: (count) => `Restore All (${count})`,
    stashing: 'Stashing…',
    restoreRemove: 'Remove on restore',
    restoreKeep: 'Keep copy',
    dedupeOn: 'Dedupe: On',
    dedupeOff: 'Dedupe: Off',
    exportText: 'Text',
    exportJson: 'JSON',
    importBtn: 'Import',
    searchPlaceholder: 'Search group, title, or URL…',
    clearSearchTitle: 'Clear search',
    emptyTitle: 'No stashed tab groups yet',
    emptyHint: 'Use "Stash All" or "Stash Others" above to declutter this window, or import a OneTab list.',
    emptySearchTitle: 'No matching stashed tabs',
    emptySearchHint: 'Try another keyword or clear the search box.',
    lockedBadge: 'Locked',
    restoreGroupTitle: 'Restore entire group',
    lockGroupTitle: 'Lock group (blocks delete & keeps on restore)',
    unlockGroupTitle: 'Unlock group',
    renameGroupTitle: 'Rename group',
    deleteGroupTitle: 'Delete group',
    deleteGroupLockedTitle: 'Unlock group before deleting',
    deleteItemTitle: 'Remove item',
    bookmarkItemTitle: 'Save to Chrome Bookmarks / Laly Favorites',
    bookmarkSavedNotice: 'Saved to Chrome Bookmarks',
    bookmarkAlreadyNotice: 'Already exists in target bookmark folder',
    saveRenameTitle: 'Save name',
    cancelRenameTitle: 'Cancel rename',
    renamePlaceholder: 'Enter group name…',
    importDialogTitle: 'Import OneTab Text or JSON',
    importDialogHint: 'Supports OneTab "URL | Title" lines (blank line splits groups) or exported JSON.',
    importPlaceholder: 'https://example.com | Example Site\nhttps://docs.example.com | Docs',
    importCancel: 'Cancel',
    importSubmit: 'Import',
    importing: 'Importing…',
    exportPreviewTextTitle: 'OneTab Text Export',
    exportPreviewJsonTitle: 'JSON Export',
    exportDownloadBtn: 'Download',
    exportCloseBtn: 'Close',
    exportCopiedSuffix: ' (copied to clipboard)',
    exportFallbackSuffix: ' (clipboard unavailable — preview/download below)',
    quotaError: 'Extension storage quota exceeded. Delete older groups before stashing more tabs.',
    storageError: 'Failed to write to extension local storage.',
    stashEmptyNotice: 'No eligible tabs to stash in this window (pinned and system tabs are skipped).',
    stashDoneNotice: (stashed, closed, dupes, safety, hibernated = 0) => {
      const parts: string[] = [];
      if (hibernated > 0) parts.push(`Hibernated ${hibernated} tab${hibernated === 1 ? '' : 's'} (session kept)`);
      else if (stashed > 0) parts.push(`Stashed ${stashed} tab${stashed === 1 ? '' : 's'}`);
      else if (closed > 0) parts.push(`Closed ${closed} duplicate tab${closed === 1 ? '' : 's'}`);
      if (dupes > 0) parts.push(`${dupes} duplicate${dupes === 1 ? '' : 's'} skipped`);
      if (safety) parts.push('created safety tab');
      return parts.join(', ') || 'Done';
    },
    importDoneNotice: (groups, tabs, dupes, invalid) => {
      const parts = [`Imported ${groups} group${groups === 1 ? '' : 's'} / ${tabs} tab${tabs === 1 ? '' : 's'}`];
      if (dupes > 0) parts.push(`${dupes} duplicate${dupes === 1 ? '' : 's'} skipped`);
      if (invalid > 0) parts.push(`${invalid} invalid skipped`);
      return parts.join(', ');
    },
    restoreDoneNotice: (count, kept) =>
      kept
        ? `Restored ${count} tab${count === 1 ? '' : 's'} (kept in stash)`
        : `Restored ${count} tab${count === 1 ? '' : 's'}`,
    restoreAllDoneNotice: (count, kept, lockedGroups) => {
      if (count === 0) return 'No restorable tabs found';
      const base = kept
        ? `Restored all ${count} tab${count === 1 ? '' : 's'} (kept copy)`
        : `Restored all ${count} tab${count === 1 ? '' : 's'}`;
      return lockedGroups > 0 && !kept
        ? `${base} (${lockedGroups} locked group${lockedGroups === 1 ? '' : 's'} kept)`
        : base;
    },
    noGroupsToExport: 'There are no stashed tabs to export.',
    lockedDeleteBlocked: 'Locked groups cannot be deleted.',
    tabUnit: (count) => `${count} ${count === 1 ? 'tab' : 'tabs'}`,
    openTabsHeader: 'Current Window Tabs',
    openTabsEmpty: 'No stashable web tabs open in this window',
    activeTabBadge: 'Active',
    selectAllShort: 'All',
    clearSelectShort: 'Clear',
    stashSelectedBtn: (count) => (count > 0 ? `Stash (${count})` : 'Stash Selected'),
    collapseOpenTabsTitle: 'Collapse open tabs',
    expandOpenTabsTitle: 'Expand open tabs',
    stashedGroupsHeader: (count) => `Stashed Groups (${count})`,
    collapseAllGroups: 'Collapse All',
    expandAllGroups: 'Expand All',
    collapseGroupTitle: 'Collapse group',
    expandGroupTitle: 'Expand group',
    groupSelectedSummary: (selected, total) => `${selected}/${total} selected`,
    restoreSelectedBtn: (count) => `Restore (${count})`,
    selectItemAria: 'Select tab',
    enterMultiSelect: 'Multi-Select',
    exitMultiSelect: 'Single',
    stashSingleTabTitle: 'Click to stash this tab',
    stashModeClose: 'Keep-Session: Off',
    stashModeHibernate: 'Keep-Session: On',
    stashModeTitle: 'Collapse into a native tab group & discard to save RAM while keeping sessionStorage',
    hibernateModeBanner: 'Keep-Session mode active: stashed tabs collapse into a group & discard RAM while keeping cookies/sessionStorage',
    hibernatedBadge: 'Hibernated',
    dropNewGroupHint: 'Drop here to create a new stash group',
    dropNewGroupHibernateHint: 'Drop here to create a hibernated keep-session group',
    dropIntoGroupHint: 'Drop to add into this group',
    dropLockedHint: 'Group is locked',
    dragTabHint: 'Drag onto group, Bookmarks, or Freezer',
    newGroupBadge: 'New',
    updatedGroupBadge: 'Added',
  },
};
