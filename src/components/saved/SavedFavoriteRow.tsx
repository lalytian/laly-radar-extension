import React from 'react';
import { Bookmark, Check, ExternalLink, Folder, Star, Trash2, TrendingUp } from 'lucide-react';
import { formatStarsCount, formatVendorInitial, openExternalUrl, safeUrl } from '../../lib/format';
import { normalizeUrlForBookmarkMatch } from '../../lib/favorites';
import { MAIN_TAB_LABELS, t } from '../../lib/i18n';
import type {
  FavoriteItem,
  FavoriteItemType,
  Lang,
  MainTabId,
  TrendingRepoItem,
} from '../../types/radar';
import { shouldDisplayVendorBadge } from '../RadarCardItem';
import { VendorMedal } from '../VendorMedal';

export const CONTENT_TYPES = new Set<FavoriteItemType>(['deal', 'post', 'event']);
export const SITE_TYPES = new Set<FavoriteItemType>(['site', 'nav', 'ai_vendor', 'cloud', 'vps']);

export function extraTypeLabel(
  itemType: FavoriteItemType,
  lang: Lang,
  opts?: { badge?: string; route?: string; itemKey?: string }
): string | null {
  const cleanRoute = String(opts?.route ?? '').trim();
  const cleanKey = String(opts?.itemKey ?? '').trim();
  if (itemType === 'post' || cleanRoute === '/blog' || cleanKey.startsWith('post:blog:')) {
    return opts?.badge?.trim() || (lang === 'en' ? 'Blog' : '博客');
  }
  switch (itemType) {
    case 'event':
      return lang === 'zh' ? 'AI 热点' : 'AI Event';
    case 'relay':
      return lang === 'zh' ? '中转站' : 'Relay';
    case 'ai_vendor':
      return lang === 'zh' ? 'AI 厂商' : 'AI Vendor';
    case 'cloud':
      return lang === 'zh' ? '云资源' : 'Cloud';
    case 'vps':
      return 'VPS';
    case 'nav':
      return lang === 'zh' ? '导航' : 'Nav';
    default:
      return null;
  }
}

interface SavedFavoriteRowProps {
  lang: Lang;
  fav: FavoriteItem;
  folders: string[];
  trendingMap: Map<string, TrendingRepoItem>;
  navIconByHost?: Map<string, string>;
  bookmarkedUrlSet: Set<string>;
  bookmarkSyncBusy: boolean;
  onChangeItemFolder?: (item: FavoriteItem, folder: string) => void;
  onExportSingleToBookmark: (fav: FavoriteItem, href: string) => void;
  onRemoveFavorite: (item: FavoriteItem) => void;
}

