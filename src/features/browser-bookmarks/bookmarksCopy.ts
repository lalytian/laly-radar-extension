import type { Lang } from '../../types/radar';
import type { NormalizedBookmarksTree } from './types';

export interface BookmarksCopy {
  permTitle: string;
  permDesc: string;
  permBulletTree: string;
  permBulletFavicon: string;
  permBulletLocal: string;
  permGrantBtn: string;
  permGranting: string;
  permDenied: string;
  permUnavailable: string;
  pinnedTitle: string;
  pinnedEmpty: string;
  unpinLabel: string;
  pinLabel: string;
  newBookmarkBtn: string;
  newFolderBtn: string;
  filterBtn: string;
  filterAllBtn: string;
  filterEmptyFolders: string;
  searchPlaceholder: string;
  clearSearchLabel: string;
  statsSummary: (bookmarks: number, folders: number) => string;
  emptyTree: string;
  emptySearch: string;
  addInsideLabel: string;
  editLabel: string;
  deleteLabel: string;
  openLabel: string;
  modalCreateBookmark: string;
  modalCreateFolder: string;
  modalEditBookmark: string;
  modalEditFolder: string;
  fieldTitle: string;
  fieldTitlePlaceholder: string;
  fieldFolderPlaceholder: string;
  fieldUrl: string;
  fieldUrlPlaceholder: string;
  fieldParent: string;
  btnCancel: string;
  btnSave: string;
  errTitleRequired: string;
  errUrlEmpty: string;
  errUrlScheme: string;
  errUrlInvalid: string;
  errActionFailed: string;
  confirmDeleteTitle: string;
  confirmDeleteDesc: (title: string, children: number, bookmarks: number) => string;
  confirmDeleteBtn: string;
  loadingLabel: string;
  dragHandleLabel: string;
  moveSuccessNotice: string;
  lalyFavAddLabel: string;
  lalyFavRemoveLabel: string;
  dropSavedNotice: (created: number) => string;
  openTabsDrawerTitle: string;
  openTabsNeedPermHint: string;
  openTabsGrantBtn: string;
  openTabsEmpty: string;
  openTabsDragHint: string;
}

export const EMPTY_TREE: NormalizedBookmarksTree = {
  roots: [],
  byId: new Map(),
  flatBookmarks: [],
  flatFolders: [],
  folders: [],
  totalBookmarks: 0,
  totalFolders: 0,
};

