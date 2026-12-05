import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Globe,
} from 'lucide-react';
import {
  AI_HOTSPOTS_PLUGIN_URL,
  AI_HOTSPOTS_WEB_URL,
  fetchAiHotspotDetail,
  getAiHotspotStatusMeta,
  type AiHotspotDetail,
  type AiHotspotItem,
  type AiHotspotSample,
  type AiHotspotTone,
} from '../adapters/aiHotspots';
import { formatRelativeTime, openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import { InlineCardTranslateBlock } from '../features/translate/CardTranslateControl';
import type { Lang } from '../types/radar';

export interface AiHotspotsViewProps {
  lang: Lang;
  items: AiHotspotItem[];
  totalItems: number;
  badgeCount: number;
  from304: boolean;
  includeDead: boolean;
  onToggleIncludeDead: () => void;
  initialExpandedIds?: number[];
}

interface DetailSlotState {
  loading: boolean;
  error: boolean;
  detail: AiHotspotDetail | null;
}

const TONE_STYLES: Record<AiHotspotTone, { bg: string; border: string; text: string }> = {
  accent: {
    bg: 'rgba(40, 90, 64, 0.12)',
    border: 'rgba(40, 90, 64, 0.34)',
    text: '#285a40',
  },
  blue: {
    bg: 'rgba(37, 99, 235, 0.11)',
    border: 'rgba(37, 99, 235, 0.32)',
    text: '#1d4ed8',
  },
  warn: {
    bg: 'rgba(180, 83, 9, 0.12)',
    border: 'rgba(180, 83, 9, 0.34)',
    text: '#b45309',
  },
  red: {
    bg: 'rgba(185, 28, 28, 0.11)',
    border: 'rgba(185, 28, 28, 0.34)',
    text: '#b91c1c',
  },
  muted: {
    bg: 'var(--soft)',
    border: 'var(--line)',
    text: 'var(--muted)',
  },
};

function statusBadgeClass(tone: AiHotspotTone): string {
  switch (tone) {
    case 'accent':
      return 'laly-badge laly-badge-accent';
    case 'blue':
      return 'laly-badge laly-badge-blue';
    case 'warn':
      return 'laly-badge laly-badge-warn';
    case 'red':
      return 'laly-badge laly-badge-danger';
    default:
      return 'laly-badge laly-badge-muted';
  }
}

export const AiHotspotsView: React.FC<AiHotspotsViewProps> = ({
  lang,
  items,
  totalItems,
  from304,
  includeDead,
  onToggleIncludeDead,
  initialExpandedIds = [],
}) => {
  const [copiedApi, setCopiedApi] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    for (const id of initialExpandedIds) {
      init[id] = true;
    }
    return init;
  });
  const [detailMap, setDetailMap] = useState<Record<number, DetailSlotState>>({});

  const handleCopyApi = async () => {
    try {
      await navigator.clipboard?.writeText?.(AI_HOTSPOTS_PLUGIN_URL);
      setCopiedApi(true);
      window.setTimeout(() => setCopiedApi(false), 1500);
    } catch {
      setCopiedApi(false);
    }
  };

  const handleToggleExpand = (item: AiHotspotItem) => {
    const nextOpen = !expandedIds[item.id];
    setExpandedIds((prev) => ({ ...prev, [item.id]: nextOpen }));
    if (!nextOpen) return;

    const existing = detailMap[item.id];
    if (existing?.detail || existing?.loading) return;

    setDetailMap((prev) => ({
      ...prev,
      [item.id]: { loading: true, error: false, detail: null },
    }));
    void fetchAiHotspotDetail(item.id, { lang })
      .then((detail) => {
        setDetailMap((prev) => ({
          ...prev,
          [item.id]: { loading: false, error: false, detail },
        }));
      })
      .catch(() => {
        setDetailMap((prev) => ({
          ...prev,
          [item.id]: { loading: false, error: true, detail: null },
        }));
      });
  };

  return (
    <div className="min-w-0">
      {/* Top utility bar */}
      <div
        className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[11px]"
        style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
            {items.length}/{totalItems} {t(lang, 'pageSummaryItems')}
          </span>
          {from304 && (
            <span
              data-testid="ai-hotspots-304-pill"
              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                background: TONE_STYLES.accent.bg,
                color: TONE_STYLES.accent.text,
              }}
            >
              {t(lang, 'aiHotspotsCached304')}
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <button
            type="button"
            data-testid="ai-hotspots-include-dead-toggle"
            onClick={onToggleIncludeDead}
            aria-pressed={includeDead}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors"
            style={
              includeDead
                ? {
                    background: 'var(--accent)',
                    borderColor: 'var(--accent)',
                    color: '#fff',
                  }
                : {
                    background: 'var(--paper)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }
            }
          >
            {includeDead ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span>{t(lang, 'aiHotspotsIncludeDead')}</span>
          </button>

          <button
            type="button"
            data-testid="ai-hotspots-copy-api"
            onClick={() => void handleCopyApi()}
            title={AI_HOTSPOTS_PLUGIN_URL}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-85"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: copiedApi ? TONE_STYLES.accent.text : 'var(--ink)',
            }}
          >
            {copiedApi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedApi ? t(lang, 'aiHotspotsCopied') : t(lang, 'aiHotspotsCopyApi')}</span>
          </button>

          <a
            href={AI_HOTSPOTS_WEB_URL}
            onClick={(e) => {
              e.preventDefault();
              openExternalUrl(AI_HOTSPOTS_WEB_URL);
            }}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium hover:opacity-85"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <Globe className="h-3 w-3" />
            <span>{t(lang, 'aiHotspotsOpenWeb')}</span>
          </a>
        </div>
      </div>

      {/* Hotspot list */}
      <div className="px-3 pt-2 pb-14 space-y-2">
        {items.length === 0 ? (
          <div
            className="rounded-xl border px-3 py-8 text-center text-[12px]"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--muted)',
            }}
          >
            {t(lang, 'aiHotspotsEmpty')}
          </div>
        ) : (
          items.map((item) => {
            const statusMeta = getAiHotspotStatusMeta(item.status, item.statusLabel, lang);
            const isExpanded = Boolean(expandedIds[item.id]);
            const detailSlot = detailMap[item.id];
            const detail = detailSlot?.detail ?? null;
            const timelineItems: AiHotspotSample[] = detail?.members ?? item.samples;
            const platformEntries = Object.entries(item.platformCounts).sort((a, b) => b[1] - a[1]);
            const timeStr = formatRelativeTime(item.lastSignalAt || item.updatedAt, lang);
            const hasDetails = Boolean(
              item.claimGuide ||
                item.verdict ||
                platformEntries.length > 0 ||
                item.mentions > 0 ||
                item.samples.length > 0
            );

            return (
              <article
                key={item.key || item.id}
                data-testid="ai-hotspot-card"
                data-hotspot-id={item.id}
                className={`min-w-0 overflow-hidden rounded-xl border p-2.5 transition-colors ${
                  item.status === 'expired_risk' ? 'opacity-65' : ''
                }`}
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                {/* Collapsible card header (mirrors RadarCardItem) */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    data-testid={`ai-hotspot-expand-${item.id}`}
                    aria-expanded={isExpanded}
                    onClick={() => handleToggleExpand(item)}
                    className="flex flex-1 min-w-0 items-start gap-1 text-left cursor-pointer group"
                  >
                    {isExpanded ? (
                      <ChevronDown
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                    ) : (
                      <ChevronRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--muted)' }}
                      />
                    )}
                    <span
                      className="text-[13px] font-semibold leading-snug break-words group-hover:underline"
                      style={{ color: 'var(--ink)' }}
                    >
                      {item.headline}
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                    <span
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums"
                      title={t(lang, 'aiHotspotsHotUnit')}
                      style={{ color: item.score >= 30 ? '#b45309' : 'var(--accent)' }}
                    >
                      <Flame className="h-3 w-3 shrink-0" />
                      {item.score.toFixed(1)}
                    </span>

                    {item.primaryUrl && (
                      <a
                        href={item.primaryUrl}
                        onClick={(e) => {
                          e.preventDefault();
                          openExternalUrl(item.primaryUrl);
                        }}
                        title={t(lang, 'aiHotspotsOpenSource')}
                        aria-label={t(lang, 'aiHotspotsOpenSource')}
                        className="inline-flex h-5 w-5 items-center justify-center rounded border opacity-75 hover:opacity-100"
                        style={{
                          borderColor: 'var(--line)',
                          background: 'var(--bg)',
                          color: 'var(--accent)',
                        }}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Compact metadata pill row */}
                <div className="mt-1.5 pl-4.5 min-w-0 flex flex-wrap items-center gap-1">
                  {timeStr && (
                    <span className="laly-badge laly-badge-muted tabular-nums">{timeStr}</span>
                  )}

                  <span
                    className="laly-badge font-semibold"
                    title={item.entity}
                    style={{
                      background: 'var(--bg)',
                      color: 'var(--ink)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <span className="min-w-0 truncate">{item.entity}</span>
                  </span>

                  <span className={statusBadgeClass(statusMeta.tone)}>{statusMeta.label}</span>

                  <span className="laly-badge laly-badge-muted tabular-nums">
                    {item.platforms} {t(lang, 'aiHotspotsPlatformsSuffix')} · {item.mentions}{' '}
                    {t(lang, 'aiHotspotsMentionsSuffix')}
                  </span>

                  {item.recent2h > 0 && (
                    <span className="laly-badge laly-badge-warn tabular-nums">
                      {t(lang, 'aiHotspotsRecent2h')} {item.recent2h}
                    </span>
                  )}
                </div>

                <div className="pl-4.5">
                  <InlineCardTranslateBlock
                    lang={lang}
                    fields={[
                      { id: 'headline', text: item.headline },
                      { id: 'claimGuide', text: item.claimGuide },
                    ]}
                    testId={`ai-hotspot-translate-${item.id}`}
                  />
                </div>

                {/* Expandable detail drawer (mirrors RadarCardItem expanded panel) */}
                {isExpanded && hasDetails && (
                  <div
                    className="mt-2 ml-4.5 rounded-lg border p-2.5 space-y-2"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                  >
                    {platformEntries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {platformEntries.map(([plat, cnt]) => (
                          <span
                            key={plat}
                            title={`${plat} · ${cnt}`}
                            className="laly-badge laly-badge-muted tabular-nums"
                          >
                            <span className="min-w-0 truncate">{plat}</span>
                            <span className="shrink-0">·{cnt}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {item.claimGuide && (
                      <div
                        className="rounded-lg border px-2 py-1.5 text-[11.5px] leading-relaxed break-words"
                        style={{
                          background: 'rgba(40, 90, 64, 0.05)',
                          borderColor: 'rgba(40, 90, 64, 0.2)',
                          color: 'var(--ink)',
                        }}
                      >
                        <span
                          className="mr-1.5 font-semibold"
                          style={{ color: TONE_STYLES.accent.text }}
                        >
                          {t(lang, 'aiHotspotsClaimGuide')}
                        </span>
                        <span>{item.claimGuide}</span>
                      </div>
                    )}

                    {item.verdict && (
                      <div
                        className="rounded-lg border px-2 py-1.5 text-[11.5px] leading-relaxed break-words"
                        style={{
                          background: 'var(--soft)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        <span className="mr-1.5 font-semibold" style={{ color: 'var(--muted)' }}>
                          {t(lang, 'aiHotspotsVerdict')}
                        </span>
                        <span>{item.verdict}</span>
                      </div>
                    )}

                    {(item.mentions > 0 || item.samples.length > 0) && (
                      <div
                        className="space-y-1.5 border-t pt-1.5"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                            {t(lang, 'aiHotspotsExpandTimeline')} ({item.mentions})
                          </span>
                          {detail && detail.expiredVotes > 0 && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                              style={{
                                background: TONE_STYLES.red.bg,
                                color: TONE_STYLES.red.text,
                              }}
                            >
                              {t(lang, 'aiHotspotsExpiredVotes')} · {detail.expiredVotes}
                            </span>
                          )}
                        </div>

                        {detailSlot?.loading && (
                          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                            {t(lang, 'aiHotspotsTimelineLoading')}
                          </div>
                        )}
                        {detailSlot?.error && (
                          <div className="text-[10.5px]" style={{ color: TONE_STYLES.warn.text }}>
                            {t(lang, 'aiHotspotsTimelineFallback')}
                          </div>
                        )}
                        {!detailSlot?.loading && timelineItems.length === 0 && (
                          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                            {t(lang, 'aiHotspotsTimelineEmpty')}
                          </div>
                        )}
                        {timelineItems.map((m, idx) => (
                          <div
                            key={`${m.signal_id}-${idx}`}
                            data-testid={`ai-hotspot-member-${item.id}`}
                            className="flex min-w-0 items-start gap-1.5 rounded-md border px-2 py-1 text-[11px]"
                            style={{
                              background: 'var(--paper)',
                              borderColor: 'var(--line)',
                            }}
                          >
                            <span
                              className="shrink-0 rounded px-1 py-0.2 text-[9.5px] font-semibold"
                              style={{
                                background: 'var(--soft)',
                                color: 'var(--muted)',
                              }}
                            >
                              {m.platform}
                              {m.tier ? `·${m.tier}` : ''}
                            </span>
                            {m.url ? (
                              <a
                                href={m.url}
                                onClick={(e) => {
                                  e.preventDefault();
                                  openExternalUrl(m.url);
                                }}
                                className="min-w-0 flex-1 break-words hover:underline"
                                style={{ color: 'var(--ink)' }}
                              >
                                {m.title}
                              </a>
                            ) : (
                              <span
                                className="min-w-0 flex-1 break-words"
                                style={{ color: 'var(--ink)' }}
                              >
                                {m.title}
                              </span>
                            )}
                            {m.created_at && (
                              <span
                                className="shrink-0 text-[10px] tabular-nums"
                                style={{ color: 'var(--muted)' }}
                              >
                                {formatRelativeTime(m.created_at, lang)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
