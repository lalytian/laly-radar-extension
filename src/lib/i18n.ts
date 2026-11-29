import type {
  BlogSortMode,
  DealSortMode,
  Lang,
  LangPref,
  MainTabId,
  PoolLayerKey,
  SearchMarkType,
  TrendingSortMode,
} from '../types/radar';

export function detectSystemLang(): Lang {
  try {
    const raw =
      (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.()) ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      'zh-CN';
    return /^zh\b/i.test(raw) ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

export function resolveLang(pref: LangPref): Lang {
  return pref === 'auto' ? detectSystemLang() : pref;
}

export function hasChinese(text?: string | null): boolean {
  return /[\u4e00-\u9fff]/.test(String(text ?? ''));
}

/**
 * Guard against legacy backend records where pure English text was written into *_zh.
 */
export function isValidZhTranslation(
  zhText?: string | null,
  origText?: string | null
): boolean {
  const cleanZh = typeof zhText === 'string' ? zhText.trim() : '';
  if (!cleanZh) return false;
  if (hasChinese(cleanZh)) return true;
  if (/[A-Za-z]{2,}/.test(cleanZh)) return false;
  const cleanOrig = typeof origText === 'string' ? origText.trim() : '';
  return Boolean(!cleanOrig || cleanZh !== cleanOrig);
}

/**
 * Forward-compatible bilingual field selector:
 * - zh: `${base}_zh` (rejected if pseudo-Chinese Latin text without Han chars) -> `${base}`
 * - en: `${base}_en` -> `${base}`
 */
export function pickLangText(
  record: Record<string, unknown>,
  baseField: string,
  lang: Lang
): string {
  const fallbackRaw = record[baseField];
  const fallback = typeof fallbackRaw === 'string' ? fallbackRaw.trim() : '';
  const localizedKey = lang === 'zh' ? `${baseField}_zh` : `${baseField}_en`;
  const primaryRaw = record[localizedKey];
  const primary = typeof primaryRaw === 'string' ? primaryRaw.trim() : '';
  if (primary) {
    if (lang === 'zh' && !isValidZhTranslation(primary, fallback)) {
      return fallback;
    }
    return primary;
  }
  return fallback;
}

const UI_TEXT = {
  zh: {
    brandName: 'Laly快讯雷达站',
    readOnlyBadge: '只读聚合',
    cacheLabel: '缓存',
    collapseSearch: '收起',
    expandSearch: '搜索',
    collapseSearchTitle: '收起搜索区域',
    expandSearchTitle: '展开搜索区域',
    refreshTitle: '强制刷新当前数据源',
    switchLangLabel: 'EN',
    switchLangTitle: '切换为英文界面 (Switch to English)',
    poolLabel: '本站池',
    penetrateLabel: '穿透原始池',
    mainSearchPlaceholderPool: '搜当前数据源（本站池）…',
    mainSearchPlaceholderPenetrate: '穿透搜索三池原始采集数据…',
    mainSearchPlaceholderExt: '输入关键词外部搜索…',
    searchEngineAria: '选择搜索引擎',
    searchBtn: '搜索',
    githubSearchPlaceholder: 'GitHub 联邦搜索（支持中文，如 游戏 / 语音）…',
    githubSearchBtn: '联邦搜',
    clearSearch: '清除搜索',
    poolBannerPrefix: '本站池',
    poolBannerMid: '搜',
    poolBannerUnit: '条',
    penetrateBannerPrefix: '穿透原始池',
    penetrateSearching: '穿透检索中…',
    penetrateHitsUnit: '条命中',
    penetrateMarkedOnly: '仅看已标',
    penetrateNoHits: '当前池未命中匹配信号',
    penetrateAuthTitle: '需要配置 Radar API Token',
    penetrateAuthDesc: '穿透原始池通过 lalyvip.com/radar-api 安全网关鉴权访问，Token 仅保存在本地扩展存储中。',
    penetrateTokenLabel: 'X-Radar-Token',
    penetrateTokenPlaceholder: '粘贴 X-Radar-Token…',
    penetrateOperatorLabel: '操作人',
    penetrateSaveRetry: '保存并检索',
    penetrateSave: '保存',
    penetrateClear: '清空',
    penetrateTokenSaved: '已配置 Token',
    penetrateTokenUnset: 'Radar API Token 设置',
    penetrateNotePlaceholder: '可选备注（打标时一并保存）…',
    penetrateAddNote: '备注',
    penetrateLayerError: '该池后端查询异常（不影响其它池）：',
    penetratePublicModeTitle: '公开概要 · 未登录',
    penetrateOffersMatched: '在架线索匹配',
    penetrateSpecsMatched: '垂直规格匹配',
    penetrateLoginHint: '穿透原始数据池（三池明细与标记）需要登录 laly-account 账号。',
    penetrateModePenetrated: '已穿透',
    penetrateAdminOnlyMark: '仅管理员可编辑标记（当前为只读视图）',
    githubBannerPrefix: 'GitHub 联邦搜索',
    githubSearching: '检索中…',
    githubTotalPrefix: '共',
    allLabel: '全部',
    allCategories: '全部分类',
    allBenefits: '全部福利',
    allBoards: '全部板块',
    allTypes: '全部类型',
    allTags: '全部标签',
    boardPrefix: '板块',
    statusPrefix: '状态',
    sortAria: '排序方式',
    quickPlaceholderDeals: '过滤厂商/标题/额度…',
    dealsCluesTab: '福利线索',
    dealsMustGrabTab: '今日必抢',
    dealsRawTab: '原始数据',
    dealQuickAll: '全部',
    dealQuickFreebie: '纯白嫖',
    dealQuickSocial: '社媒线索',
    dealQuickHasCode: '含优惠码',
    dealQuickPrefix: '精选',
    rawPoolHintPrefix: '原始池匹配',
    rawPoolHintSuffix: '条 → 去原始池深挖',
    rawPoolOpenWeb: '网页版',
    rawPoolPlaceholder: '搜 6.5 万+ 原始池（支持空格 AND / | OR / -排除词，上限 80 字）…',
    rawPoolAllChannels: '全部渠道',
    rawPoolStagePrefix: '阶段',
    rawPoolStageRawOnly: '仅原始',
    rawPoolStageRefined: '已精炼',
    rawPoolHoursAll: '全部时间',
    rawPoolHours24: '24 小时',
    rawPoolHours72: '3 天内',
    rawPoolHours168: '7 天内',
    rawPoolHours720: '30 天内',
    rawPoolLangLabel: '显示',
    rawPoolLangZh: '中文',
    rawPoolLangEn: 'EN',
    rawPoolLangOrig: '原文',
    rawPoolTranslatedStat: '已译',
    penetratePublicRawTitle: '免登公开原始池命中',
    penetrateOpenRawTab: '去「原始数据」筛选翻页 →',
    quickPlaceholderAi: '过滤 AI 厂商/权益/模型…',
    quickPlaceholderCloud: '过滤云厂商/配置/避坑…',
    quickPlaceholderNav: '联查全量 + 福利导航（如 VPN / 接码 / 住宅代理）…',
    navFuliTreeTab: '福利导航',
    navGoFullTab: '全量导航',
    navFuliAllTab: '福利列表',
    navGoSourceBadge: '全量',
    navFuliSourceBadge: '福利',
    navGoSearchSection: '全量导航命中',
    navFuliSearchSection: '福利导航命中',
    navGoSearching: '正在联查全量导航…',
    navGoDegradedBusy: '全量索引暂忙，已展示本地福利匹配',
    navGoDegradedRetry: '重试',
    navGoGroupsLabel: '分组',
    navGoCategoriesLabel: '子类',
    openLink: '打开原链接',
    openLinkNewTab: '新标签打开原链接',
    collapse: '收起',
    expandDetails: '展开详情',
    noDealSummary: '暂无更多文字摘要，可点击下方按钮查看原帖。',
    loadMore: '加载更多',
    loadedPrefix: '已显示',
    loadNextPage: '加载下一页',
    loadingText: '加载中…',
    pageSummaryItems: '条',
    pageSummaryTotalPrefix: '共',
    pageUnit: '页',
    pagePerPage: '每页',
    pageJumpPlaceholder: '页码',
    pageJumpBtn: '跳转',
    pageFirst: '首页',
    pagePrev: '上一页',
    pageNext: '下一页',
    pageLast: '末页',
    pageMaxJumpNotePrefix: '直达前',
    pageMaxJumpNoteSuffix: '页 · 更深页点 › 游标深翻',
    emptyDefault: '当前筛选条件下暂无匹配条目',
    emptyNavTree: '当前筛选条件下暂无匹配的导航站点',
    emptyGithub: '未找到匹配的开源项目',
    emptyPoolPrefix: '未找到包含',
    loadFailedSuffix: '加载失败',
    retryLoad: '重试加载',
    githubMinChars: '请输入至少 2 个字符（如：游戏、语音、claude）',
    tracked: '全站已追踪',
    noRepoDesc: '暂无项目简介',
    translateDesc: '翻译简介',
    retryTranslate: '重试翻译',
    translating: '翻译中…',
    queuePrefix: '排队 #',
    viewOriginal: '查看原文',
    viewTranslated: '查看译文',
    retranslate: '重译',
    translateTimeout: '翻译等待超时，请重试',
    authSignIn: '登录',
    authAccountTitle: '统一账号登录',
    authContinueGoogle: '使用 Google 登录',
    authContinueGithub: '使用 GitHub 登录',
    authSigningIn: '正在跳转授权…',
    authSignOut: '退出登录',
    authRefreshProfile: '刷新状态',
    authRoleAdmin: '管理员',
    authRoleUser: '成员',
    authHint: '使用 lalyvip.com 统一账号登录，后续支持收藏、点击同步与管理员穿透权限。',
    authBackendNotReady: '后端 /auth 登录接口尚未部署（404），服务端上线后即可直接登录。',
    authCancelled: '已取消授权登录',
    wrapChips: '折行',
    unwrapChips: '单行',
    wrapChipsTitle: '展开全部折行显示',
    unwrapChipsTitle: '切回单行横向滚动',
    quickPlaceholderBlog: '过滤博客标题/摘要/标签…',
    tagPrefix: '标签',
    blogPinned: '置顶',
    blogViewsUnit: '阅读',
    openBlogHome: '博客首页',
    newNote: '新建',
    untitledNote: '未命名便签',
    noteTitlePlaceholder: '便签标题（可选）…',
    noteBodyPlaceholder: '在这里自由记录灵感、链接、待办或临时草稿，支持 Ctrl+V 粘贴截图…\n内容会自动保存在本地浏览器。',
    copyNote: '复制',
    copiedNote: '已复制',
    exportNote: '导出',
    clearNote: '清空',
    deleteNote: '删除便签',
    noteSaved: '已自动保存',
    noteSaving: '保存中…',
    noteCharsUnit: '字',
    noteLinesUnit: '行',
    addImage: '插图',
    addImageTitle: '选择图片或直接 Ctrl+V 粘贴截图',
    noteImagesUnit: '张图',
    dropImageHint: '松开鼠标以添加图片到当前便签',
    previewImage: '查看大图',
    copyImage: '复制图片',
    copiedImage: '已复制图片',
    downloadImage: '下载',
    deleteImage: '删除图片',
    imageError: '图片处理失败，请重试',
    noteLocalOnlyNotice: '仅保存在当前浏览器本地，不会同步云端；卸载扩展或清除浏览器数据将丢失，重要内容请及时导出。',
    noteLocalOnlyBadge: '仅本地',
    favoriteAdd: '收藏',
    favoriteRemove: '已收藏',
    bookmarkAdd: '收藏此内容',
    bookmarkRemove: '已收藏（点击取消）',
    navFavoritesTab: '已收藏',
    favSyncBtn: '同步云端',
    favSyncing: '同步中…',
    favSyncedCloud: '云端已同步',
    favLocalGuest: '本地保存 · 登录后同步全站',
    favEmpty: '暂无收藏，可在福利线索、AI/云指南、重置雷达、博客、导航或开源热点中点击书签/★收藏',
    favAllTab: '全部',
    favContentTab: '内容收藏',
    favSitesTab: '导航站点',
    favReposTab: 'GitHub 关注',
    favOtherTab: '其他',
    quickPlaceholderSaved: '过滤收藏标题/摘要/厂商/网址…',
    trendingHotTab: '全站热点',
    trendingWatchTab: '我的关注',
    allLanguages: '全部语言',
    quickPlaceholderTrending: '过滤仓库名/简介/语言/Topic…',
    trackRepo: '关注',
    trackedRepo: '已关注',
    openTrendingSite: '去热点站提交追踪',
    trendingWatchEmpty: '还没有个人关注的 GitHub 仓库，可在全站热点或联邦搜索中点击 ★ 关注',
    trendingDelta24h: '24h',
    trendingDelta7d: '7d',
    siteTrackedBadge: '全站已追踪',
    siteUntrackedBadge: '全站未收录',
    submitPublicTrack: '提交全站追踪',
    submitPublicTrackTitle: '将此仓库公开投稿至 lalyvip.com/trending 全站爬虫追踪 24h/7d 涨势（所有用户可见）',
    submittingPublicTrack: '提交中…',
    submittedPublicTrack: '已排队入全站池',
    submitPublicTrackedOk: '全站已收录',
    trendingWatchHint: '「我的关注」仅当前账号私有；全站已追踪仓库自动展示 24h/7d 涨势，未收录仓库可按需公开提交至全站池。',
    calendarTitle: '领取日历 & 永久勋章',
    calendarBtnTitle: '领取日历（点击跳转福利/AI/云自动盖章）',
    calendarTodayCount: '今日已领',
    calendarStreak: '连续打卡',
    calendarPermanentCount: '永久勋章',
    calendarDaysUnit: '天',
    calendarPermanentSection: '永久持有勋章',
    calendarPermanentEmpty: '暂无永久勋章；云服务或长期权益卡片上点击 🏅 即可设为永久持有',
    calendarMonthPrev: '上一月',
    calendarMonthNext: '下一月',
    calendarBackToday: '今天',
    calendarSelectedDayEmpty: '这一天还没有领取打卡记录',
    calendarAutoHint: '在福利雷达 / AI 指南 / 云资源卡片中点击跳转链接会自动加盖今日印章',
    calendarCloudSynced: '云端已同步',
    calendarCloudLocal: '本地保存 · 登录后同步',
    calendarCloudPending: '云端待升级 · 本地已保存',
    calendarSyncBtn: '同步云端',
    calendarSyncing: '同步中…',
    stampClaimedToday: '今日已领',
    stampUnclaimedToday: '今日去领',
    stampMarkManual: '打卡',
    stampGoClaimTitle: '点击前往领取并自动视为今日已领',
    stampUndoTitle: '点击撤销今日印章',
    stampManualTitle: '手动记录今日已领取',
    badgePermanent: '永久持有',
    badgeSetPermanent: '设为永久',
    badgeSetPermanentTitle: '点击将此服务设为永久持有勋章（如 Always Free 云服务器）',
    badgeUnsetPermanentTitle: '点击取消永久勋章状态',
    calendarUndoStamp: '撤销',
    calendarSrcDeals: '福利',
    calendarSrcAiCn: '国内AI',
    calendarSrcAiGlobal: '海外AI',
    calendarSrcCloudCn: '国内云',
    calendarSrcCloudGlobal: '国外云',
    calendarSrcDefault: '权益',
    resetAllTab: '全部',
    resetTeaserTab: '预告',
    resetLandedTab: '已重置',
    resetCardTab: '重置卡',
    resetSourcesTab: '信源',
    resetAllProducts: '全部产品',
    resetStatusPrefix: '状态',
    quickPlaceholderReset: '过滤产品/发言人/套餐/摘要…',
    resetOpenSite: '打开重置雷达站',
    resetSourceCountUnit: '条采集',
    resetEmptySources: '暂无匹配的监控信源',
    rankThirdPartyTab: '第三方榜',
    rankAllThirdParty: '全部第三方',
    rankGeneralTab: '综合智能',
    rankCodingTab: '编程实战',
    rankTrafficTab: '调用热度',
    rankFreeuseTab: '新人福利榜',
    rankMonthlyTab: '每月积分榜',
    rankExternalTitle: '权威第三方模型与编程榜单',
    rankPreviewUpdated: '官方页面预览图更新于',
    rankOpenOfficial: '打开榜单',
    rankModelsTotal: '模型总表',
    rankOpenPortalPage: '门户排行页',
    rankMethodology: '评测口径',
    rankQuickPlaceholder: '过滤第三方榜单/评测机构/领域…',
    rankDisclaimerBadge: '第三方参考',
    collapseTabs: '收起栏目',
    expandTabs: '展开栏目',
    collapseTabsTitle: '收起主栏目导航栏',
    expandTabsTitle: '展开全部 12 个栏目',
    collapseFilters: '收起筛选',
    expandFilters: '展开筛选',
    collapseFiltersTitle: '收起分类与搜索筛选区',
    expandFiltersTitle: '展开分类与搜索筛选区',
    updateAvailable: '发现新版本',
    updateCurrentPrefix: '当前',
    updateApplyNow: '立即应用',
    updateOpenStore: '商店更新',
    updateDownloadZip: '下载新版',
    updateChangelog: '更新日志',
    updateDismissTitle: '忽略此版本提醒',
    updateCheckBtn: '检查更新',
    updateChecking: '检查中...',
    updateUpToDate: '已是最新',
    updateCheckFailed: '检查失败',
  },
  en: {
    brandName: 'Laly News Radar',
    readOnlyBadge: 'Read-Only',
    cacheLabel: 'Cache',
    collapseSearch: 'Hide',
    expandSearch: 'Search',
    collapseSearchTitle: 'Collapse search area',
    expandSearchTitle: 'Expand search area',
    refreshTitle: 'Force refresh active source',
    switchLangLabel: '中',
    switchLangTitle: '切换为中文界面 (Switch to Chinese)',
    poolLabel: 'This Tab',
    penetrateLabel: 'Deep Pool',
    mainSearchPlaceholderPool: 'Search current tab pool…',
    mainSearchPlaceholderPenetrate: 'Deep search raw signal pools…',
    mainSearchPlaceholderExt: 'Search external engine…',
    searchEngineAria: 'Select search engine',
    searchBtn: 'Go',
    githubSearchPlaceholder: 'GitHub federated search (supports CN/EN)…',
    githubSearchBtn: 'Search',
    clearSearch: 'Clear',
    poolBannerPrefix: 'Pool',
    poolBannerMid: 'query',
    poolBannerUnit: 'results',
    penetrateBannerPrefix: 'Deep Pool',
    penetrateSearching: 'Querying pools…',
    penetrateHitsUnit: 'hits',
    penetrateMarkedOnly: 'Marked',
    penetrateNoHits: 'No matching signals in this layer',
    penetrateAuthTitle: 'Radar API Token Required',
    penetrateAuthDesc: 'Deep pool search connects through lalyvip.com/radar-api with X-Radar-Token stored locally.',
    penetrateTokenLabel: 'X-Radar-Token',
    penetrateTokenPlaceholder: 'Paste X-Radar-Token…',
    penetrateOperatorLabel: 'Operator',
    penetrateSaveRetry: 'Save & Search',
    penetrateSave: 'Save',
    penetrateClear: 'Clear',
    penetrateTokenSaved: 'Token configured',
    penetrateTokenUnset: 'Radar API Token Settings',
    penetrateNotePlaceholder: 'Optional note saved with mark…',
    penetrateAddNote: 'Note',
    penetrateLayerError: 'Layer query error (other layers unaffected): ',
    penetratePublicModeTitle: 'Public Summary',
    penetrateOffersMatched: 'Active Offers',
    penetrateSpecsMatched: 'Vertical Specs',
    penetrateLoginHint: 'Sign in with your laly-account to inspect raw signal pools and marks.',
    penetrateModePenetrated: 'Penetrated',
    penetrateAdminOnlyMark: 'Admin role required to edit marks (read-only)',
    githubBannerPrefix: 'GitHub Federated',
    githubSearching: 'Searching…',
    githubTotalPrefix: 'Total',
    allLabel: 'All',
    allCategories: 'All Categories',
    allBenefits: 'All Benefits',
    allBoards: 'All Boards',
    allTypes: 'All Types',
    allTags: 'All Tags',
    boardPrefix: 'Board',
    statusPrefix: 'Status',
    sortAria: 'Sort order',
    quickPlaceholderDeals: 'Filter vendor / title / credit…',
    quickPlaceholderAi: 'Filter AI vendor / perk / model…',
    quickPlaceholderCloud: 'Filter cloud / spec / notes…',
    quickPlaceholderNav: 'Search full + Fuli directory (e.g. VPN, proxy, SMS)…',
    navFuliTreeTab: 'Fuli Tree',
    navGoFullTab: 'Full Directory',
    navFuliAllTab: 'Fuli List',
    navGoSourceBadge: 'Full',
    navFuliSourceBadge: 'Fuli',
    navGoSearchSection: 'Full Directory Hits',
    navFuliSearchSection: 'Fuli Directory Hits',
    navGoSearching: 'Searching full directory…',
    navGoDegradedBusy: 'Full directory index busy; showing local Fuli matches',
    navGoDegradedRetry: 'Retry',
    navGoGroupsLabel: 'Group',
    navGoCategoriesLabel: 'Category',
    openLink: 'Open Link',
    openLinkNewTab: 'Open link in new tab',
    collapse: 'Collapse',
    expandDetails: 'Details',
    noDealSummary: 'No summary available. Open the original link below.',
    loadMore: 'Load more',
    loadedPrefix: 'Showing',
    loadNextPage: 'Load next page',
    loadingText: 'Loading…',
    emptyDefault: 'No matching items for current filters',
    emptyNavTree: 'No matching directory sites',
    emptyGithub: 'No matching GitHub repositories found',
    emptyPoolPrefix: 'No matches for',
    loadFailedSuffix: 'failed to load',
    retryLoad: 'Retry',
    githubMinChars: 'Please enter at least 2 characters (e.g. game, voice, claude)',
    tracked: 'Site Tracked',
    noRepoDesc: 'No description provided',
    translateDesc: 'Translate',
    retryTranslate: 'Retry',
    translating: 'Translating…',
    queuePrefix: 'Queue #',
    viewOriginal: 'Original',
    viewTranslated: 'Chinese',
    retranslate: 'Retranslate',
    translateTimeout: 'Translation timed out, please retry',
    authSignIn: 'Sign In',
    authAccountTitle: 'Account',
    authContinueGoogle: 'Continue with Google',
    authContinueGithub: 'Continue with GitHub',
    authSigningIn: 'Authorizing…',
    authSignOut: 'Sign Out',
    authRefreshProfile: 'Refresh',
    authRoleAdmin: 'Admin',
    authRoleUser: 'Member',
    authHint: 'Sign in with your lalyvip.com account for favorites, clicks & admin radar access.',
    authBackendNotReady: 'Backend /auth endpoint is not deployed yet (404).',
    authCancelled: 'Sign-in was cancelled',
    wrapChips: 'Wrap',
    unwrapChips: 'Scroll',
    wrapChipsTitle: 'Wrap all chips',
    unwrapChipsTitle: 'Single-row horizontal scroll',
    quickPlaceholderBlog: 'Filter blog title / excerpt / tag…',
    tagPrefix: 'Tag',
    blogPinned: 'Pinned',
    blogViewsUnit: 'views',
    openBlogHome: 'Blog Home',
    newNote: 'New',
    untitledNote: 'Untitled',
    noteTitlePlaceholder: 'Note title (optional)…',
    noteBodyPlaceholder: 'Write notes, snippets, links, or drafts here (Ctrl+V to paste screenshots)…\nAuto-saved locally in your browser.',
    copyNote: 'Copy',
    copiedNote: 'Copied',
    exportNote: 'Export',
    clearNote: 'Clear',
    deleteNote: 'Delete note',
    noteSaved: 'Saved',
    noteSaving: 'Saving…',
    noteCharsUnit: 'chars',
    noteLinesUnit: 'lines',
    addImage: 'Image',
    addImageTitle: 'Add image or press Ctrl+V to paste',
    noteImagesUnit: 'imgs',
    dropImageHint: 'Drop image(s) to attach to this note',
    previewImage: 'Preview',
    copyImage: 'Copy image',
    copiedImage: 'Copied',
    downloadImage: 'Download',
    deleteImage: 'Remove image',
    imageError: 'Failed to process image',
    noteLocalOnlyNotice: 'Stored locally in this browser only (no cloud sync). Uninstalling or clearing browser data will erase notes.',
    noteLocalOnlyBadge: 'Local only',
    favoriteAdd: 'Save',
    favoriteRemove: 'Saved',
    bookmarkAdd: 'Bookmark content',
    bookmarkRemove: 'Bookmarked (click to remove)',
    navFavoritesTab: 'Saved',
    favSyncBtn: 'Sync Cloud',
    favSyncing: 'Syncing…',
    favSyncedCloud: 'Cloud synced',
    favLocalGuest: 'Local only · Sign in to sync',
    favEmpty: 'No saved items yet. Click the bookmark or ★ icon on any deal, guide, reset, post, site, or repo.',
    favAllTab: 'All',
    favContentTab: 'Content',
    favSitesTab: 'Sites',
    favReposTab: 'GitHub',
    favOtherTab: 'Other',
    quickPlaceholderSaved: 'Filter saved title / summary / vendor / URL…',
    trendingHotTab: 'Global Hot',
    trendingWatchTab: 'My Watchlist',
    allLanguages: 'All Languages',
    quickPlaceholderTrending: 'Filter repo / desc / language / topic…',
    trackRepo: 'Watch',
    trackedRepo: 'Watching',
    openTrendingSite: 'Track on Site',
    trendingWatchEmpty: 'No watched GitHub repos yet. Star repos in Global Hot or GitHub Search.',
    trendingDelta24h: '24h',
    trendingDelta7d: '7d',
    siteTrackedBadge: 'Site Tracked',
    siteUntrackedBadge: 'Not in Site Pool',
    submitPublicTrack: 'Submit to Site Pool',
    submitPublicTrackTitle: 'Publicly submit to lalyvip.com/trending to track 24h/7d star growth (visible to all users)',
    submittingPublicTrack: 'Submitting…',
    submittedPublicTrack: 'Queued for Site Pool',
    submitPublicTrackedOk: 'Tracked on Site',
    trendingWatchHint: 'Watchlist is private to your account. Site-tracked repos show live 24h/7d trends; untracked repos can optionally be submitted publicly.',
    calendarTitle: 'Claim Calendar & Badges',
    calendarBtnTitle: 'Claim Calendar (auto-stamps when opening Deals / AI / Cloud links)',
    calendarTodayCount: 'Today',
    calendarStreak: 'Streak',
    calendarPermanentCount: 'Permanent',
    calendarDaysUnit: 'd',
    calendarPermanentSection: 'Permanent Badges',
    calendarPermanentEmpty: 'No permanent badges yet. Click 🏅 on any Always Free cloud or lifetime card to pin it here.',
    calendarMonthPrev: 'Previous month',
    calendarMonthNext: 'Next month',
    calendarBackToday: 'Today',
    calendarSelectedDayEmpty: 'No claim stamps recorded on this date',
    calendarAutoHint: 'Clicking external claim links in Deals, AI Guide, or Cloud tabs automatically stamps today.',
    calendarCloudSynced: 'Cloud synced',
    calendarCloudLocal: 'Local only · Sign in to sync',
    calendarCloudPending: 'Cloud pending · Saved locally',
    calendarSyncBtn: 'Sync Cloud',
    calendarSyncing: 'Syncing…',
    stampClaimedToday: 'Claimed',
    stampUnclaimedToday: 'Claim Today',
    stampMarkManual: 'Stamp',
    stampGoClaimTitle: 'Open claim link and mark today as claimed',
    stampUndoTitle: 'Click to undo today stamp',
    stampManualTitle: 'Manually stamp today as claimed',
    badgePermanent: 'Permanent',
    badgeSetPermanent: 'Permanent',
    badgeSetPermanentTitle: 'Mark this service as a permanent badge (e.g. Always Free cloud)',
    badgeUnsetPermanentTitle: 'Remove permanent badge status',
    calendarUndoStamp: 'Undo',
    calendarSrcDeals: 'Deals',
    calendarSrcAiCn: 'CN AI',
    calendarSrcAiGlobal: 'Intl AI',
    calendarSrcCloudCn: 'CN Cloud',
    calendarSrcCloudGlobal: 'Intl Cloud',
    calendarSrcDefault: 'Perk',
    resetAllTab: 'All',
    resetTeaserTab: 'Teasers',
    resetLandedTab: 'Resets',
    resetCardTab: 'Cards',
    resetSourcesTab: 'Sources',
    resetAllProducts: 'All Products',
    resetStatusPrefix: 'Status',
    quickPlaceholderReset: 'Filter product / speaker / plan…',
    resetOpenSite: 'Open Reset Radar',
    resetSourceCountUnit: 'items',
    resetEmptySources: 'No matching reset sources',
    rankThirdPartyTab: '3rd-Party',
    rankAllThirdParty: 'All 3rd-Party',
    rankGeneralTab: 'General',
    rankCodingTab: 'Coding',
    rankTrafficTab: 'Traffic',
    rankFreeuseTab: 'Free & New',
    rankMonthlyTab: 'Monthly',
    rankExternalTitle: 'External AI & Coding Leaderboards',
    rankPreviewUpdated: 'Preview updated',
    rankOpenOfficial: 'Open Board',
    rankModelsTotal: 'All Models',
    rankOpenPortalPage: 'Portal Page',
    rankMethodology: 'Methodology',
    rankQuickPlaceholder: 'Filter 3rd-party board / provider…',
    rankDisclaimerBadge: '3rd-Party Ref',
    collapseTabs: 'Hide Tabs',
    expandTabs: 'All Tabs',
    collapseTabsTitle: 'Collapse main tab bar',
    expandTabsTitle: 'Expand all 12 tabs',
    collapseFilters: 'Hide Filters',
    expandFilters: 'Expand Filters',
    collapseFiltersTitle: 'Collapse filter chips & search',
    expandFiltersTitle: 'Expand filter chips & search',
    updateAvailable: 'Update available',
    updateCurrentPrefix: 'Current',
    updateApplyNow: 'Apply now',
    updateOpenStore: 'Store',
    updateDownloadZip: 'Download',
    updateChangelog: 'Notes',
    updateDismissTitle: 'Dismiss this version',
    updateCheckBtn: 'Check updates',
    updateChecking: 'Checking...',
    updateUpToDate: 'Up to date',
    updateCheckFailed: 'Check failed',
    dealsCluesTab: 'Clues',
    dealsMustGrabTab: 'Must Grab',
    dealsRawTab: 'Raw Pool',
    dealQuickAll: 'All',
    dealQuickFreebie: 'Freebies',
    dealQuickSocial: 'Social',
    dealQuickHasCode: 'Has Code',
    dealQuickPrefix: 'Filter',
    rawPoolHintPrefix: 'Raw pool matched',
    rawPoolHintSuffix: 'hits → Dig in Raw Pool',
    rawPoolOpenWeb: 'Web',
    rawPoolPlaceholder: 'Search 65k+ raw pool (space AND / | OR / -exclude, max 80 chars)…',
    rawPoolAllChannels: 'All Channels',
    rawPoolStagePrefix: 'Stage',
    rawPoolStageRawOnly: 'Raw Only',
    rawPoolStageRefined: 'Refined',
    rawPoolHoursAll: 'All Time',
    rawPoolHours24: '24h',
    rawPoolHours72: '3 Days',
    rawPoolHours168: '7 Days',
    rawPoolHours720: '30 Days',
    rawPoolLangLabel: 'View',
    rawPoolLangZh: 'ZH',
    rawPoolLangEn: 'EN',
    rawPoolLangOrig: 'Orig',
    rawPoolTranslatedStat: 'Translated',
    penetratePublicRawTitle: 'Public Raw Pool Hits',
    penetrateOpenRawTab: 'Open Raw Pool filters →',
    pageSummaryItems: 'items',
    pageSummaryTotalPrefix: 'of',
    pageUnit: 'p.',
    pagePerPage: 'Per page',
    pageJumpPlaceholder: 'Page',
    pageJumpBtn: 'Go',
    pageFirst: 'First',
    pagePrev: 'Prev',
    pageNext: 'Next',
    pageLast: 'Last',
    pageMaxJumpNotePrefix: 'Jump up to p.',
    pageMaxJumpNoteSuffix: ' · Use › for deeper pages',
  },
} as const;

export type UiKey = keyof (typeof UI_TEXT)['zh'];

export function t(lang: Lang, key: UiKey): string {
  return UI_TEXT[lang][key];
}

export const MAIN_TAB_LABELS: Record<Lang, Record<MainTabId, string>> = {
  zh: {
    deals: '福利雷达',
    reset: '重置雷达',
    trending: '开源热点',
    rankings: '排行榜',
    'ai-cn': '国内AI',
    'ai-global': '海外AI',
    'cloud-cn': '国内云',
    'cloud-global': '国外云',
    nav: '导航',
    blog: '博客',
    notes: '便签',
    saved: '收藏',
  },
  en: {
    deals: 'Deals',
    reset: 'Resets',
    trending: 'GitHub',
    rankings: 'Rankings',
    'ai-cn': 'CN AI',
    'ai-global': 'Intl AI',
    'cloud-cn': 'CN Cloud',
    'cloud-global': 'Intl Cloud',
    nav: 'Nav',
    blog: 'Blog',
    notes: 'Notes',
    saved: 'Saved',
  },
};

export const POOL_LAYER_LABELS: Record<Lang, Record<PoolLayerKey, string>> = {
  zh: {
    raw_signals: '原始采集池',
    primary_filtered_pool: '初级筛选池',
    classified_pool: 'Stage-1 分类池',
  },
  en: {
    raw_signals: 'Raw Signals',
    primary_filtered_pool: 'Primary Pool',
    classified_pool: 'Classified Pool',
  },
};

export const MARK_TYPE_LABELS: Record<Lang, Record<SearchMarkType, string>> = {
  zh: {
    reviewed: '已核',
    useful: '有用',
    false_lead: '假线索',
    follow_up: '待跟进',
    pinned: '置顶关注',
  },
  en: {
    reviewed: 'Reviewed',
    useful: 'Useful',
    false_lead: 'False Lead',
    follow_up: 'Follow-up',
    pinned: 'Pinned',
  },
};

export const DEAL_SORT_LABELS: Record<Lang, Record<DealSortMode, string>> = {
  zh: {
    newest: '最新时间',
    score: '分值最高',
    expires: '即将过期',
    server: '服务端序',
  },
  en: {
    newest: 'Latest',
    score: 'Top Score',
    expires: 'Expiring',
    server: 'Server Order',
  },
};

export const BLOG_SORT_LABELS: Record<Lang, Record<BlogSortMode, string>> = {
  zh: {
    newest: '最新发布',
    views: '最多阅读',
    pinned: '置顶优先',
  },
  en: {
    newest: 'Latest',
    views: 'Most Viewed',
    pinned: 'Pinned First',
  },
};

export const TRENDING_SORT_LABELS: Record<Lang, Record<TrendingSortMode, string>> = {
  zh: {
    delta24h: '24h 飙升',
    delta7d: '7天涨幅',
    stars: 'Star 最多',
    newest: '最新收录',
  },
  en: {
    delta24h: '24h Surge',
    delta7d: '7d Growth',
    stars: 'Most Stars',
    newest: 'Newly Added',
  },
};

const DEAL_CAT_MAP: Record<string, { zh: string; en: string }> = {
  ai_credit: { zh: 'AI 额度', en: 'AI Credit' },
  software: { zh: '软件授权', en: 'Software' },
  game: { zh: '游戏福利', en: 'Games' },
  vps: { zh: '服务器/VPS', en: 'VPS' },
  relay: { zh: '中转站', en: 'API Relay' },
  other: { zh: '其他', en: 'Other' },
  card: { zh: '虚拟卡', en: 'Cards' },
  sms: { zh: '接码', en: 'SMS' },
  carpool: { zh: '拼车', en: 'Shared Plan' },
  proxy: { zh: '代理', en: 'Proxy' },
  trade: { zh: '交易', en: 'Trade' },
  crypto: { zh: '加密', en: 'Crypto' },
};

export function translateDealCategory(key: string, lang: Lang): string {
  return DEAL_CAT_MAP[key]?.[lang] ?? key;
}

const FULI_CAT_MAP: Record<string, { zh: string; en: string }> = {
  laly: { zh: 'Laly 自有生态', en: 'Laly Ecosystem' },
  ai_cn: { zh: '国内 AI 羊毛', en: 'CN AI Deals' },
  ai_global: { zh: '海外 AI 羊毛', en: 'Global AI Deals' },
  vps_cn: { zh: '国内 VPS / 算力羊毛', en: 'CN VPS & Compute' },
  vps_global: { zh: '海外免费云 / VPS', en: 'Global Free Cloud / VPS' },
  social_apps: { zh: '社媒发现 · 羊毛站', en: 'Social & Community Deals' },
};

export function translateFuliCategory(slug: string, fallbackName: string, lang: Lang): string {
  const mapped = FULI_CAT_MAP[slug];
  if (mapped) return mapped[lang];
  return fallbackName;
}

const FULI_TAG_MAP: Record<string, { zh: string; en: string }> = {
  official_verified: { zh: '官方核验', en: 'Official Verified' },
  community_deal: { zh: '社区羊毛', en: 'Community Deal' },
  community_verified: { zh: '社区核验', en: 'Community Verified' },
  always_free: { zh: '永久免费', en: 'Always Free' },
  forever: { zh: '永久免费', en: 'Forever Free' },
  allowance: { zh: '月度额度', en: 'Monthly Allowance' },
  monthly_quota: { zh: '月度额度', en: 'Monthly Quota' },
  trial_credit: { zh: '试用额度', en: 'Trial Credit' },
  trial: { zh: '限时试用', en: 'Trial' },
  paid_reference: { zh: '付费对照', en: 'Paid Reference' },
  discount: { zh: '折扣优惠', en: 'Discount' },
  credit: { zh: '赠金额度', en: 'Credit' },
  dev: { zh: '开发工具', en: 'Dev Tools' },
  shared: { zh: '共享资源', en: 'Shared' },
  vps: { zh: 'VPS 主机', en: 'VPS' },
  database: { zh: '数据库', en: 'Database' },
  container: { zh: '容器服务', en: 'Container' },
  static: { zh: '静态托管', en: 'Static Hosting' },
  storage: { zh: '对象存储', en: 'Storage' },
  community: { zh: '社区申请', en: 'Community' },
  free_tier: { zh: '含免费档', en: 'Free Tier' },
  unvalued: { zh: '待估值', en: 'Unvalued' },
  含免费档: { zh: '含免费档', en: 'Free Tier' },
  免费试用: { zh: '免费试用', en: 'Free Trial' },
  社媒羊毛: { zh: '社媒羊毛', en: 'Social Deals' },
  模型与推理: { zh: '模型与推理', en: 'Models & Inference' },
  直接白嫖: { zh: '直接白嫖', en: 'Freebies' },
  办公与个人助手: { zh: '办公与个人助手', en: 'Office & Assistant' },
  '开发 · Agent · 低代码': { zh: '开发 · Agent · 低代码', en: 'Dev · Agent · Low-Code' },
  门户: { zh: '门户', en: 'Portal' },
  总览: { zh: '总览', en: 'Overview' },
  榜单: { zh: '榜单', en: 'Rankings' },
};

export function translateFuliTag(tag: string, lang: Lang): string {
  const clean = tag.trim();
  const direct = FULI_TAG_MAP[clean] ?? FULI_TAG_MAP[clean.toLowerCase()];
  if (direct) return direct[lang];
  return clean;
}

const ENUM_TOKEN_RE =
  /^(?:official_verified|community_deal|community_verified|always_free|forever|allowance|monthly_quota|trial_credit|trial|paid_reference|discount|credit|free_tier|community|unvalued|new_site)$/i;

/**
 * Strips redundant upstream machine-concatenated enum strings
 * (from live_publisher.py:311: "{otype} | {ev_lvl} | ¥{val} ({conf})")
 * since those enums are already shown as tag badges below the title.
 * Preserves genuinely informative values (>0 CNY) or tutorial links if present.
 */
export function formatFuliDescription(rawDesc: string | undefined, lang: Lang): string {
  const raw = String(rawDesc ?? '').trim();
  if (!raw) return '';

  const looksLikeMachinePipe =
    raw.includes('|') &&
    (ENUM_TOKEN_RE.test(raw.split('|')[0].trim()) ||
      /\(unvalued\)/i.test(raw) ||
      /¥0\.00/.test(raw));

  if (!looksLikeMachinePipe) {
    return raw;
  }

  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  const informative: string[] = [];
  for (const part of parts) {
    // Drop pure enum tokens (already rendered as tag badges)
    if (ENUM_TOKEN_RE.test(part)) continue;
    // Drop zero-value / unvalued placeholders
    if (/^[¥$]?\s*0+(?:\.0+)?(?:\s*\([^)]*\))?$/i.test(part)) continue;
    // Format non-zero monetary values (e.g., "¥120.00 (estimated)")
    const moneyMatch = part.match(/^([¥$]\s*[1-9][\d,]*(?:\.\d+)?)(?:\s*\([^)]*\))?$/);
    if (moneyMatch) {
      const amount = moneyMatch[1].replace(/\s+/g, '').replace(/\.00$/, '');
      informative.push(lang === 'zh' ? `参考价值 ${amount}` : `Est. ${amount}`);
      continue;
    }
    informative.push(part);
  }

  return Array.from(new Set(informative)).join(' · ');
}

const CLOUD_KIND_EN: Record<string, string> = {
  allowance: 'Allowance',
  forever: 'Always Free',
  trial: 'Trial',
  credit: 'Credit',
  community: 'Community',
  paid: 'Paid Ref',
  ended: 'Ended',
};

const CLOUD_STATUS_EN: Record<string, string> = {
  ok: 'Verified',
  check: 'Check',
  changed: 'Changed',
  ended: 'Ended',
};

export function translateCloudFreeKind(key: string, fallbackZh: string, lang: Lang): string {
  if (lang === 'en') return CLOUD_KIND_EN[key] ?? key;
  return fallbackZh;
}

export function translateCloudStatus(key: string, fallbackZh: string, lang: Lang): string {
  if (lang === 'en') return CLOUD_STATUS_EN[key] ?? key;
  return fallbackZh;
}
