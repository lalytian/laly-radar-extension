import React from 'react';
import { Award, ExternalLink, Flame, Trash2, X } from 'lucide-react';
import type { ClaimBadgeTarget } from '../../lib/claims';
import { openExternalUrl } from '../../lib/format';
import { t, type UiKey } from '../../lib/i18n';
import type { ReminderCalendarResponse } from '../../lib/reminders';
import type { ClaimBadgeItem, ClaimLogItem, Lang } from '../../types/radar';
import { VendorMedal } from '../VendorMedal';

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

interface ClaimSummaryAndBadgesProps {
  lang: Lang;
  todayCount: number;
  streakDays: number;
  permanentBadges: ClaimBadgeItem[];
  navIconByHost?: Map<string, string>;
  onTogglePermanent: (target: ClaimBadgeTarget, currentlyPermanent: boolean) => void;
}

export const ClaimSummaryAndBadges: React.FC<ClaimSummaryAndBadgesProps> = ({
  lang,
  todayCount,
  streakDays,
  permanentBadges,
  navIconByHost,
  onTogglePermanent,
}) => {
  return (
    <>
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
    </>
  );
};

interface ClaimSelectedDaySectionProps {
  lang: Lang;
  selectedDate: string;
  selectedLogs: ClaimLogItem[];
  badgeByKey: Map<string, ClaimBadgeItem>;
  navIconByHost?: Map<string, string>;
  calendarAgg: ReminderCalendarResponse | null;
  localSubDueMap: Map<string, Array<{ name: string; amount?: string }>>;
  localSubNotifyMap: Map<string, Array<{ name: string }>>;
  onOpenSubscriptions?: (day?: string) => void;
  onTogglePermanent: (target: ClaimBadgeTarget, currentlyPermanent: boolean) => void;
  onUnstamp: (claimKey: string, dateKey: string) => void;
}

export const ClaimSelectedDaySection: React.FC<ClaimSelectedDaySectionProps> = ({
  lang,
  selectedDate,
  selectedLogs,
  badgeByKey,
  navIconByHost,
  calendarAgg,
  localSubDueMap,
  localSubNotifyMap,
  onOpenSubscriptions,
  onTogglePermanent,
  onUnstamp,
}) => {
  const sum = calendarAgg?.days?.[selectedDate];
  const dueItems = [
    ...(sum?.subscriptionDue ?? []),
    ...(localSubDueMap.get(selectedDate) ?? []).filter(
      (x) => !(sum?.subscriptionDue ?? []).some((s) => s.name === x.name)
    ),
  ];
  const notifyItems = [
    ...(sum?.subscriptionNotify ?? []),
    ...(localSubNotifyMap.get(selectedDate) ?? []).filter(
      (x) => !(sum?.subscriptionNotify ?? []).some((s) => s.name === x.name)
    ),
  ];

  return (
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

      {(dueItems.length > 0 || notifyItems.length > 0) && (
        <div className="space-y-1">
          {dueItems.map((sub, i) => (
            <button
              key={`due:${i}:${sub.name}`}
              type="button"
              data-testid="calendar-sub-item"
              onClick={() => onOpenSubscriptions?.(selectedDate)}
              className="w-full flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                <span className="truncate font-semibold" style={{ color: 'var(--ink)' }}>
                  {sub.name}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                {sub.amount || (lang === 'zh' ? '今日扣款' : 'Billing')}
              </span>
            </button>
          ))}
          {notifyItems.map((sub, i) => (
            <button
              key={`notify:${i}:${sub.name}`}
              type="button"
              data-testid="calendar-sub-item"
              onClick={() => onOpenSubscriptions?.(selectedDate)}
              className="w-full flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 rounded-full bg-purple-500 shrink-0" />
                <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
                  {sub.name}
                </span>
              </span>
              <span className="shrink-0 text-[10px]" style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '即将扣款预警' : 'Sub alert'}
              </span>
            </button>
          ))}
        </div>
      )}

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
  );
};
