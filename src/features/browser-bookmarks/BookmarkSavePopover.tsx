import React, { useEffect, useState } from 'react';
import { Bookmark, Check, Loader2, ShieldCheck, Star, X } from 'lucide-react';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import type { Lang } from '../../types/radar';
import {
  checkBookmarkPermissions,
  fetchBookmarksTree,
} from './bookmarksApi';
import {
  buildBookmarkedUrlSet,
  loadBookmarkSavePrefs,
  saveBookmarkSavePrefs,
  syncSingleFavoriteToChromeBookmark,
} from './bookmarkSync';
import { BOOKMARKS_OPTIONAL_PERMISSIONS, type BookmarkFolderMeta } from './types';

export interface BookmarkSavePopoverProps {
  lang: Lang;
  open: boolean;
  target: { title: string; url: string } | null;
  alreadyInLalyFavorites?: boolean;
  onClose: () => void;
  onSaveToLalyFavorite?: (item: { title: string; url: string }) => Promise<void> | void;
  onSaved?: (summary: {
    bookmarkCreated: boolean;
    alreadyInBookmarks: boolean;
    syncedToLaly: boolean;
  }) => void;
}

const COPY: Record<
  Lang,
  {
    modalTitle: string;
    permDesc: string;
    grantBtn: string;
    grantingBtn: string;
    permDenied: string;
    permUnavailable: string;
    loadingFolders: string;
    fieldTitle: string;
    fieldTitlePlaceholder: string;
    fieldFolder: string;
    alreadyBookmarkedBadge: string;
    syncLalyCheckbox: string;
    alreadyLalyBadge: string;
    cancelBtn: string;
    saveBtn: string;
    savingBtn: string;
    saveFailed: string;
  }
> = {
  zh: {
    modalTitle: '收藏到浏览器书签',
    permDesc: '保存网页到 Chrome 书签需要按需授权书签与图标权限（不修改必选权限）。',
    grantBtn: '授权书签权限',
    grantingBtn: '等待授权…',
    permDenied: '未获得书签权限，请在弹窗中点击允许。',
    permUnavailable: '当前环境不支持 chrome.permissions.request。',
    loadingFolders: '正在加载书签目录…',
    fieldTitle: '书签名称',
    fieldTitlePlaceholder: '输入书签标题',
    fieldFolder: '保存到文件夹',
    alreadyBookmarkedBadge: '已在浏览器书签中',
    syncLalyCheckbox: '同时加入 Laly 收藏（云同步）',
    alreadyLalyBadge: '已在 Laly 收藏中',
    cancelBtn: '取消',
    saveBtn: '确认收藏',
    savingBtn: '保存中…',
    saveFailed: '保存失败，请检查网址或重试。',
  },
  en: {
    modalTitle: 'Save to Chrome Bookmarks',
    permDesc: 'Saving to Chrome Bookmarks requires optional bookmarks and favicon permissions.',
    grantBtn: 'Authorize Bookmarks',
    grantingBtn: 'Waiting…',
    permDenied: 'Bookmarks permission was not granted.',
    permUnavailable: 'chrome.permissions.request is unavailable in this environment.',
    loadingFolders: 'Loading bookmark folders…',
    fieldTitle: 'Title',
    fieldTitlePlaceholder: 'Bookmark title',
    fieldFolder: 'Folder',
    alreadyBookmarkedBadge: 'Already bookmarked',
    syncLalyCheckbox: 'Also save to Laly Favorites',
    alreadyLalyBadge: 'In Laly Favorites',
    cancelBtn: 'Cancel',
    saveBtn: 'Save',
    savingBtn: 'Saving…',
    saveFailed: 'Failed to save bookmark. Please retry.',
  },
};

