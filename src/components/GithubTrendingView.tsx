import React, { useEffect, useState } from 'react';
import { CheckCircle2, Code2, ExternalLink, Globe, Info, Radio, RotateCw, Star, TrendingUp } from 'lucide-react';
import { submitRepoForPublicTracking } from '../adapters/githubTrending';
import { formatStarsCount, normalizeSearch, openExternalUrl } from '../lib/format';
import { normalizeRepoKey } from '../lib/favorites';
import { t } from '../lib/i18n';
import { InlineCardTranslateBlock } from '../features/translate/CardTranslateControl';
import type { FavoriteItem, Lang, TrendingRepoItem } from '../types/radar';

const PAGE_SIZE = 30;

export interface RepoTogglePayload {
  full_name: string;
  html_url: string;
  description?: string | null;
  stars?: number;
  language?: string | null;
}

interface SubmissionState {
  state: 'busy' | 'queued' | 'tracked' | 'error';
  msg?: string;
}

interface GithubTrendingViewProps {
  lang: Lang;
  mode: 'hot' | 'watchlist';
  items: TrendingRepoItem[];
  allTrendingMap: Map<string, TrendingRepoItem>;
  savedRepoFavs: FavoriteItem[];
  favoritedKeys: Set<string>;
  accessToken?: string;
  onToggleFavoriteRepo: (repo: RepoTogglePayload) => void;
  onRefreshTrending?: () => void;
  quickFilter: string;
  resetKey: string;
}

function formatDeltaBadge(label: string, val: number | null): string {
  if (val === null) return '';
  const sign = val > 0 ? `+${val}` : String(val);
  return `${label} ${sign}`;
}

