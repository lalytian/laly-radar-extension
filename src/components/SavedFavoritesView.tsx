import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeSearch, safeUrl } from '../lib/format';
import { computeFavoriteQuota } from '../lib/favorites';
import { t } from '../lib/i18n';
import {
  checkBookmarkPermissions,
  fetchBookmarksTree,
} from '../features/browser-bookmarks/bookmarksApi';
import {
  buildBookmarkedUrlSet,
  syncFavoritesBatchToChromeBookmarks,
  syncSingleFavoriteToChromeBookmark,
} from '../features/browser-bookmarks/bookmarkSync';
import { BOOKMARKS_OPTIONAL_PERMISSIONS } from '../features/browser-bookmarks/types';
import type {
  ClaimBadgeItem,
  ClaimLogItem,
  ClaimSourceTab,
  FavoriteItem,
  Lang,
  TrendingRepoItem,
} from '../types/radar';
import { SavedClaimsSection } from './saved/SavedClaimsSection';
import { CONTENT_TYPES, SITE_TYPES, SavedFavoriteRow } from './saved/SavedFavoriteRow';
import { SavedToolbar, type SavedFilterKind, type SavedSubTab } from './saved/SavedToolbar';

interface SavedFavoritesViewProps {
  lang: Lang;
  favorites: FavoriteItem[];
  folders?: string[];
  signedIn: boolean;
  syncing: boolean;
  trendingMap: Map<string, TrendingRepoItem>;
  navIconByHost?: Map<string, string>;
  claimLogs?: ClaimLogItem[];
  claimBadges?: ClaimBadgeItem[];
  todayKey?: string;
  onSyncCloud: () => void;
  onRemoveFavorite: (item: FavoriteItem) => void;
  onAddFolder?: (name: string) => void;
  onChangeItemFolder?: (item: FavoriteItem, folder: string) => void;
  onOpenCalendar?: () => void;
  onTogglePermanent?: (
    target: {
      claim_key: string;
      source_tab: ClaimSourceTab | '';
      title: string;
      vendor: string;
      url: string;
    },
    currentlyPermanent: boolean
  ) => void;
}

