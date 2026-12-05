import React from 'react';
import { Bookmark, Cloud, Download, Folder, FolderPlus, RefreshCw, X } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { Lang } from '../../types/radar';

export type SavedSubTab = 'favorites' | 'claims';
export type SavedFilterKind = 'all' | 'content' | 'site' | 'relay' | 'repo';

interface SavedToolbarProps {
  lang: Lang;
  subTab: SavedSubTab;
  favoritesCount: number;
  claimsAndBadgesCount: number;
  signedIn: boolean;
  syncing: boolean;
  quota: { total: number; limit: number; pct: number; nearLimit: boolean };
  filteredCount: number;
  bookmarkSyncBusy: boolean;
  bookmarkSyncNotice: string;
  folders: string[];
  folderFilter: string;
  folderCounts: Record<string, number>;
  canAddFolder: boolean;
  newFolderOpen: boolean;
  newFolderDraft: string;
  filterTabs: Array<{ key: SavedFilterKind; label: string; count: number }>;
  kindFilter: SavedFilterKind;
  query: string;
  onSelectSubTab: (tab: SavedSubTab) => void;
  onExportJson: () => void;
  onBatchExportToBookmarks: () => void;
  onSyncCloud: () => void;
  onClearNotice: () => void;
  onSelectFolder: (folder: string) => void;
  onSetNewFolderOpen: (open: boolean) => void;
  onChangeNewFolderDraft: (val: string) => void;
  onConfirmNewFolder: () => void;
  onSelectKindFilter: (kind: SavedFilterKind) => void;
  onChangeQuery: (q: string) => void;
}

