import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cloud,
  ExternalLink,
  Flame,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeClaimStreak,
  type ClaimBadgeTarget,
} from '../lib/claims';
import { openExternalUrl } from '../lib/format';
import { t, type UiKey } from '../lib/i18n';
import type { ClaimBadgeItem, ClaimLogItem, Lang } from '../types/radar';
import { VendorMedal } from './VendorMedal';

interface ClaimCalendarViewProps {
  lang: Lang;
  logs: ClaimLogItem[];
  badges: ClaimBadgeItem[];
  navIconByHost?: Map<string, string>;
  signedIn: boolean;
  syncing: boolean;
  cloudUnavailable: boolean;
  todayKey: string;
  onSyncCloud: () => void;
  onClose: () => void;
  onUnstamp: (claimKey: string, dateKey: string) => void;
  onTogglePermanent: (target: ClaimBadgeTarget, currentlyPermanent: boolean) => void;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function sourceTabLabel(lang: Lang, sourceTab: string): string {
  const map: Record<string, UiKey> = {
    deals: 'calendarSrcDeals',
    'ai-cn': 'calendarSrcAiCn',
    'ai-global': 'calendarSrcAiGlobal',
    'cloud-cn': 'calendarSrcCloudCn',
    'cloud-global': 'calendarSrcCloudGlobal',
  };
  return t(lang, map[sourceTab] ?? 'calendarSrcDefault');
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthKey: string, lang: Lang): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (lang === 'zh') return `${y}年${m}月`;
  const names = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${names[Math.max(0, Math.min(11, m - 1))]} ${y}`;
}

export const ClaimCalendarView: React.FC<ClaimCalendarViewProps> = ({
  lang,
  logs,
  badges,
  navIconByHost,
  signedIn,
  syncing,
  cloudUnavailable,
  todayKey,
  onSyncCloud,
  onClose,
  onUnstamp,
  onTogglePermanent,
}) => {
  const [viewMonth, setViewMonth] = useState<string>(() => todayKey.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const logsByDate = useMemo(() => {
    const map = new Map<string, ClaimLogItem[]>();
    for (const log of logs) {
      if (log.deleted_at) continue;
      const arr = map.get(log.claim_date);
      if (arr) arr.push(log);
      else map.set(log.claim_date, [log]);
    }
    return map;
  }, [logs]);

  const badgeByKey = useMemo(() => {
    const map = new Map<string, ClaimBadgeItem>();
    for (const b of badges) {
      if (!b.deleted_at) map.set(b.claim_key, b);
    }
    return map;
  }, [badges]);

  const permanentBadges = useMemo(
    () => badges.filter((b) => !b.deleted_at && b.badge_mode === 'permanent'),
    [badges]
  );

  const todayCount = logsByDate.get(todayKey)?.length ?? 0;
  const streakDays = useMemo(() => computeClaimStreak(logs, todayKey), [logs, todayKey]);
  const selectedLogs = logsByDate.get(selectedDate) ?? [];

  const calendarCells = useMemo(() => {
    const [y, m] = viewMonth.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const startOffset = firstDay.getDay();
    const totalDays = new Date(y, m, 0).getDate();
    const cells: Array<{ dateKey: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ dateKey: null, day: null });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const dateKey = `${viewMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ dateKey, day: d });
    }
    return cells;
  }, [viewMonth]);

  const weekdays = lang === 'zh' ? WEEKDAYS_ZH : WEEKDAYS_EN;
  const syncLabel = !signedIn
    ? t(lang, 'calendarCloudLocal')
    : cloudUnavailable
      ? t(lang, 'calendarCloudPending')
      : t(lang, 'calendarCloudSynced');

  return (
    <div className="flex flex-col h-full">
      <div
        className="shrink-0 border-b px-3 py-2 space-y-1.5"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <CalendarDays className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="truncate text-[13px] font-bold" style={{ color: 'var(--ink)' }}>
              {t(lang, 'calendarTitle')}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {signedIn && (
              <button
                type="button"
                disabled={syncing}
                onClick={onSyncCloud}
                className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? t(lang, 'calendarSyncing') : t(lang, 'calendarSyncBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title={t(lang, 'collapse')}
              aria-label={t(lang, 'collapse')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--muted)' }}>
          <span className="inline-flex items-center gap-1 truncate">
            <Cloud
              className="h-3 w-3 shrink-0"
              style={{ color: signedIn && !cloudUnavailable ? 'var(--accent)' : 'var(--muted)' }}
            />
            <span className="truncate">{syncLabel}</span>
          </span>
          <span className="truncate text-right opacity-85">{t(lang, 'calendarAutoHint')}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto radar-scroll p-3 space-y-3">
        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div
            className="rounded-lg border px-2.5 py-2 text-center"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'calendarTodayCount')}
            </div>
            <div className="mt-0.5 text-[16px] font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
              {todayCount}
            </div>
          </div>

          <div
            className="rounded-lg border px-2.5 py-2 text-center"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'calendarStreak')}
            </div>
            <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[16px] font-bold tabular-nums" style={{ color: '#c2410c' }}>
              <Flame className="h-3.5 w-3.5" />
              <span>
                {streakDays}
                {t(lang, 'calendarDaysUnit')}
              </span>
            </div>
          </div>

          <div
            className="rounded-lg border px-2.5 py-2 text-center"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          >
            <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'calendarPermanentCount')}
            </div>
            <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[16px] font-bold tabular-nums" style={{ color: '#b45309' }}>
              <Award className="h-3.5 w-3.5" />
              <span>{permanentBadges.length}</span>
            </div>
          </div>
        </div>

        {/* Permanent Badges Wall */}
        <section
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: '#b45309' }}>
              <Award className="h-3.5 w-3.5" />
              {t(lang, 'calendarPermanentSection')}
            </span>
            <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
              {permanentBadges.length}
            </span>
          </div>

          {permanentBadges.length === 0 ? (
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
              {t(lang, 'calendarPermanentEmpty')}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {permanentBadges.map((b) => {
                const displayName = b.vendor || b.title || b.claim_key;
                return (
                  <div
                    key={b.claim_key}
                    className="relative flex flex-col items-center rounded-xl border px-2 pt-2.5 pb-2 text-center transition-colors"
                    style={{
                      background: 'linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)',
                      borderColor: '#f59e0b',
                      color: '#92400e',
                    }}
                    title={b.title || displayName}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePermanent(
                          {
                            claim_key: b.claim_key,
                            source_tab: b.source_tab,
                            title: b.title,
                            vendor: b.vendor,
                            url: b.url,
                          },
                          true
                        );
                      }}
                      title={t(lang, 'badgeUnsetPermanentTitle')}
                      aria-label={t(lang, 'badgeUnsetPermanentTitle')}
                      className="absolute top-1 right-1 rounded p-0.5 opacity-65 hover:opacity-100 hover:bg-amber-200/70 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (b.url) openExternalUrl(b.url);
                      }}
                      className={`flex flex-col items-center gap-1.5 min-w-0 w-full ${
                        b.url ? 'cursor-pointer group' : 'cursor-default'
                      }`}
                    >
                      <VendorMedal
                        vendor={b.vendor}
                        title={b.title}
                        url={b.url}
                        navIconByHost={navIconByHost}
                        variant="permanent"
                        size="lg"
                      />
                      <span className="line-clamp-2 w-full text-[10.5px] font-bold leading-tight break-words group-hover:underline">
                        {displayName}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Monthly Calendar Heatmap */}
        <section
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
                title={t(lang, 'calendarMonthPrev')}
                aria-label={t(lang, 'calendarMonthPrev')}
                className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1.5 text-[12.5px] font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                {formatMonthHeading(viewMonth, lang)}
              </span>
              <button
                type="button"
                onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
                title={t(lang, 'calendarMonthNext')}
                aria-label={t(lang, 'calendarMonthNext')}
                className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setViewMonth(todayKey.slice(0, 7));
                setSelectedDate(todayKey);
              }}
              className="rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              {t(lang, 'calendarBackToday')}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdays.map((w) => (
              <div key={w} className="py-0.5 text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
                {w}
              </div>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell.dateKey || cell.day === null) {
                return <div key={`empty:${idx}`} className="h-11" />;
              }
              const dayLogs = logsByDate.get(cell.dateKey) ?? [];
              const count = dayLogs.length;
              const isSelected = cell.dateKey === selectedDate;
              const isToday = cell.dateKey === todayKey;

              let bg = 'var(--bg)';
              let fg = 'var(--ink)';
              if (count >= 6) {
                bg = '#285a40';
                fg = '#fffefa';
              } else if (count >= 3) {
                bg = '#bbf7d0';
                fg = '#14532d';
              } else if (count >= 1) {
                bg = '#dcfce7';
                fg = '#166534';
              }

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateKey!)}
                  className={`relative flex h-11 flex-col items-center justify-between py-1 rounded-md border text-[10.5px] tabular-nums transition-colors cursor-pointer ${
                    isSelected ? 'ring-1 ring-[#285a40]' : ''
                  }`}
                  style={{
                    background: bg,
                    color: fg,
                    borderColor: isSelected
                      ? '#285a40'
                      : isToday
                        ? 'var(--accent)'
                        : 'var(--line)',
                  }}
                >
                  <span className={`leading-none ${isToday ? 'font-bold underline' : 'font-medium'}`}>
                    {cell.day}
                  </span>
                  {count > 0 && (
                    <div className="flex items-center justify-center gap-0.5">
                      <VendorMedal
                        vendor={dayLogs[0].vendor}
                        title={dayLogs[0].title}
                        url={dayLogs[0].url}
                        navIconByHost={navIconByHost}
                        variant="plain"
                        size="xs"
                      />
                      {count > 1 && (
                        <span className="text-[9px] leading-none font-bold opacity-90">
                          +{count - 1}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Date Detail */}
        <section
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
              {selectedDate}
            </span>
            <span className="laly-badge laly-badge-accent tabular-nums">
              {selectedLogs.length}
            </span>
          </div>

          {selectedLogs.length === 0 ? (
            <p className="py-3 text-center text-[11.5px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'calendarSelectedDayEmpty')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {selectedLogs.map((log) => {
                const isPerm = badgeByKey.get(log.claim_key)?.badge_mode === 'permanent';
                return (
                  <div
                    key={`${log.claim_key}:${log.claim_date}`}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <VendorMedal
                          vendor={log.vendor}
                          title={log.title}
                          url={log.url}
                          navIconByHost={navIconByHost}
                          variant={isPerm ? 'permanent' : 'stamp'}
                          size="sm"
                        />
                        <span className="laly-badge laly-badge-muted shrink-0">
                          {sourceTabLabel(lang, log.source_tab)}
                        </span>
                        {log.url ? (
                          <button
                            type="button"
                            onClick={() => openExternalUrl(log.url)}
                            className="inline-flex min-w-0 items-center gap-1 text-left text-[11.5px] font-semibold hover:underline cursor-pointer"
                            style={{ color: 'var(--ink)' }}
                          >
                            <span className="truncate">{log.title || log.vendor || log.claim_key}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" style={{ color: 'var(--accent)' }} />
                          </button>
                        ) : (
                          <span className="truncate text-[11.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                            {log.title || log.vendor || log.claim_key}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onTogglePermanent(
                            {
                              claim_key: log.claim_key,
                              source_tab: log.source_tab,
                              title: log.title,
                              vendor: log.vendor,
                              url: log.url,
                            },
                            isPerm
                          )
                        }
                        title={
                          isPerm
                            ? t(lang, 'badgeUnsetPermanentTitle')
                            : t(lang, 'badgeSetPermanentTitle')
                        }
                        aria-label={t(lang, 'badgeSetPermanent')}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
                        style={{
                          background: isPerm ? '#fef3c7' : 'var(--paper)',
                          borderColor: isPerm ? '#f59e0b' : 'var(--line)',
                          color: isPerm ? '#b45309' : 'var(--muted)',
                        }}
                      >
                        <Award className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUnstamp(log.claim_key, log.claim_date)}
                        title={t(lang, 'calendarUndoStamp')}
                        aria-label={t(lang, 'calendarUndoStamp')}
                        className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10.5px] cursor-pointer hover:border-[var(--danger-fg)]"
                        style={{
                          background: 'var(--paper)',
                          borderColor: 'var(--line)',
                          color: 'var(--muted)',
                        }}
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                        <span>{t(lang, 'calendarUndoStamp')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