export const BookmarkSavePopover: React.FC<BookmarkSavePopoverProps> = ({
  lang,
  open,
  target,
  alreadyInLalyFavorites = false,
  onClose,
  onSaveToLalyFavorite,
  onSaved,
}) => {
  const copy = COPY[lang];
  const [checkedPerm, setCheckedPerm] = useState(false);
  const [hasBookmarkPerm, setHasBookmarkPerm] = useState(false);
  const [grantBusy, setGrantBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [folders, setFolders] = useState<BookmarkFolderMeta[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [syncToLaly, setSyncToLaly] = useState(false);
  const [alreadyInBookmarks, setAlreadyInBookmarks] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open || !target) return;
    let cancelled = false;
    setTitleDraft(target.title || target.url);
    setErrorMsg('');
    setCheckedPerm(false);
    setAlreadyInBookmarks(false);

    void checkBookmarkPermissions().then(async (perm) => {
      if (cancelled) return;
      setCheckedPerm(true);
      setHasBookmarkPerm(perm.bookmarks);
      if (!perm.bookmarks) return;

      setLoadingData(true);
      try {
        const [tree, prefs] = await Promise.all([
          fetchBookmarksTree(),
          loadBookmarkSavePrefs(),
        ]);
        if (cancelled) return;
        const writableFolders = tree.folders.filter(
          (f) => !tree.byId.get(f.id)?.unmodifiable
        );
        setFolders(writableFolders);
        const preferredValid = writableFolders.some((f) => f.id === prefs.lastFolderId);
        const fallbackId = writableFolders[0]?.id ?? '1';
        setSelectedFolderId(preferredValid ? prefs.lastFolderId : fallbackId);
        setSyncToLaly(prefs.syncToLalyFavorites);
        const matchKey = normalizeUrlForBookmarkMatch(target.url);
        const urlSet = buildBookmarkedUrlSet(tree);
        setAlreadyInBookmarks(Boolean(matchKey && urlSet.has(matchKey)));
      } catch {
        if (!cancelled) {
          setErrorMsg(copy.saveFailed);
        }
      } finally {
        if (!cancelled) {
          setLoadingData(false);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, target, copy.saveFailed]);

  if (!open || !target) {
    return null;
  }

  const handleGrant = () => {
    if (grantBusy) return;
    if (typeof chrome === 'undefined' || typeof chrome.permissions?.request !== 'function') {
      setErrorMsg(copy.permUnavailable);
      return;
    }
    setGrantBusy(true);
    setErrorMsg('');
    const pending = chrome.permissions.request({
      permissions: BOOKMARKS_OPTIONAL_PERMISSIONS,
    });
    void Promise.resolve(pending)
      .then(async (granted) => {
        if (!granted) {
          const check = await checkBookmarkPermissions();
          if (!check.bookmarks) {
            setErrorMsg(copy.permDenied);
            return;
          }
        }
        setHasBookmarkPerm(true);
        setLoadingData(true);
        const [tree, prefs] = await Promise.all([
          fetchBookmarksTree(),
          loadBookmarkSavePrefs(),
        ]);
        const writableFolders = tree.folders.filter(
          (f) => !tree.byId.get(f.id)?.unmodifiable
        );
        setFolders(writableFolders);
        const preferredValid = writableFolders.some((f) => f.id === prefs.lastFolderId);
        setSelectedFolderId(preferredValid ? prefs.lastFolderId : writableFolders[0]?.id ?? '1');
        setSyncToLaly(prefs.syncToLalyFavorites);
        const matchKey = normalizeUrlForBookmarkMatch(target.url);
        setAlreadyInBookmarks(Boolean(matchKey && buildBookmarkedUrlSet(tree).has(matchKey)));
      })
      .catch(() => {
        setErrorMsg(copy.permDenied);
      })
      .finally(() => {
        setGrantBusy(false);
        setLoadingData(false);
      });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveBusy || !target) return;
    setSaveBusy(true);
    setErrorMsg('');
    try {
      await saveBookmarkSavePrefs({
        lastFolderId: selectedFolderId,
        syncToLalyFavorites: syncToLaly,
      });
      const res = await syncSingleFavoriteToChromeBookmark(
        {
          title: titleDraft.trim() || target.url,
          url: target.url,
        },
        selectedFolderId || undefined
      );
      if (res.invalidUrl) {
        setErrorMsg(copy.saveFailed);
        return;
      }
      if (syncToLaly && onSaveToLalyFavorite) {
        await onSaveToLalyFavorite({
          title: titleDraft.trim() || target.url,
          url: target.url,
        });
      }
      onSaved?.({
        bookmarkCreated: res.created,
        alreadyInBookmarks: res.alreadyExists,
        syncedToLaly: syncToLaly,
      });
      onClose();
    } catch {
      setErrorMsg(copy.saveFailed);
    } finally {
      setSaveBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="bookmark-save-popover"
      onClick={() => {
        if (!saveBusy && !grantBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border p-3.5 space-y-3 shadow-xl"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Bookmark className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h3 className="truncate text-[13px] font-bold">{copy.modalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saveBusy || grantBusy}
            aria-label={copy.cancelBtn}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {!checkedPerm || loadingData ? (
          <div
            className="flex items-center justify-center gap-2 py-6 text-[12px]"
            style={{ color: 'var(--muted)' }}
          >
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>{copy.loadingFolders}</span>
          </div>
        ) : !hasBookmarkPerm ? (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 text-[11.5px]" style={{ color: 'var(--muted)' }}>
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{copy.permDesc}</span>
            </div>
            {errorMsg && (
              <div
                className="rounded-lg px-2.5 py-1.5 text-[11px]"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                {errorMsg}
              </div>
            )}
            <button
              type="button"
              data-testid="bookmark-save-grant-btn"
              disabled={grantBusy}
              onClick={handleGrant}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {grantBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
              <span>{grantBusy ? copy.grantingBtn : copy.grantBtn}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
            {(alreadyInBookmarks || alreadyInLalyFavorites) && (
              <div className="flex flex-wrap gap-1.5">
                {alreadyInBookmarks && (
                  <span className="laly-badge laly-badge-accent">
                    <Check className="h-2.5 w-2.5" />
                    {copy.alreadyBookmarkedBadge}
                  </span>
                )}
                {alreadyInLalyFavorites && (
                  <span className="laly-badge laly-badge-warn">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    {copy.alreadyLalyBadge}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="bookmark-save-title-input-el"
                className="block text-[11px] font-semibold"
                style={{ color: 'var(--muted)' }}
              >
                {copy.fieldTitle}
              </label>
              <input
                id="bookmark-save-title-input-el"
                data-testid="bookmark-save-title-input"
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder={copy.fieldTitlePlaceholder}
                className="h-8 w-full rounded-lg border px-2.5 text-[12px] outline-none"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div
              className="truncate rounded-md border px-2 py-1 font-mono text-[10px]"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--muted)',
              }}
              title={target.url}
            >
              {target.url}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="bookmark-save-folder-select-el"
                className="block text-[11px] font-semibold"
                style={{ color: 'var(--muted)' }}
              >
                {copy.fieldFolder}
              </label>
              <select
                id="bookmark-save-folder-select-el"
                data-testid="bookmark-save-folder-select"
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="h-8 w-full rounded-lg border px-2 text-[12px] outline-none cursor-pointer"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.pathLabel || folder.title}
                  </option>
                ))}
              </select>
            </div>

            {onSaveToLalyFavorite && (
              <label
                className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] cursor-pointer"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <input
                  type="checkbox"
                  data-testid="bookmark-save-laly-checkbox"
                  checked={syncToLaly}
                  onChange={(e) => setSyncToLaly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#285a40]"
                />
                <span className="min-w-0 flex-1">{copy.syncLalyCheckbox}</span>
              </label>
            )}

            {errorMsg && (
              <div
                className="rounded-lg px-2.5 py-1.5 text-[11px]"
                style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={saveBusy}
                className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {copy.cancelBtn}
              </button>
              <button
                type="submit"
                data-testid="bookmark-save-submit-btn"
                disabled={saveBusy}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {saveBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{saveBusy ? copy.savingBtn : copy.saveBtn}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