export const SavedFavoriteRow: React.FC<SavedFavoriteRowProps> = ({
  lang,
  fav,
  folders,
  trendingMap,
  navIconByHost,
  bookmarkedUrlSet,
  bookmarkSyncBusy,
  onChangeItemFolder,
  onExportSingleToBookmark,
  onRemoveFavorite,
}) => {
  const isRepo = fav.item_type === 'repo';
  const isContent = CONTENT_TYPES.has(fav.item_type);
  const repoFullName = isRepo
    ? String(fav.meta?.full_name || fav.title || fav.item_key.replace(/^repo:/, ''))
    : '';
  const liveRepo = isRepo ? trendingMap.get(repoFullName.toLowerCase()) : undefined;
  const href = fav.url || (isRepo ? `https://github.com/${repoFullName}` : '');
  const metaVendor = typeof fav.meta?.vendor === 'string' ? fav.meta.vendor : '';
  const metaSummary = typeof fav.meta?.summary === 'string' ? fav.meta.summary : '';
  const metaSourceTab =
    typeof fav.meta?.source_tab === 'string' ? (fav.meta.source_tab as MainTabId) : null;
  const metaBadges = Array.isArray(fav.meta?.badges)
    ? fav.meta.badges.map((b) => String(b)).filter(Boolean).slice(0, 3)
    : [];
  const explicitBadge = typeof fav.badge === 'string' ? fav.badge.trim() : '';
  const typeBadge = extraTypeLabel(fav.item_type, lang, {
    badge: explicitBadge,
    route: fav.route,
    itemKey: fav.item_key,
  });
  const sourceLabel = typeBadge
    ? typeBadge
    : metaSourceTab && MAIN_TAB_LABELS[lang][metaSourceTab]
      ? MAIN_TAB_LABELS[lang][metaSourceTab]
      : isContent
        ? t(lang, 'favContentTab')
        : t(lang, 'favSitesTab');
  const primaryBadgeLabel = isRepo ? 'GitHub' : sourceLabel;
  const displayBadges = [
    ...(explicitBadge && explicitBadge !== primaryBadgeLabel ? [explicitBadge] : []),
    ...metaBadges.filter((b) => b !== primaryBadgeLabel && b !== explicitBadge),
  ].slice(0, 3);

  const displayTitle = fav.title || repoFullName || fav.item_key;
  const showMetaVendor = shouldDisplayVendorBadge(metaVendor, displayTitle);
  const safeHref = safeUrl(href);
  const normalizedHref = safeHref ? normalizeUrlForBookmarkMatch(safeHref) : '';
  const isAlreadyBookmarked = Boolean(normalizedHref && bookmarkedUrlSet.has(normalizedHref));

  return (
    <article
      className="min-w-0 overflow-hidden rounded-xl border p-2.5 flex items-start justify-between gap-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        {isContent ? (
          <VendorMedal
            vendor={metaVendor || fav.title}
            title={fav.title}
            url={href}
            navIconByHost={navIconByHost}
            variant="plain"
            size="sm"
            className="mt-0.5"
          />
        ) : (
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {isRepo ? <Star className="h-3.5 w-3.5 fill-current" /> : formatVendorInitial(fav.title || fav.item_key)}
          </span>
        )}

        <div className="min-w-0 flex-1">
          {href ? (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl(href);
              }}
              className="group inline-flex items-start gap-1 text-[12.5px] font-semibold leading-snug hover:underline min-w-0"
              style={{ color: 'var(--ink)' }}
            >
              <span className="break-words">{fav.title || repoFullName || fav.item_key}</span>
              <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" style={{ color: 'var(--accent)' }} />
            </a>
          ) : (
            <div className="text-[12.5px] font-semibold break-words">{fav.title || fav.item_key}</div>
          )}

          <div className="mt-1 min-w-0 flex flex-wrap items-center gap-1">
            <span className="laly-badge laly-badge-accent">
              {primaryBadgeLabel}
            </span>
            {showMetaVendor && metaVendor && (
              <span className="laly-badge laly-badge-muted font-semibold" title={metaVendor}>
                <span className="min-w-0 truncate">{metaVendor}</span>
              </span>
            )}
            {displayBadges.map((b, i) => (
              <span key={`${fav.item_key}:b:${i}`} className="laly-badge laly-badge-muted" title={b}>
                <span className="min-w-0 truncate">{b}</span>
              </span>
            ))}
            {isRepo && (
              <span className={`laly-badge ${liveRepo ? 'laly-badge-accent' : 'laly-badge-muted'}`}>
                {liveRepo ? t(lang, 'siteTrackedBadge') : t(lang, 'siteUntrackedBadge')}
              </span>
            )}
            {liveRepo && (
              <>
                <span className="laly-badge laly-badge-warn tabular-nums">
                  ★ {formatStarsCount(liveRepo.stars)}
                </span>
                {liveRepo.delta24h !== null && liveRepo.delta24h !== 0 && (
                  <span className="laly-badge laly-badge-accent tabular-nums">
                    <TrendingUp className="h-2.5 w-2.5" />
                    24h {liveRepo.delta24h > 0 ? `+${liveRepo.delta24h}` : liveRepo.delta24h}
                  </span>
                )}
              </>
            )}
            {!isRepo && !isContent && (
              <span className="truncate text-[10.5px]" style={{ color: 'var(--muted)' }}>
                {fav.item_key.replace(/^site:/, '')}
              </span>
            )}
          </div>

          {metaSummary && (
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
              {metaSummary}
            </p>
          )}

          {onChangeItemFolder && (
            <div className="mt-1 flex items-center gap-1">
              <Folder className="h-3 w-3 shrink-0" style={{ color: 'var(--muted)' }} />
              <select
                data-testid="saved-item-folder-select"
                value={(fav.folder || 'default').trim() || 'default'}
                onChange={(e) => onChangeItemFolder(fav, e.target.value)}
                aria-label={lang === 'zh' ? '选择文件夹' : 'Select folder'}
                className="h-5 rounded border px-1 text-[10.5px] outline-none cursor-pointer"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <option value="default">{lang === 'zh' ? '未分组' : 'Default'}</option>
                {folders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {safeHref && (
          <button
            type="button"
            data-testid={`saved-item-to-bookmark-${fav.item_key}`}
            disabled={bookmarkSyncBusy}
            onClick={() => onExportSingleToBookmark(fav, safeHref)}
            title={
              isAlreadyBookmarked
                ? lang === 'zh'
                  ? '已在 Chrome 书签中'
                  : 'Already in Chrome Bookmarks'
                : lang === 'zh'
                  ? '推送到 Chrome 书签「Laly 收藏」'
                  : 'Push to Chrome Bookmarks'
            }
            aria-label={lang === 'zh' ? '推送到 Chrome 书签' : 'Push to Chrome Bookmarks'}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
            style={{
              borderColor: isAlreadyBookmarked ? 'var(--accent)' : 'var(--line)',
              background: isAlreadyBookmarked ? 'var(--soft)' : 'var(--bg)',
              color: isAlreadyBookmarked ? 'var(--accent)' : 'var(--muted)',
            }}
          >
            {isAlreadyBookmarked ? (
              <Check className="h-3 w-3" />
            ) : (
              <Bookmark className="h-3 w-3" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => onRemoveFavorite(fav)}
          title={t(lang, 'favoriteRemove')}
          aria-label={t(lang, 'favoriteRemove')}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border cursor-pointer hover:border-[var(--danger-fg)]"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--muted)' }}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </article>
  );
};
