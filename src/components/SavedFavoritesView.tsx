import React, { useMemo, useState } from 'react';
import { Cloud, ExternalLink, RefreshCw, Star, Trash2, TrendingUp, X } from 'lucide-react';
import { formatStarsCount, formatVendorInitial, normalizeSearch, openExternalUrl } from '../lib/format';
import { MAIN_TAB_LABELS, t } from '../lib/i18n';
import type { FavoriteItem, Lang, MainTabId, TrendingRepoItem } from '../types/radar';
import { VendorMedal } from './VendorMedal';

type SavedFilterKind = 'all' | 'content' | 'site' | 'repo';

interface SavedFavoritesViewProps {
  lang: Lang;
  favorites: FavoriteItem[];
  signedIn: boolean;
  syncing: boolean;
  trendingMap: Map<string, TrendingRepoItem>;
  navIconByHost?: Map<string, string>;
  onSyncCloud: () => void;
  onRemoveFavorite: (item: FavoriteItem) => void;
}

export const SavedFavoritesView: React.FC<SavedFavoritesViewProps> = ({
  lang,
  favorites,
  signedIn,
  syncing,
  trendingMap,
  navIconByHost,
  onSyncCloud,
  onRemoveFavorite,
}) => {
  const [kindFilter, setKindFilter] = useState<SavedFilterKind>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    let content = 0;
    let site = 0;
    let repo = 0;
    for (const f of favorites) {
      if (f.item_type === 'deal' || f.item_type === 'post') content += 1;
      else if (f.item_type === 'site') site += 1;
      else if (f.item_type === 'repo') repo += 1;
    }
    return { all: favorites.length, content, site, repo };
  }, [favorites]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return favorites.filter((f) => {
      const isContent = f.item_type === 'deal' || f.item_type === 'post';
      if (kindFilter === 'content' && !isContent) return false;
      if (kindFilter === 'site' && f.item_type !== 'site') return false;
      if (kindFilter === 'repo' && f.item_type !== 'repo') return false;
      if (!q) return true;
      const metaVendor = typeof f.meta?.vendor === 'string' ? f.meta.vendor : '';
      const metaSummary = typeof f.meta?.summary === 'string' ? f.meta.summary : '';
      const hay = normalizeSearch(
        `${f.title} ${f.url} ${f.item_key} ${f.source_site} ${f.note ?? ''} ${metaVendor} ${metaSummary}`
      );
      return hay.includes(q);
    });
  }, [favorites, kindFilter, query]);

  const filterTabs: Array<{ key: SavedFilterKind; label: string; count: number }> = [
    { key: 'all', label: t(lang, 'favAllTab'), count: counts.all },
    { key: 'content', label: t(lang, 'favContentTab'), count: counts.content },
    { key: 'site', label: t(lang, 'favSitesTab'), count: counts.site },
    { key: 'repo', label: t(lang, 'favReposTab'), count: counts.repo },
  ];

  return (
    <div className="flex flex-col h-full">
      <div
        className="shrink-0 border-b px-3 py-2 space-y-2"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
            <Cloud className="h-3.5 w-3.5" style={{ color: signedIn ? 'var(--accent)' : 'var(--muted)' }} />
            <span>{signedIn ? t(lang, 'favSyncedCloud') : t(lang, 'favLocalGuest')}</span>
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

        <div className="flex items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setKindFilter(tab.key)}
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
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'quickPlaceholderSaved')}
            className="h-6.5 w-full rounded-md border px-2 pr-6 text-[11.5px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t(lang, 'clearSearch')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto radar-scroll p-3 space-y-2">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
            {t(lang, 'favEmpty')}
          </div>
        ) : (
          filtered.map((fav) => {
            const isRepo = fav.item_type === 'repo';
            const isContent = fav.item_type === 'deal' || fav.item_type === 'post';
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
            const sourceLabel =
              metaSourceTab && MAIN_TAB_LABELS[lang][metaSourceTab]
                ? MAIN_TAB_LABELS[lang][metaSourceTab]
                : isContent
                  ? t(lang, 'favContentTab')
                  : t(lang, 'favSitesTab');

            return (
              <article
                key={fav.item_key}
                className="rounded-xl border p-2.5 flex items-start justify-between gap-2"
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

                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="laly-badge laly-badge-accent">
                        {isRepo ? 'GitHub' : sourceLabel}
                      </span>
                      {metaVendor && (
                        <span className="laly-badge laly-badge-muted font-semibold">{metaVendor}</span>
                      )}
                      {metaBadges.map((b, i) => (
                        <span key={`${fav.item_key}:b:${i}`} className="laly-badge laly-badge-muted">
                          {b}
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
                  </div>
                </div>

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
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