export const GithubTrendingView: React.FC<GithubTrendingViewProps> = ({
  lang,
  mode,
  items,
  allTrendingMap,
  savedRepoFavs,
  favoritedKeys,
  accessToken,
  onToggleFavoriteRepo,
  onRefreshTrending,
  quickFilter,
  resetKey,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [submissions, setSubmissions] = useState<Record<string, SubmissionState>>({});

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [resetKey]);

  const handlePublicSubmit = async (fullName: string, htmlUrl: string) => {
    const key = fullName.toLowerCase();
    setSubmissions((prev) => ({ ...prev, [key]: { state: 'busy' } }));
    try {
      const res = await submitRepoForPublicTracking(htmlUrl, {
        accessToken,
        fullName,
      });
      if (res.github === 'tracked') {
        setSubmissions((prev) => ({ ...prev, [key]: { state: 'tracked' } }));
        onRefreshTrending?.();
      } else {
        setSubmissions((prev) => ({ ...prev, [key]: { state: 'queued' } }));
      }
    } catch (err) {
      setSubmissions((prev) => ({
        ...prev,
        [key]: { state: 'error', msg: err instanceof Error ? err.message : 'Error' },
      }));
    }
  };

  if (mode === 'watchlist') {
    const q = normalizeSearch(quickFilter);
    const filteredWatch = savedRepoFavs.filter((fav) => {
      const fullName = String(fav.meta?.full_name || fav.title || fav.item_key.replace(/^repo:/, ''));
      const live = allTrendingMap.get(fullName.toLowerCase());
      const haystack = normalizeSearch(
        [
          fullName,
          fav.url,
          live?.description ?? (fav.meta?.description as string) ?? '',
          live?.language ?? (fav.meta?.language as string) ?? '',
        ].join(' ')
      );
      return !q || haystack.includes(q);
    });

    if (filteredWatch.length === 0) {
      return (
        <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
          {t(lang, 'trendingWatchEmpty')}
        </div>
      );
    }

    return (
      <div className="p-3 space-y-2.5">
        <div
          className="flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t(lang, 'trendingWatchHint')}</span>
        </div>

        {filteredWatch.map((fav) => {
          const fullName = String(
            fav.meta?.full_name || fav.title || fav.item_key.replace(/^repo:/, '')
          );
          const live = allTrendingMap.get(fullName.toLowerCase());
          const stars = live?.stars ?? (typeof fav.meta?.stars === 'number' ? fav.meta.stars : undefined);
          const language = live?.language ?? (typeof fav.meta?.language === 'string' ? fav.meta.language : undefined);
          const desc = live?.aiSummary || live?.description || (typeof fav.meta?.description === 'string' ? fav.meta.description : '');
          const htmlUrl = live?.html_url || fav.url || `https://github.com/${fullName}`;
          const sub = submissions[fullName.toLowerCase()];

          return (
            <article
              key={fav.item_key}
              className="rounded-xl border p-3"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <a
                  href={htmlUrl}
                  onClick={(e) => {
                    e.preventDefault();
                    openExternalUrl(htmlUrl);
                  }}
                  className="group inline-flex items-start gap-1 text-[13px] font-semibold leading-snug hover:underline min-w-0"
                  style={{ color: 'var(--ink)' }}
                >
                  <span className="break-all">{fullName}</span>
                  <ExternalLink
                    className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                    style={{ color: 'var(--accent)' }}
                  />
                </a>

                {typeof stars === 'number' && (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
                  >
                    <Star className="h-3 w-3 fill-current" />
                    {formatStarsCount(stars)}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {live ? (
                  <span className="laly-badge laly-badge-accent">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {t(lang, 'siteTrackedBadge')}
                  </span>
                ) : (
                  <span className="laly-badge laly-badge-muted">
                    {t(lang, 'siteUntrackedBadge')}
                  </span>
                )}
                {live && live.delta24h !== null && live.delta24h !== 0 && (
                  <span className={`laly-badge tabular-nums ${live.delta24h > 0 ? 'laly-badge-accent' : 'laly-badge-muted'}`}>
                    <TrendingUp className="h-2.5 w-2.5" />
                    {formatDeltaBadge(t(lang, 'trendingDelta24h'), live.delta24h)}
                  </span>
                )}
                {live && live.delta7d !== null && live.delta7d !== 0 && (
                  <span className={`laly-badge tabular-nums ${live.delta7d > 0 ? 'laly-badge-blue' : 'laly-badge-muted'}`}>
                    {formatDeltaBadge(t(lang, 'trendingDelta7d'), live.delta7d)}
                  </span>
                )}
                {language && (
                  <span className="laly-badge laly-badge-purple">
                    <Code2 className="h-2.5 w-2.5" />
                    {language}
                  </span>
                )}
              </div>

              {desc && (
                <>
                  <p className="mt-1.5 text-[12px] leading-relaxed break-words" style={{ color: 'var(--muted)' }}>
                    {desc}
                  </p>
                  <InlineCardTranslateBlock
                    lang={lang}
                    fields={[{ id: 'desc', text: desc }]}
                    testId={`trending-watch-translate-${fav.item_key}`}
                  />
                </>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                {!live ? (
                  sub?.state === 'queued' || sub?.state === 'tracked' ? (
                    <span className="laly-badge laly-badge-blue">
                      {sub.state === 'tracked'
                        ? t(lang, 'submitPublicTrackedOk')
                        : t(lang, 'submittedPublicTrack')}
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={sub?.state === 'busy'}
                        title={t(lang, 'submitPublicTrackTitle')}
                        onClick={() => void handlePublicSubmit(fullName, htmlUrl)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      >
                        {sub?.state === 'busy' ? (
                          <RotateCw className="h-2.5 w-2.5 animate-spin" />
                        ) : (
                          <Radio className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
                        )}
                        <span>
                          {sub?.state === 'busy'
                            ? t(lang, 'submittingPublicTrack')
                            : t(lang, 'submitPublicTrack')}
                        </span>
                      </button>
                      {sub?.state === 'error' && sub.msg && (
                        <span className="text-[10.5px]" style={{ color: 'var(--danger-fg)' }}>
                          {sub.msg}
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() =>
                    onToggleFavoriteRepo({
                      full_name: fullName,
                      html_url: htmlUrl,
                      description: desc,
                      stars,
                      language,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                  style={{
                    borderColor: '#d97706',
                    background: 'var(--warn-bg)',
                    color: '#d97706',
                  }}
                >
                  <Star className="h-3 w-3 fill-current" />
                  <span>{t(lang, 'trackedRepo')}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
        {t(lang, 'emptyDefault')}
      </div>
    );
  }

  const slice = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <div className="p-3 space-y-2.5">
      {slice.map((repo) => {
        const favKey = normalizeRepoKey(repo.full_name);
        const isFav = favoritedKeys.has(favKey);
        const summary = repo.aiSummary || repo.description;

        return (
          <article
            key={repo.id}
            className="rounded-xl border p-3"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                <a
                  href={repo.html_url}
                  onClick={(e) => {
                    e.preventDefault();
                    openExternalUrl(repo.html_url);
                  }}
                  className="group inline-flex items-start gap-1 text-[13px] font-semibold leading-snug hover:underline min-w-0"
                  style={{ color: 'var(--ink)' }}
                >
                  <span className="break-all">{repo.full_name}</span>
                  <ExternalLink
                    className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                    style={{ color: 'var(--accent)' }}
                  />
                </a>
                {repo.homepage && (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(repo.homepage)}
                    title={repo.homepage}
                    aria-label={repo.homepage}
                    className="mt-0.5 shrink-0 opacity-65 hover:opacity-100 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Globe className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <span
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
              >
                <Star className="h-3 w-3 fill-current" />
                {formatStarsCount(repo.stars)}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {repo.delta24h !== null && repo.delta24h !== 0 && (
                <span className={`laly-badge tabular-nums ${repo.delta24h > 0 ? 'laly-badge-accent' : 'laly-badge-muted'}`}>
                  <TrendingUp className="h-2.5 w-2.5" />
                  {formatDeltaBadge(t(lang, 'trendingDelta24h'), repo.delta24h)}
                </span>
              )}
              {repo.delta7d !== null && repo.delta7d !== 0 && (
                <span className={`laly-badge tabular-nums ${repo.delta7d > 0 ? 'laly-badge-blue' : 'laly-badge-muted'}`}>
                  {formatDeltaBadge(t(lang, 'trendingDelta7d'), repo.delta7d)}
                </span>
              )}
              {repo.language && (
                <span className="laly-badge laly-badge-purple">
                  <Code2 className="h-2.5 w-2.5" />
                  {repo.language}
                </span>
              )}
              {repo.topics.slice(0, 3).map((tp) => (
                <span key={tp} className="laly-badge laly-badge-muted">
                  {tp}
                </span>
              ))}
            </div>

            {summary && (
              <>
                <p className="mt-1.5 text-[12px] leading-relaxed break-words" style={{ color: 'var(--muted)' }}>
                  {summary}
                </p>
                <InlineCardTranslateBlock
                  lang={lang}
                  fields={[{ id: 'summary', text: summary }]}
                  testId={`trending-translate-${repo.id}`}
                />
              </>
            )}

            <div className="mt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() =>
                  onToggleFavoriteRepo({
                    full_name: repo.full_name,
                    html_url: repo.html_url,
                    description: summary,
                    stars: repo.stars,
                    language: repo.language,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer hover:border-[var(--accent)]"
                style={{
                  borderColor: isFav ? '#d97706' : 'var(--line)',
                  background: isFav ? 'var(--warn-bg)' : 'var(--bg)',
                  color: isFav ? '#d97706' : 'var(--muted)',
                }}
              >
                <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                <span>{isFav ? t(lang, 'trackedRepo') : t(lang, 'trackRepo')}</span>
              </button>
            </div>
          </article>
        );
      })}

      {hasMore && (
        <div className="py-2 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(items.length, prev + PAGE_SIZE))}
            className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer"
            style={{ borderColor: 'var(--line)', background: 'var(--paper)', color: 'var(--muted)' }}
          >
            {t(lang, 'loadMore')} ({t(lang, 'loadedPrefix')} {slice.length} / {items.length})
          </button>
        </div>
      )}
    </div>
  );
};
