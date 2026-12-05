import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReminderCalendarResponse, ReminderItem } from '../../lib/reminders';
import { t } from '../../lib/i18n';
import type { ClaimLogItem, Lang } from '../../types/radar';
import { VendorMedal } from '../VendorMedal';

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthHeading(monthKey: string, lang: Lang): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (lang === 'zh') return `${y}年${m}月`;
  const names = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${names[Math.max(0, Math.min(11, m - 1))]} ${y}`;
}

interface CalendarMonthGridProps {
  lang: Lang;
  viewMonth: string;
  selectedDate: string;
  todayKey: string;
  calendarCells: Array<{ dateKey: string | null; day: number | null }>;
  logsByDate: Map<string, ClaimLogItem[]>;
  navIconByHost?: Map<string, string>;
  calendarAgg: ReminderCalendarResponse | null;
  dailyRemindersCount: number;
  countdownsByDate: Map<string, ReminderItem[]>;
  localSubDueMap: Map<string, Array<{ name: string; amount?: string }>>;
  localSubNotifyMap: Map<string, Array<{ name: string }>>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onBackToday: () => void;
  onSelectDate: (dateKey: string) => void;
}

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  lang,
  viewMonth,
  selectedDate,
  todayKey,
  calendarCells,
  logsByDate,
  navIconByHost,
  calendarAgg,
  dailyRemindersCount,
  countdownsByDate,
  localSubDueMap,
  localSubNotifyMap,
  onPrevMonth,
  onNextMonth,
  onBackToday,
  onSelectDate,
}) => {
  const weekdays = lang === 'zh' ? WEEKDAYS_ZH : WEEKDAYS_EN;

  return (
    <section
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevMonth}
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
            onClick={onNextMonth}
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
          onClick={onBackToday}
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

          const daySummary = calendarAgg?.days?.[cell.dateKey];
          const hasDailyMark = dailyRemindersCount > 0 || (daySummary?.dailyCount ?? 0) > 0;
          const hasSubDue =
            (daySummary?.subscriptionDue?.length ?? 0) > 0 ||
            (localSubDueMap.get(cell.dateKey)?.length ?? 0) > 0;
          const hasSubNotify =
            (daySummary?.subscriptionNotify?.length ?? 0) > 0 ||
            (localSubNotifyMap.get(cell.dateKey)?.length ?? 0) > 0;
          const hasCountdown =
            (countdownsByDate.get(cell.dateKey)?.length ?? 0) > 0 ||
            (daySummary?.countdowns?.length ?? 0) > 0;

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => onSelectDate(cell.dateKey!)}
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
              {(hasCountdown || hasSubDue || hasSubNotify || hasDailyMark) && (
                <div className="flex items-center justify-center gap-0.5">
                  {hasDailyMark && <span className="h-1 w-1 rounded-full bg-emerald-500" />}
                  {hasSubNotify && <span className="h-1 w-1 rounded-full bg-purple-500" />}
                  {hasSubDue && <span className="h-1 w-1 rounded-full bg-blue-500" />}
                  {hasCountdown && <span className="h-1 w-1 rounded-full bg-amber-500" />}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 text-[9.5px]" style={{ color: 'var(--muted)' }}>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {lang === 'zh' ? '每日提醒' : 'Daily'}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
          {lang === 'zh' ? '订阅预警' : 'Sub Alert'}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          {lang === 'zh' ? '扣款日' : 'Billing'}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {lang === 'zh' ? '保活倒计时' : 'Keepalive'}
        </span>
      </div>
    </section>
  );
};
