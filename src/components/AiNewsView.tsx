import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flag,
  Flame,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  AI_NEWS_EVENTS_API,
  AI_NEWS_PORTAL_URL,
  fetchAiNewsEvents,
  fetchAiNewsFeed,
  fetchEventFollows,
  toggleEventFollow,
  type AiNewsEvent,
  type AiNewsSignal,
} from '../adapters/aiNews';
import { formatRelativeTime, normalizeSearch, openExternalUrl } from '../lib/format';
import { InlineCardTranslateBlock } from '../features/translate/CardTranslateControl';
import type { Lang } from '../types/radar';
import type { QuickActionTarget } from './CardQuickActionModal';

interface AiNewsViewProps {
  lang: Lang;
  signedIn: boolean;
  getAccessToken?: () => Promise<string | undefined>;
  favoritedKeys?: Set<string>;
  onToggleFavoriteEvent?: (ev: {
    favKey: string;
    title: string;
    url?: string;
    summary?: string;
  }) => void;
  onQuickRemind?: (target: QuickActionTarget) => void;
  onQuickReport?: (target: QuickActionTarget) => void;
}

export const AiNewsView: React.FC<AiNewsViewProps> = ({
  lang,
  signedIn,
  getAccessToken,
  favoritedKeys,
  onToggleFavoriteEvent,
  onQuickRemind,
  onQuickReport,
}) => {
  const [subMode, setSubMode] = useState<'events' | 'feed'>('events');
  const [events, setEvents] = useState<AiNewsEvent[]>([]);
  const [signals, setSignals] = useState<AiNewsSignal[]>([]);
  const [followedSet, setFollowedSet] = useState<Set<string>>(() => new Set());
  const [expandedMilestones, setExpandedMilestones] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [pendingApi, setPendingApi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedFeedQuery, setDebouncedFeedQuery] = useState('');
  const getAccessTokenRef = useRef(getAccessToken);
  getAccessTokenRef.current = getAccessToken;
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (subMode !== 'feed') {
      setDebouncedFeedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedFeedQuery(query.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [subMode, query]);

  const loadAll = useCallback(
    async (force = false) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      setErrorMsg(null);
      setPendingApi(false);
      const tokenGetter = getAccessTokenRef.current;
      const token = signedIn && tokenGetter ? await tokenGetter() : undefined;

      const [eventsRes, feedRes, followsRes] = await Promise.all([
        fetchAiNewsEvents({ window: '48h', limit: 20, force }),
        subMode === 'feed'
          ? fetchAiNewsFeed({ q: debouncedFeedQuery || undefined, page: 1, pageSize: 20 })
          : Promise.resolve<{
              items: AiNewsSignal[];
              total: number;
              pending: boolean;
              error?: string;
            }>({ items: [], total: 0, pending: false }),
        fetchEventFollows(token),
      ]);

      if (seq !== reqSeqRef.current) return;
      setFollowedSet(new Set(followsRes.ids));
      if (subMode === 'events') {
        setEvents(eventsRes.items);
        setPendingApi(eventsRes.pending);
        if (eventsRes.error) setErrorMsg(eventsRes.error);
      } else {
        setSignals(feedRes.items);
        setPendingApi(feedRes.pending);
        if (feedRes.error) setErrorMsg(feedRes.error);
      }
      setLoading(false);
    },
    [signedIn, subMode, debouncedFeedQuery]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const filteredEvents = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return events;
    return events.filter((ev) =>
      normalizeSearch(
        `${ev.title} ${ev.catLabel} ${ev.aiSummary ?? ''} ${ev.latestProgress ?? ''}`
      ).includes(q)
    );
  }, [events, query]);

  const filteredSignals = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return signals;
    return signals.filter((s) =>
      normalizeSearch(`${s.title} ${s.catLabel} ${s.sourceName} ${s.summary ?? ''}`).includes(q)
    );
  }, [signals, query]);

  const handleToggleFollow = async (eventId: string) => {
    const currently = followedSet.has(eventId);
    const tokenGetter = getAccessTokenRef.current;
    const token = signedIn && tokenGetter ? await tokenGetter() : undefined;
    const res = await toggleEventFollow(eventId, currently, token);
    setFollowedSet(new Set(res.ids));
  };

  const hasLoadedItems = subMode === 'events' ? events.length > 0 : signals.length > 0;

  return (
    <div data-testid="ai-news-view" className="p-3 space-y-2.5">
      <div
        className="rounded-lg border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[12.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? 'AI 热点事件与实时信号流' : 'AI News Events & Live Feed'}
            </h2>
            <p className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
              {lang === 'zh'
                ? '48h 多源聚类事件榜 · 一键追更推送新节点'
                : '48h multi-source event clustering & follow alerts'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openExternalUrl(AI_NEWS_PORTAL_URL)}
              className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <span>{lang === 'zh' ? '晨报/剖析' : 'Portal'}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
            <button
              type="button"
              data-testid="ai-news-refresh-btn"
              onClick={() => void loadAll(true)}
              disabled={loading}
              className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>{lang === 'zh' ? '刷新' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="ai-news-mode-events"
            onClick={() => setSubMode('events')}
            className="rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
            style={
              subMode === 'events'
                ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
            }
          >
            {lang === 'zh' ? '热点事件榜' : 'Events'}
          </button>
          <button
            type="button"
            data-testid="ai-news-mode-feed"
            onClick={() => setSubMode('feed')}
            className="rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
            style={
              subMode === 'feed'
                ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
            }
          >
            {lang === 'zh' ? '实时信号流' : 'Live Feed'}
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'zh' ? '筛选 AI 事件、模型或摘要…' : 'Filter AI news…'}
            className="w-full rounded-md border py-1 pr-2 pl-7 text-[11px] outline-none focus:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>
      </div>

      {loading && !hasLoadedItems ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '正在加载 AI 热点追踪流…' : 'Loading AI news…'}
        </div>
      ) : (pendingApi || errorMsg) && !hasLoadedItems ? (
        <div
          data-testid="ai-news-pending-state"
          className="rounded-lg border p-3.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <div className="space-y-1 text-[11.5px]">
              <div className="font-bold" style={{ color: 'var(--ink)' }}>
                {lang === 'zh' ? 'Unit 2 AI 热点接口接入中' : 'AI News API pending'}
              </div>
              <p style={{ color: 'var(--muted)' }}>
                {lang === 'zh'
                  ? '插件已按 spec-v2 Unit 2 契约接入事件榜、实时信号流与个人追更同步，服务端上线后自动点亮。'
                  : 'Events, live feed, and follow sync are ready for Unit 2 deployment.'}
              </p>
            </div>
          </div>
          <div
            className="rounded border px-2.5 py-1.5 font-mono text-[10px] break-all"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            GET {AI_NEWS_EVENTS_API}
          </div>
        </div>
      ) : subMode === 'events' ? (
        filteredEvents.length === 0 ? (
          <div
            className="rounded-lg border p-4 text-center text-[11.5px]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            {lang === 'zh' ? '暂无匹配的 AI 热点事件' : 'No matching AI news events'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEvents.map((ev) => {
              const following = followedSet.has(ev.id);
              const favKey = `event:${ev.id}`;
              const favorited = Boolean(favoritedKeys?.has(favKey));
              const openMilestones = Boolean(expandedMilestones[ev.id]);

              return (
                <article
                  key={ev.id}
                  data-testid={`ai-news-event-${ev.id}`}
                  className="rounded-lg border p-2.5 space-y-1.5"
                  style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0 text-[9.5px] font-bold tabular-nums"
                          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                        >
                          <Flame className="h-2.5 w-2.5" />
                          {ev.heat}
                        </span>
                        <span
                          className="rounded border px-1 py-0 text-[9.5px]"
                          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                        >
                          {ev.catLabel}
                        </span>
                        {ev.sourceCount > 0 && (
                          <span className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
                            {ev.sourceCount} 源
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-[12.5px] font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                        {ev.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      data-testid={`ai-news-follow-${ev.id}`}
                      onClick={() => void handleToggleFollow(ev.id)}
                      className="shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                      style={
                        following
                          ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                          : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }
                      }
                    >
                      {following ? (lang === 'zh' ? '★ 追更中' : '★ Following') : lang === 'zh' ? '☆ 追更' : '☆ Follow'}
                    </button>
                  </div>

                  {ev.aiSummary && (
                    <p className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
                      {ev.aiSummary}
                    </p>
                  )}
                  <InlineCardTranslateBlock
                    lang={lang}
                    fields={[
                      { id: 'title', text: ev.title },
                      { id: 'summary', text: ev.aiSummary },
                    ]}
                    testId={`ai-news-event-translate-${ev.id}`}
                  />
                  {ev.latestProgress && (
                    <div
                      className="rounded border px-2 py-1 text-[10.5px]"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    >
                      <strong>{lang === 'zh' ? '最新动态：' : 'Latest: '}</strong>
                      {ev.latestProgress}
                    </div>
                  )}

                  {ev.milestones.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMilestones((prev) => ({ ...prev, [ev.id]: !prev[ev.id] }))
                        }
                        className="inline-flex items-center gap-1 text-[10px] font-medium cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        {openMilestones ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        <span>
                          {lang === 'zh'
                            ? `演进时间线 (${ev.milestones.length})`
                            : `Milestones (${ev.milestones.length})`}
                        </span>
                      </button>
                      {openMilestones && (
                        <div className="mt-1 space-y-1 pl-2 border-l" style={{ borderColor: 'var(--line)' }}>
                          {ev.milestones.map((m, i) => (
                            <div key={i} className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                              <span className="font-mono text-[9.5px]">{m.time}</span> · {m.summary}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-1 pt-0.5">
                    {onQuickRemind && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickRemind({
                            id: ev.id,
                            title: ev.title,
                            url: ev.url,
                            sourceModule: 'ai_news',
                          })
                        }
                        title={lang === 'zh' ? '设进展提醒' : 'Remind'}
                        className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                      >
                        <Bell className="h-3 w-3" />
                      </button>
                    )}
                    {onQuickReport && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickReport({
                            id: ev.id,
                            title: ev.title,
                            url: ev.url,
                            sourceModule: 'ai_news',
                            targetType: 'event',
                          })
                        }
                        title={lang === 'zh' ? '纠错 / 反馈' : 'Report'}
                        className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                      >
                        <Flag className="h-3 w-3" />
                      </button>
                    )}
                    {onToggleFavoriteEvent && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFavoriteEvent({
                            favKey,
                            title: ev.title,
                            url: ev.url || AI_NEWS_PORTAL_URL,
                            summary: ev.aiSummary,
                          })
                        }
                        title={lang === 'zh' ? '收藏事件' : 'Favorite event'}
                        className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                        style={{
                          background: favorited ? 'var(--soft)' : 'var(--bg)',
                          borderColor: favorited ? 'var(--accent)' : 'var(--line)',
                          color: favorited ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        <Star className={`h-3 w-3 ${favorited ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    {ev.url && (
                      <button
                        type="button"
                        onClick={() => openExternalUrl(ev.url!)}
                        className="inline-flex h-5 items-center gap-0.5 rounded border px-1.5 text-[10px] cursor-pointer"
                        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredSignals.length === 0 ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '暂无实时信号' : 'No signals'}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredSignals.map((sig) => (
            <article
              key={sig.id}
              className="rounded-lg border p-2.5 space-y-1"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--muted)' }}>
                <span className="truncate">
                  {sig.sourceName} · {sig.catLabel}
                </span>
                <span
                  className="shrink-0 rounded px-1.5 py-0 font-bold tabular-nums"
                  style={
                    sig.aiScore >= 88
                      ? { background: '#285a40', color: '#fffefa' }
                      : { background: 'var(--soft)', color: 'var(--accent)' }
                  }
                >
                  AI {sig.aiScore}
                </span>
              </div>
              <button
                type="button"
                onClick={() => sig.url && openExternalUrl(sig.url)}
                className="text-left text-[12px] font-semibold leading-snug hover:underline cursor-pointer"
                style={{ color: 'var(--ink)' }}
              >
                {sig.title}
              </button>
              {sig.summary && (
                <p className="text-[10.5px] leading-snug" style={{ color: 'var(--muted)' }}>
                  {sig.summary}
                </p>
              )}
              <InlineCardTranslateBlock
                lang={lang}
                fields={[
                  { id: 'title', text: sig.title },
                  { id: 'summary', text: sig.summary },
                ]}
                testId={`ai-news-signal-translate-${sig.id}`}
              />
              {sig.publishedAt && (
                <div className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
                  {formatRelativeTime(sig.publishedAt, lang)}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