export const SavedFavoritesView: React.FC<SavedFavoritesViewProps> = ({
  lang,
  favorites,
  folders = [],
  signedIn,
  syncing,
  trendingMap,
  navIconByHost,
  claimLogs = [],
  claimBadges = [],
  todayKey = '',
  onSyncCloud,
  onRemoveFavorite,
  onAddFolder,
  onChangeItemFolder,
  onOpenCalendar,
  onTogglePermanent,
}) => {
  const [subTab, setSubTab] = useState<SavedSubTab>('favorites');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [kindFilter, setKindFilter] = useState<SavedFilterKind>('all');
  const [query, setQuery] = useState('');
  const [hasBookmarksPerm, setHasBookmarksPerm] = useState(false);
  const [bookmarkedUrlSet, setBookmarkedUrlSet] = useState<Set<string>>(() => new Set());
  const [bookmarkSyncBusy, setBookmarkSyncBusy] = useState(false);
  const [bookmarkSyncNotice, setBookmarkSyncNotice] = useState('');
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSyncNotice = useCallback((msg: string) => {
    setBookmarkSyncNotice(msg);
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      setBookmarkSyncNotice('');
    }, 3500);
  }, []);

  const refreshBookmarkedState = useCallback(async () => {
    const perm = await checkBookmarkPermissions();
    setHasBookmarksPerm(perm.bookmarks);
    if (!perm.bookmarks) {
      setBookmarkedUrlSet(new Set());
      return;
    }
    try {
      const tree = await fetchBookmarksTree();
      setBookmarkedUrlSet(buildBookmarkedUrlSet(tree));
    } catch {
      // Ignore silent tree refresh failures
    }
  }, []);

  useEffect(() => {
    void refreshBookmarkedState();
    return () => {
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, [refreshBookmarkedState]);

  const ensureBookmarksPermission = async (): Promise<boolean> => {
    if (hasBookmarksPerm) return true;
    const perm = await checkBookmarkPermissions();
    if (perm.bookmarks) {
      setHasBookmarksPerm(true);
      return true;
    }
    if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
      showSyncNotice(lang === 'zh' ? '当前环境不支持书签权限申请' : 'Bookmarks permissions API unavailable');
      return false;
    }
    const granted = await chrome.permissions.request({
      permissions: BOOKMARKS_OPTIONAL_PERMISSIONS,
    });
    if (!granted) {
      showSyncNotice(lang === 'zh' ? '未授予书签权限' : 'Bookmarks permission not granted');
      return false;
    }
    setHasBookmarksPerm(true);
    return true;
  };

  const counts = useMemo(() => {
    let content = 0;
    let site = 0;
    let relay = 0;
    let repo = 0;
    for (const f of favorites) {
      if (CONTENT_TYPES.has(f.item_type)) content += 1;
      else if (f.item_type === 'relay') relay += 1;
      else if (f.item_type === 'repo') repo += 1;
      else if (SITE_TYPES.has(f.item_type)) site += 1;
      else site += 1;
    }
    return { all: favorites.length, content, site, relay, repo };
  }, [favorites]);

  const folderCounts = useMemo(() => {
    const map: Record<string, number> = { default: 0 };
    for (const f of folders) map[f] = 0;
    for (const item of favorites) {
      const f = (item.folder || 'default').trim() || 'default';
      map[f] = (map[f] ?? 0) + 1;
    }
    return map;
  }, [favorites, folders]);

  const quota = useMemo(
    () => computeFavoriteQuota(favorites.length, signedIn),
    [favorites.length, signedIn]
  );

  const todayClaims = useMemo(
    () => (todayKey ? claimLogs.filter((l) => l.claim_date === todayKey && !l.deleted_at) : []),
    [claimLogs, todayKey]
  );

  const permanentBadges = useMemo(
    () => claimBadges.filter((b) => b.badge_mode === 'permanent' && !b.deleted_at),
    [claimBadges]
  );

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return favorites.filter((f) => {
      const itemFolder = (f.folder || 'default').trim() || 'default';
      if (folderFilter !== 'all' && itemFolder !== folderFilter) return false;
      const isContent = CONTENT_TYPES.has(f.item_type);
      if (kindFilter === 'content' && !isContent) return false;
      if (kindFilter === 'relay' && f.item_type !== 'relay') return false;
      if (kindFilter === 'repo' && f.item_type !== 'repo') return false;
      if (kindFilter === 'site' && !SITE_TYPES.has(f.item_type)) return false;
      if (!q) return true;
      const metaVendor = typeof f.meta?.vendor === 'string' ? f.meta.vendor : '';
      const metaSummary = typeof f.meta?.summary === 'string' ? f.meta.summary : '';
      const hay = normalizeSearch(
        `${f.title} ${f.url} ${f.item_key} ${f.item_type} ${f.source_site} ${f.note ?? ''} ${itemFolder} ${metaVendor} ${metaSummary}`
      );
      return hay.includes(q);
    });
  }, [favorites, folderFilter, kindFilter, query]);

  const handleBatchExportToBookmarks = async () => {
    if (bookmarkSyncBusy) return;
    setBookmarkSyncBusy(true);
    try {
      const allowed = await ensureBookmarksPermission();
      if (!allowed) return;
      const targets = filtered
        .map((fav) => {
          const isRepo = fav.item_type === 'repo';
          const repoFullName = isRepo
            ? String(fav.meta?.full_name || fav.title || fav.item_key.replace(/^repo:/, ''))
            : '';
          const href = safeUrl(fav.url || (isRepo ? `https://github.com/${repoFullName}` : ''));
          return {
            title: fav.title || repoFullName || fav.item_key,
            url: href,
          };
        })
        .filter((item) => Boolean(item.url));

      if (targets.length === 0) {
        showSyncNotice(lang === 'zh' ? '当前列表暂无有效网址可导出' : 'No valid URLs to export');
        return;
      }
      const res = await syncFavoritesBatchToChromeBookmarks(targets);
      await refreshBookmarkedState();
      showSyncNotice(
        lang === 'zh'
          ? `已同步到「Laly 收藏」文件夹：新增 ${res.createdCount} 条，跳过已存在 ${res.skippedExistingCount} 条`
          : `Synced to "Laly 收藏": added ${res.createdCount}, skipped ${res.skippedExistingCount} existing`
      );
    } catch {
      showSyncNotice(lang === 'zh' ? '同步到浏览器书签失败，请重试' : 'Failed to sync to Chrome Bookmarks');
    } finally {
      setBookmarkSyncBusy(false);
    }
  };

  const handleExportSingleToBookmark = async (fav: FavoriteItem, href: string) => {
    if (bookmarkSyncBusy || !href) return;
    setBookmarkSyncBusy(true);
    try {
      const allowed = await ensureBookmarksPermission();
      if (!allowed) return;
      const res = await syncSingleFavoriteToChromeBookmark({
        title: fav.title || fav.item_key,
        url: href,
      });
      await refreshBookmarkedState();
      showSyncNotice(
        res.created
          ? lang === 'zh'
            ? '已推送到浏览器书签「Laly 收藏」'
            : 'Saved to Chrome Bookmarks ("Laly 收藏")'
          : lang === 'zh'
            ? '浏览器书签中已存在该网址'
            : 'Already exists in Chrome Bookmarks'
      );
    } catch {
      showSyncNotice(lang === 'zh' ? '推送到浏览器书签失败' : 'Failed to push bookmark');
    } finally {
      setBookmarkSyncBusy(false);
    }
  };

  const handleConfirmNewFolder = () => {
    const clean = newFolderDraft.trim();
    if (!clean) return;
    onAddFolder?.(clean);
    setFolderFilter(clean);
    setNewFolderDraft('');
    setNewFolderOpen(false);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        total: filtered.length,
        items: filtered,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laly-favorites-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filterTabs: Array<{ key: SavedFilterKind; label: string; count: number }> = [
    { key: 'all', label: t(lang, 'favAllTab'), count: counts.all },
    { key: 'content', label: t(lang, 'favContentTab'), count: counts.content },
    { key: 'site', label: t(lang, 'favSitesTab'), count: counts.site },
    { key: 'relay', label: lang === 'zh' ? '中转站' : 'Relays', count: counts.relay },
    { key: 'repo', label: t(lang, 'favReposTab'), count: counts.repo },
  ];

  return (
    <div className="flex flex-col h-full">
      <SavedToolbar
        lang={lang}
        subTab={subTab}
        favoritesCount={favorites.length}
        claimsAndBadgesCount={todayClaims.length + permanentBadges.length}
        signedIn={signedIn}
        syncing={syncing}
        quota={quota}
        filteredCount={filtered.length}
        bookmarkSyncBusy={bookmarkSyncBusy}
        bookmarkSyncNotice={bookmarkSyncNotice}
        folders={folders}
        folderFilter={folderFilter}
        folderCounts={folderCounts}
        canAddFolder={Boolean(onAddFolder)}
        newFolderOpen={newFolderOpen}
        newFolderDraft={newFolderDraft}
        filterTabs={filterTabs}
        kindFilter={kindFilter}
        query={query}
        onSelectSubTab={setSubTab}
        onExportJson={handleExportJson}
        onBatchExportToBookmarks={() => void handleBatchExportToBookmarks()}
        onSyncCloud={onSyncCloud}
        onClearNotice={() => setBookmarkSyncNotice('')}
        onSelectFolder={setFolderFilter}
        onSetNewFolderOpen={setNewFolderOpen}
        onChangeNewFolderDraft={setNewFolderDraft}
        onConfirmNewFolder={handleConfirmNewFolder}
        onSelectKindFilter={setKindFilter}
        onChangeQuery={setQuery}
      />

      {subTab === 'claims' ? (
        <SavedClaimsSection
          lang={lang}
          todayClaims={todayClaims}
          permanentBadges={permanentBadges}
          onOpenCalendar={onOpenCalendar}
          onTogglePermanent={onTogglePermanent}
        />
      ) : (
        <div className="flex-1 overflow-y-auto radar-scroll p-3 pb-14 space-y-2">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'favEmpty')}
            </div>
          ) : (
            filtered.map((fav) => (
              <SavedFavoriteRow
                key={fav.item_key}
                lang={lang}
                fav={fav}
                folders={folders}
                trendingMap={trendingMap}
                navIconByHost={navIconByHost}
                bookmarkedUrlSet={bookmarkedUrlSet}
                bookmarkSyncBusy={bookmarkSyncBusy}
                onChangeItemFolder={onChangeItemFolder}
                onExportSingleToBookmark={(item, href) => void handleExportSingleToBookmark(item, href)}
                onRemoveFavorite={onRemoveFavorite}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};