export const SavedToolbar: React.FC<SavedToolbarProps> = ({
  lang,
  subTab,
  favoritesCount,
  claimsAndBadgesCount,
  signedIn,
  syncing,
  quota,
  filteredCount,
  bookmarkSyncBusy,
  bookmarkSyncNotice,
  folders,
  folderFilter,
  folderCounts,
  canAddFolder,
  newFolderOpen,
  newFolderDraft,
  filterTabs,
  kindFilter,
  query,
  onSelectSubTab,
  onExportJson,
  onBatchExportToBookmarks,
  onSyncCloud,
  onClearNotice,
  onSelectFolder,
  onSetNewFolderOpen,
  onChangeNewFolderDraft,
  onConfirmNewFolder,
  onSelectKindFilter,
  onChangeQuery,
}) => {
  return (
    <div
      className="shrink-0 border-b px-3 py-2 space-y-2"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      {/* Top 2 Sub-tabs matching Portal v2 */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="saved-subtab-favorites"
          onClick={() => onSelectSubTab('favorites')}
          className="flex-1 rounded-md border px-2 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors"
          style={{
            background: subTab === 'favorites' ? '#285a40' : 'var(--paper)',
            borderColor: subTab === 'favorites' ? '#285a40' : 'var(--line)',
            color: subTab === 'favorites' ? '#fffefa' : 'var(--muted)',
          }}
        >
          {lang === 'zh' ? '★ 全站收藏夹' : '★ Favorites'}{' '}
          <span className="tabular-nums opacity-80">{favoritesCount}</span>
        </button>
        <button
          type="button"
          data-testid="saved-subtab-claims"
          onClick={() => onSelectSubTab('claims')}
          className="flex-1 rounded-md border px-2 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors"
          style={{
            background: subTab === 'claims' ? '#285a40' : 'var(--paper)',
            borderColor: subTab === 'claims' ? '#285a40' : 'var(--line)',
            color: subTab === 'claims' ? '#fffefa' : 'var(--muted)',
          }}
        >
          {lang === 'zh' ? '🎗 打卡与永久权益' : '🎗 Claims & Perks'}{' '}
          <span className="tabular-nums opacity-80">{claimsAndBadgesCount}</span>
        </button>
      </div>

      {/* Quota bar */}
      <div
        data-testid="saved-quota-bar"
        className="rounded-lg border px-2.5 py-1.5 space-y-1"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
          <span className="flex items-center gap-1" style={{ color: 'var(--muted)' }}>
            <Cloud
              className="h-3 w-3"
              style={{ color: signedIn ? 'var(--accent)' : 'var(--muted)' }}
            />
            <span>{signedIn ? t(lang, 'favSyncedCloud') : t(lang, 'favLocalGuest')}</span>
          </span>
          <span
            className="font-semibold tabular-nums"
            style={{ color: quota.nearLimit ? 'var(--warn-fg)' : 'var(--ink)' }}
          >
            {quota.total} / {quota.limit}
          </span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: 'var(--soft)' }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.max(quota.total > 0 ? 3 : 0, quota.pct)}%`,
              background: quota.nearLimit ? 'var(--warn-fg)' : 'var(--accent)',
            }}
          />
        </div>
      </div>

      {subTab === 'favorites' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="saved-export-json-btn"
                disabled={filteredCount === 0}
                onClick={onExportJson}
                title={lang === 'zh' ? '导出当前收藏 JSON 备份' : 'Export JSON backup'}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <Download className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                <span>JSON</span>
              </button>

              <button
                type="button"
                data-testid="saved-export-bookmarks-btn"
                disabled={bookmarkSyncBusy || filteredCount === 0}
                onClick={onBatchExportToBookmarks}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <Bookmark className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                <span>{lang === 'zh' ? '同步到书签' : 'To Bookmarks'}</span>
              </button>
            </div>

            {signedIn && (
              <button
                type="button"
                disabled={syncing}
                onClick={onSyncCloud}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? t(lang, 'favSyncing') : t(lang, 'favSyncBtn')}</span>
              </button>
            )}
          </div>

          {bookmarkSyncNotice && (
            <div
              data-testid="saved-bookmark-sync-notice"
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] font-medium"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              <span className="min-w-0 flex-1">{bookmarkSyncNotice}</span>
              <button
                type="button"
                onClick={onClearNotice}
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer"
                aria-label="Close"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Folder strip */}
          <div
            data-testid="saved-folder-strip"
            className="flex flex-wrap items-center gap-1 py-0.5"
          >
            <button
              type="button"
              onClick={() => onSelectFolder('all')}
              className={`laly-chip ${folderFilter === 'all' ? 'active' : ''}`}
            >
              <Folder className="h-3 w-3" />
              <span>{lang === 'zh' ? '全部' : 'All'}</span>
              <span className="tabular-nums opacity-75">{favoritesCount}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectFolder('default')}
              className={`laly-chip ${folderFilter === 'default' ? 'active' : ''}`}
            >
              <span>{lang === 'zh' ? '未分组' : 'Default'}</span>
              <span className="tabular-nums opacity-75">{folderCounts.default ?? 0}</span>
            </button>
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                data-testid={`saved-folder-pill-${folder}`}
                onClick={() => onSelectFolder(folderFilter === folder ? 'all' : folder)}
                className={`laly-chip ${folderFilter === folder ? 'active' : ''}`}
              >
                <span>{folder}</span>
                <span className="tabular-nums opacity-75">{folderCounts[folder] ?? 0}</span>
              </button>
            ))}
            {canAddFolder && !newFolderOpen && (
              <button
                type="button"
                data-testid="saved-add-folder-btn"
                onClick={() => onSetNewFolderOpen(true)}
                className="laly-chip"
              >
                <FolderPlus className="h-3 w-3" />
                <span>{lang === 'zh' ? '+ 新建文件夹' : '+ Folder'}</span>
              </button>
            )}
          </div>

          {canAddFolder && newFolderOpen && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="saved-add-folder-input"
                value={newFolderDraft}
                onChange={(e) => onChangeNewFolderDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onConfirmNewFolder();
                  if (e.key === 'Escape') {
                    onSetNewFolderOpen(false);
                    onChangeNewFolderDraft('');
                  }
                }}
                placeholder={lang === 'zh' ? '输入文件夹名称…' : 'Folder name…'}
                className="h-6.5 min-w-0 flex-1 rounded-md border px-2 text-[11px] outline-none"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <button
                type="button"
                data-testid="saved-add-folder-confirm"
                onClick={onConfirmNewFolder}
                className="rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {lang === 'zh' ? '确定' : 'Add'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetNewFolderOpen(false);
                  onChangeNewFolderDraft('');
                }}
                className="rounded-md border px-2 py-1 text-[11px] cursor-pointer"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectKindFilter(tab.key)}
                className={`laly-chip ${kindFilter === tab.key ? 'active' : ''}`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-75">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder={t(lang, 'quickPlaceholderSaved')}
              className="h-6.5 w-full rounded-md border px-2 pr-6 text-[11.5px] outline-none"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => onChangeQuery('')}
                aria-label={t(lang, 'clearSearch')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
