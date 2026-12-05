import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Star, CheckCircle2, Code2, Languages, Radio, RotateCw } from 'lucide-react';
import { pollGithubTranslation, requestGithubTranslation } from '../adapters/githubSearch';
import { submitRepoForPublicTracking } from '../adapters/githubTrending';
import { formatStarsCount, openExternalUrl } from '../lib/format';
import { normalizeRepoKey } from '../lib/favorites';
import { t } from '../lib/i18n';
import type { GithubRepoItem, Lang } from '../types/radar';
import { ErrorCard } from './ErrorCard';

interface TranslationState {
  text?: string;
  status: 'idle' | 'pending' | 'processing' | 'completed' | 'failed';
  queuePos?: number;
  error?: string;
  showOriginal?: boolean;
}

interface GithubSearchViewProps {
  lang: Lang;
  query: string;
  items: GithubRepoItem[];
  total: number;
  page: number;
  pages: number;
  loading: boolean;
  loadingMore: boolean;
  error?: string;
  accessToken?: string;
  favoritedKeys?: Set<string>;
  onToggleFavoriteRepo?: (repo: GithubRepoItem) => void;
  onRetry: () => void;
  onLoadMore: () => void;
}

export const GithubSearchView: React.FC<GithubSearchViewProps> = ({
  lang,
  query,
  items,
  total,
  page,
  pages,
  loading,
  loadingMore,
  error,
  accessToken,
  favoritedKeys,
  onToggleFavoriteRepo,
  onRetry,
  onLoadMore,
}) => {
  const [translations, setTranslations] = useState<Record<string, TranslationState>>({});
  const [submissions, setSubmissions] = useState<Record<string, 'busy' | 'queued' | 'tracked' | 'error'>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setInterval>>>({});

  const clearAllTimers = () => {
    Object.values(timersRef.current).forEach((tm) => clearInterval(tm));
    timersRef.current = {};
  };

  useEffect(() => {
    clearAllTimers();
    setTranslations({});
  }, [query]);

  const handlePublicSubmit = async (repo: GithubRepoItem) => {
    const key = repo.full_name;
    setSubmissions((prev) => ({ ...prev, [key]: 'busy' }));
    try {
      const res = await submitRepoForPublicTracking(repo.html_url, {
        accessToken,
        fullName: repo.full_name,
      });
      setSubmissions((prev) => ({
        ...prev,
        [key]: res.github === 'tracked' ? 'tracked' : 'queued',
      }));
    } catch {
      setSubmissions((prev) => ({ ...prev, [key]: 'error' }));
    }
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  const stopTimer = (repoName: string) => {
    if (timersRef.current[repoName]) {
      clearInterval(timersRef.current[repoName]);
      delete timersRef.current[repoName];
    }
  };

  const startPolling = (repoName: string, rawDesc: string) => {
    stopTimer(repoName);
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts += 1;
      if (attempts > 40) {
        stopTimer(repoName);
        setTranslations((prev) => ({
          ...prev,
          [repoName]: {
            ...prev[repoName],
            status: 'failed',
            error: t(lang, 'translateTimeout'),
          },
        }));
        return;
      }
      try {
        const res = await pollGithubTranslation(repoName, rawDesc);
        if (res.exists && res.item) {
          const st = res.item.status;
          if (st === 'completed') {
            stopTimer(repoName);
            setTranslations((prev) => ({
              ...prev,
              [repoName]: {
                text: res.item?.translatedDesc || prev[repoName]?.text || '',
                status: 'completed',
                showOriginal: false,
              },
            }));
          } else if (st === 'failed') {
            stopTimer(repoName);
            setTranslations((prev) => ({
              ...prev,
              [repoName]: {
                ...prev[repoName],
                status: 'failed',
                error: res.item?.errorMessage || t(lang, 'retryTranslate'),
              },
            }));
          } else {
            setTranslations((prev) => ({
              ...prev,
              [repoName]: {
                ...prev[repoName],
                status: st,
                queuePos: res.item?.queuePosition,
              },
            }));
          }
        }
      } catch {
        // Keep polling up to max attempts
      }
    }, 1500);
    timersRef.current[repoName] = timer;
  };

  const handleTranslate = async (repo: GithubRepoItem, force = false) => {
    const rawDesc = (repo.description || '').trim();
    if (!rawDesc) return;
    const key = repo.full_name;
    stopTimer(key);

    setTranslations((prev) => ({
      ...prev,
      [key]: {
        text: prev[key]?.text ?? repo.translatedDesc ?? '',
        status: 'pending',
        queuePos: 1,
        error: undefined,
        showOriginal: false,
      },
    }));

    try {
      const res = await requestGithubTranslation(key, rawDesc, {
        force,
        boostPriority: true,
      });
      if (res.status === 'completed' && res.translatedDesc) {
        setTranslations((prev) => ({
          ...prev,
          [key]: {
            text: res.translatedDesc,
            status: 'completed',
            showOriginal: false,
          },
        }));
      } else if (res.status === 'failed') {
        setTranslations((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            status: 'failed',
            error: res.errorMessage || t(lang, 'retryTranslate'),
          },
        }));
      } else {
        setTranslations((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            status: res.status,
            queuePos: res.queuePosition,
          },
        }));
        startPolling(key, rawDesc);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      setTranslations((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          status: 'failed',
          error: msg,
        },
      }));
    }
  };

  const toggleOriginal = (repoName: string, defaultShowOriginal: boolean) => {
    setTranslations((prev) => ({
      ...prev,
      [repoName]: {
        ...prev[repoName],
        status: prev[repoName]?.status ?? 'completed',
        showOriginal: !(prev[repoName]?.showOriginal ?? defaultShowOriginal),
      },
    }));
  };

  if (loading && items.length === 0) {
    return (
      <div className="p-4 space-y-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-22 animate-pulse rounded-xl border p-3"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          />
        ))}
      </div>
    );
  }

  if (error && items.length === 0) {
    return (
      <ErrorCard
        lang={lang}
        sourceName={`${t(lang, 'githubBannerPrefix')} "${query}"`}
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (items.length === 0) {
    return (
      <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
        {t(lang, 'emptyGithub')}
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2.5">
      {items.map((repo) => {
        const tState = translations[repo.full_name];
        const rawDesc = (repo.description || '').trim();
        const translatedText = (tState?.text || repo.translatedDesc || '').trim();
        const isBusy = tState?.status === 'pending' || tState?.status === 'processing';
        const defaultShowOriginal = lang === 'en';
        const showOriginal = tState?.showOriginal ?? defaultShowOriginal;
        const displayDesc =
          showOriginal || !translatedText ? rawDesc || t(lang, 'noRepoDesc') : translatedText;

        return (
          <article
            key={repo.full_name}
            className="rounded-xl border p-3"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-start justify-between gap-2">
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

              <span
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
              >
                <Star className="h-3 w-3 fill-current" />
                {formatStarsCount(repo.stargazers_count)}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {repo.tracked && (
                <span className="laly-badge laly-badge-accent">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  {t(lang, 'tracked')}
                </span>
              )}
              {repo.language && (
                <span className="laly-badge laly-badge-blue">
                  <Code2 className="h-2.5 w-2.5" />
                  {repo.language}
                </span>
              )}
              {(repo.topics ?? []).slice(0, 4).map((topic) => (
                <span key={topic} className="laly-badge laly-badge-muted">
                  {topic}
                </span>
              ))}
            </div>

            <p
              className="mt-1.5 text-[12px] leading-relaxed break-words"
              style={{ color: 'var(--muted)' }}
            >
              {displayDesc}
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {rawDesc && (
                  isBusy ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]"
                      style={{
                        borderColor: 'var(--line)',
                        background: 'var(--bg)',
                        color: 'var(--muted)',
                      }}
                    >
                      <RotateCw className="h-3 w-3 animate-spin" />
                      {tState?.queuePos && tState.queuePos > 1
                        ? `${t(lang, 'queuePrefix')}${tState.queuePos}…`
                        : t(lang, 'translating')}
                    </span>
                  ) : translatedText ? (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleOriginal(repo.full_name, defaultShowOriginal)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                        style={{
                          borderColor: 'var(--line)',
                          background: 'var(--bg)',
                          color: 'var(--ink)',
                        }}
                      >
                        <Languages className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                        {showOriginal ? t(lang, 'viewTranslated') : t(lang, 'viewOriginal')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTranslate(repo, true)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] cursor-pointer hover:border-[var(--accent)]"
                        style={{
                          borderColor: 'var(--line)',
                          background: 'var(--bg)',
                          color: 'var(--muted)',
                        }}
                      >
                        {t(lang, 'retranslate')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleTranslate(repo, false)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                      style={{
                        borderColor: 'var(--accent)',
                        background: 'var(--soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Languages className="h-3 w-3" />
                      {tState?.status === 'failed' ? t(lang, 'retryTranslate') : t(lang, 'translateDesc')}
                    </button>
                  )
                )}

                {tState?.status === 'failed' && tState.error && (
                  <span className="text-[10.5px]" style={{ color: 'var(--danger-fg)' }}>
                    {tState.error}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!repo.tracked && (
                  submissions[repo.full_name] === 'queued' ||
                  submissions[repo.full_name] === 'tracked' ? (
                    <span className="laly-badge laly-badge-blue">
                      {submissions[repo.full_name] === 'tracked'
                        ? t(lang, 'submitPublicTrackedOk')
                        : t(lang, 'submittedPublicTrack')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={submissions[repo.full_name] === 'busy'}
                      title={t(lang, 'submitPublicTrackTitle')}
                      onClick={() => void handlePublicSubmit(repo)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
                      style={{
                        borderColor: 'var(--line)',
                        background: 'var(--bg)',
                        color: 'var(--muted)',
                      }}
                    >
                      <Radio
                        className="h-2.5 w-2.5"
                        style={{ color: submissions[repo.full_name] === 'error' ? 'var(--danger-fg)' : 'var(--accent)' }}
                      />
                      <span>
                        {submissions[repo.full_name] === 'busy'
                          ? t(lang, 'submittingPublicTrack')
                          : t(lang, 'submitPublicTrack')}
                      </span>
                    </button>
                  )
                )}

                {onToggleFavoriteRepo && (
                  (() => {
                    const isFav = Boolean(favoritedKeys?.has(normalizeRepoKey(repo.full_name)));
                    return (
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteRepo(repo)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                        style={{
                          borderColor: isFav ? '#d97706' : 'var(--line)',
                          background: isFav ? 'var(--warn-bg)' : 'var(--bg)',
                          color: isFav ? '#d97706' : 'var(--muted)',
                        }}
                      >
                        <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                        <span>{isFav ? t(lang, 'trackedRepo') : t(lang, 'trackRepo')}</span>
                      </button>
                    );
                  })()
                )}
              </div>
            </div>
          </article>
        );
      })}

      {page < pages && (
        <div className="py-2 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--accent)',
            }}
          >
            {loadingMore
              ? t(lang, 'loadingText')
              : `${t(lang, 'loadNextPage')} (${items.length} / ${total})`}
          </button>
        </div>
      )}
    </div>
  );
};