export const BOOKMARKS_COPY: Record<Lang, BookmarksCopy> = {
  zh: {
    permTitle: '启用 Chrome 浏览器书签管理',
    permDesc: '按需申请只读/管理书签与网站图标权限，不修改必选权限，所有置顶与筛选配置均保存在本地。',
    permBulletTree: '读取与管理原生 Chrome 书签树，并与书签栏实时双向同步',
    permBulletFavicon: '加载真实网站图标（异常自动降级为域名彩色首字母徽章）',
    permBulletLocal: '随时可在浏览器扩展权限设置中收回授权',
    permGrantBtn: '一键授权启用书签树',
    permGranting: '等待浏览器授权...',
    permDenied: '未获得书签权限，请在弹出的浏览器确认框中点击“允许”后再试。',
    permUnavailable: '当前环境不支持 chrome.permissions.request，请在 Chrome 扩展侧边栏中打开。',
    pinnedTitle: '置顶常用',
    pinnedEmpty: '点击任意书签右侧图钉，即可固定到此处快速直达',
    unpinLabel: '取消置顶',
    pinLabel: '置顶到常用',
    newBookmarkBtn: '新建书签',
    newFolderBtn: '新建文件夹',
    filterBtn: '目录筛选',
    filterAllBtn: '全部目录',
    filterEmptyFolders: '暂无可选文件夹',
    searchPlaceholder: '搜索书签标题或网址...',
    clearSearchLabel: '清除搜索',
    statsSummary: (bookmarks, folders) => `${bookmarks} 个书签 · ${folders} 个文件夹`,
    emptyTree: '暂无书签，可点击上方按钮新建书签或文件夹。',
    emptySearch: '没有匹配的书签或文件夹。',
    addInsideLabel: '在此文件夹下新建书签',
    editLabel: '重命名 / 编辑',
    deleteLabel: '删除',
    openLabel: '打开链接',
    modalCreateBookmark: '新建书签',
    modalCreateFolder: '新建文件夹',
    modalEditBookmark: '编辑书签',
    modalEditFolder: '重命名文件夹',
    fieldTitle: '名称',
    fieldTitlePlaceholder: '输入书签名称（留空则使用域名）',
    fieldFolderPlaceholder: '输入文件夹名称',
    fieldUrl: '网址',
    fieldUrlPlaceholder: 'https://example.com',
    fieldParent: '所在目录',
    btnCancel: '取消',
    btnSave: '保存',
    errTitleRequired: '请输入文件夹名称。',
    errUrlEmpty: '请输入书签网址。',
    errUrlScheme: '仅支持 http:// 或 https:// 网址。',
    errUrlInvalid: '网址格式无效，请检查后重试。',
    errActionFailed: '操作失败，请检查权限或重试。',
    confirmDeleteTitle: '确认删除非空文件夹？',
    confirmDeleteDesc: (title, children, bookmarks) =>
      `文件夹「${title}」内含 ${children} 个直接子项（共 ${bookmarks} 个书签），删除后将同步移除原生书签中的全部内容且不可撤销。`,
    confirmDeleteBtn: '确认删除全部内容',
    loadingLabel: '正在读取书签树...',
    dragHandleLabel: '拖拽移动书签或调整顺序',
    moveSuccessNotice: '已迁移书签位置',
    lalyFavAddLabel: '加入 Laly 收藏',
    lalyFavRemoveLabel: '移出 Laly 收藏',
    dropSavedNotice: (created) => `已将 ${created} 个网页保存为 Chrome 书签`,
    openTabsDrawerTitle: '当前打开标签（可拖入上方目录或书签）',
    openTabsNeedPermHint: '授权读取标签页权限后，可直接把浏览器打开页拖进书签目录。',
    openTabsGrantBtn: '授权读取标签页',
    openTabsEmpty: '当前窗口暂无可收藏的打开网页',
    openTabsDragHint: '拖拽标签到上方书签文件夹即可保存',
  },
  en: {
    permTitle: 'Enable Chrome Bookmarks Manager',
    permDesc:
      'Requests optional bookmarks and favicon permissions on demand. Required manifest permissions stay unchanged and pins/filters stay local.',
    permBulletTree: 'Browse, search, and manage Chrome bookmarks with live two-way sync',
    permBulletFavicon: 'Display real site favicons with deterministic initial badge fallback',
    permBulletLocal: 'Revocable anytime from Chrome extension permissions',
    permGrantBtn: 'Authorize Bookmarks Access',
    permGranting: 'Waiting for permission...',
    permDenied: 'Bookmarks permission was not granted. Please allow the prompt to continue.',
    permUnavailable: 'chrome.permissions.request is unavailable in this environment.',
    pinnedTitle: 'Pinned',
    pinnedEmpty: 'Pin frequent bookmarks for quick one-click access',
    unpinLabel: 'Unpin bookmark',
    pinLabel: 'Pin to quick strip',
    newBookmarkBtn: 'New Bookmark',
    newFolderBtn: 'New Folder',
    filterBtn: 'Folders',
    filterAllBtn: 'All Folders',
    filterEmptyFolders: 'No folders available',
    searchPlaceholder: 'Search bookmark title or URL...',
    clearSearchLabel: 'Clear search',
    statsSummary: (bookmarks, folders) => `${bookmarks} bookmarks · ${folders} folders`,
    emptyTree: 'No bookmarks yet. Create a bookmark or folder above.',
    emptySearch: 'No matching bookmarks or folders.',
    addInsideLabel: 'Add bookmark in this folder',
    editLabel: 'Edit',
    deleteLabel: 'Delete',
    openLabel: 'Open link',
    modalCreateBookmark: 'New Bookmark',
    modalCreateFolder: 'New Folder',
    modalEditBookmark: 'Edit Bookmark',
    modalEditFolder: 'Rename Folder',
    fieldTitle: 'Title',
    fieldTitlePlaceholder: 'Bookmark title (defaults to domain)',
    fieldFolderPlaceholder: 'Folder name',
    fieldUrl: 'URL',
    fieldUrlPlaceholder: 'https://example.com',
    fieldParent: 'Parent Folder',
    btnCancel: 'Cancel',
    btnSave: 'Save',
    errTitleRequired: 'Folder title is required.',
    errUrlEmpty: 'Bookmark URL is required.',
    errUrlScheme: 'Only http:// and https:// URLs are supported.',
    errUrlInvalid: 'Invalid URL format.',
    errActionFailed: 'Operation failed. Please try again.',
    confirmDeleteTitle: 'Delete non-empty folder?',
    confirmDeleteDesc: (title, children, bookmarks) =>
      `Folder "${title}" contains ${children} direct item(s) (${bookmarks} bookmark(s) total). Deleting it will permanently remove everything from Chrome bookmarks.`,
    confirmDeleteBtn: 'Delete Folder & Contents',
    loadingLabel: 'Loading bookmarks...',
    dragHandleLabel: 'Drag to move or reorder',
    moveSuccessNotice: 'Bookmark moved',
    lalyFavAddLabel: 'Save to Laly Favorites',
    lalyFavRemoveLabel: 'Remove from Laly Favorites',
    dropSavedNotice: (created) => `Saved ${created} bookmark${created === 1 ? '' : 's'}`,
    openTabsDrawerTitle: 'Open Tabs (drag into any folder above)',
    openTabsNeedPermHint: 'Grant tabs permission to drag live browser tabs directly into folders.',
    openTabsGrantBtn: 'Grant Tabs Permission',
    openTabsEmpty: 'No open webpage tabs in current window',
    openTabsDragHint: 'Drag any tab chip onto a bookmark folder or row above',
  },
};
