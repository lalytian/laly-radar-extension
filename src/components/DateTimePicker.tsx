import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import type { Lang } from '../types/radar';

export type DateTimePickerMode = 'date' | 'time' | 'datetime';
export type DateTimePickerPresets = 'reminder' | 'billing' | 'none';

export interface DateTimePickerProps {
  lang: Lang;
  mode: DateTimePickerMode;
  dateValue?: string;
  timeValue?: string;
  onDateChange?: (nextDate: string) => void;
  onTimeChange?: (nextTime: string) => void;
  presets?: DateTimePickerPresets;
  testId?: string;
  ariaLabel?: string;
  compact?: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAYS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const QUICK_TIMES = ['08:00', '09:00', '12:00', '18:00', '21:00', '23:00'] as const;
const HOURS_LIST = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_LIST = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export function isValidIsoDateStr(raw?: string): raw is string {
  if (!raw || !ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getCstTodayIso(now: Date = new Date()): string {
  const cst = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return cst.toISOString().slice(0, 10);
}

export function getCurrentCstHHMM(now: Date = new Date()): string {
  const cst = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const h = String(cst.getUTCHours()).padStart(2, '0');
  const m = String(cst.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function shiftDateByDays(baseIso: string, days: number): string {
  const valid = isValidIsoDateStr(baseIso) ? baseIso : getCstTodayIso();
  const [y, m, d] = valid.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.trunc(days)));
  return dt.toISOString().slice(0, 10);
}

export function shiftDateByMonths(baseIso: string, months: number): string {
  const valid = isValidIsoDateStr(baseIso) ? baseIso : getCstTodayIso();
  const [y, m, d] = valid.split('-').map(Number);
  const zeroMonth = m - 1 + Math.trunc(months);
  const nextYear = y + Math.floor(zeroMonth / 12);
  const nextMonthIndex = ((zeroMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(nextYear, nextMonthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(nextYear, nextMonthIndex, Math.min(d, maxDay))).toISOString().slice(0, 10);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    return getCstTodayIso().slice(0, 7);
  }
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

export function buildMonthCalendarCells(
  monthKey: string
): Array<{ dateKey: string | null; day: number | null }> {
  const safeMonth = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : getCstTodayIso().slice(0, 7);
  const [y, m] = safeMonth.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: Array<{ dateKey: string | null; day: number | null }> = [];
  for (let i = 0; i < firstDay; i += 1) {
    cells.push({ dateKey: null, day: null });
  }
  for (let d = 1; d <= totalDays; d += 1) {
    cells.push({
      dateKey: `${safeMonth}-${String(d).padStart(2, '0')}`,
      day: d,
    });
  }
  return cells;
}

export function parseHHMM(raw?: string): { hour: string; minute: string } {
  const match = String(raw ?? '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return { hour: '09', minute: '00' };
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const min = Math.max(0, Math.min(59, Number(match[2])));
  return {
    hour: String(h).padStart(2, '0'),
    minute: String(min).padStart(2, '0'),
  };
}

function formatMonthLabel(monthKey: string, lang: Lang): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (lang === 'zh') return `${y}年${m}月`;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Math.max(0, Math.min(11, m - 1))]} ${y}`;
}

export const DateTimePicker: React.FC<DateTimePickerProps> = ({
  lang,
  mode,
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  presets = 'reminder',
  testId = 'datetime-picker',
  ariaLabel,
  compact = false,
}) => {
  const todayIso = useMemo(() => getCstTodayIso(), []);
  const activeDate = isValidIsoDateStr(dateValue) ? dateValue : todayIso;
  const { hour, minute } = useMemo(() => parseHHMM(timeValue), [timeValue]);
  const formattedTime = `${hour}:${minute}`;

  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<string>(() => activeDate.slice(0, 7));

  useEffect(() => {
    if (isValidIsoDateStr(dateValue)) {
      setViewMonth(dateValue.slice(0, 7));
    }
  }, [dateValue]);

  const cells = useMemo(() => buildMonthCalendarCells(viewMonth), [viewMonth]);
  const weekdays = lang === 'zh' ? WEEKDAYS_ZH : WEEKDAYS_EN;

  const triggerText =
    mode === 'date'
      ? activeDate
      : mode === 'time'
        ? formattedTime
        : `${activeDate} ${formattedTime}`;

  const handleSelectDate = (nextIso: string, autoClose = false) => {
    onDateChange?.(nextIso);
    setViewMonth(nextIso.slice(0, 7));
    if (autoClose && mode === 'date') {
      setOpen(false);
    }
  };

  const handleSelectTime = (nextH: string, nextM: string) => {
    onTimeChange?.(`${nextH}:${nextM}`);
  };

  const presetItems = useMemo(() => {
    if (presets === 'none') return [];
    if (presets === 'billing') {
      return [
        { label: lang === 'zh' ? '今天' : 'Today', iso: todayIso },
        { label: lang === 'zh' ? '+1月' : '+1mo', iso: shiftDateByMonths(todayIso, 1) },
        { label: lang === 'zh' ? '+3月' : '+3mo', iso: shiftDateByMonths(todayIso, 3) },
        { label: lang === 'zh' ? '+1年' : '+1yr', iso: shiftDateByMonths(todayIso, 12) },
      ];
    }
    return [
      { label: lang === 'zh' ? '今天' : 'Today', iso: todayIso },
      { label: lang === 'zh' ? '明天' : 'Tomorrow', iso: shiftDateByDays(todayIso, 1) },
      { label: lang === 'zh' ? '+3天' : '+3d', iso: shiftDateByDays(todayIso, 3) },
      { label: lang === 'zh' ? '+7天' : '+7d', iso: shiftDateByDays(todayIso, 7) },
      { label: lang === 'zh' ? '+30天' : '+30d', iso: shiftDateByDays(todayIso, 30) },
    ];
  }, [presets, lang, todayIso]);

  return (
    <div className={compact ? 'inline-block max-w-full' : 'w-full min-w-0'}>
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel || triggerText}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center justify-between gap-1.5 rounded border font-medium tabular-nums cursor-pointer transition-colors hover:border-[var(--accent)] ${
          compact ? 'h-6 px-1.5 text-[10.5px]' : 'w-full px-2 py-1 text-[11px]'
        }`}
        style={{
          background: 'var(--bg)',
          borderColor: open ? 'var(--accent)' : 'var(--line)',
          color: 'var(--ink)',
        }}
      >
        <span className="inline-flex items-center gap-1 min-w-0 truncate">
          {mode === 'time' ? (
            <Clock className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
          ) : (
            <CalendarDays className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
          )}
          <span className="truncate">{triggerText}</span>
        </span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--muted)' }}
        />
      </button>

      {open && (
        <div
          data-testid={`${testId}-panel`}
          className="mt-1.5 w-full min-w-[216px] rounded-lg border p-2 space-y-2"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--accent)',
          }}
        >
          {(mode === 'date' || mode === 'datetime') && (
            <div className="space-y-1.5">
              {presetItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {presetItems.map((p) => {
                    const selected = activeDate === p.iso;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        data-testid={`${testId}-preset-${p.label}`}
                        onClick={() => handleSelectDate(p.iso, true)}
                        className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                        style={
                          selected
                            ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                            : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }
                        }
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
                  aria-label="Prev month"
                  className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                  {formatMonthLabel(viewMonth, lang)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectDate(todayIso, false)}
                    className="rounded border px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                  >
                    {lang === 'zh' ? '今天' : 'Today'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
                    aria-label="Next month"
                    className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-0.5 text-center">
                {weekdays.map((w, idx) => (
                  <div
                    key={`${w}:${idx}`}
                    className="text-[9.5px] font-semibold py-0.5"
                    style={{ color: 'var(--muted)' }}
                  >
                    {w}
                  </div>
                ))}
                {cells.map((cell, idx) => {
                  if (!cell.dateKey || cell.day === null) {
                    return <div key={`e:${idx}`} className="h-6" />;
                  }
                  const isSel = cell.dateKey === activeDate;
                  const isToday = cell.dateKey === todayIso;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      data-testid={`${testId}-day-${cell.dateKey}`}
                      onClick={() => handleSelectDate(cell.dateKey!, true)}
                      className="h-6 rounded text-[10.5px] tabular-nums cursor-pointer transition-colors"
                      style={{
                        background: isSel ? '#285a40' : 'var(--bg)',
                        color: isSel ? '#fffefa' : 'var(--ink)',
                        border: isToday && !isSel ? '1px solid var(--accent)' : '1px solid transparent',
                        fontWeight: isSel || isToday ? 700 : 500,
                      }}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(mode === 'time' || mode === 'datetime') && (
            <div
              className={`space-y-1.5 ${
                mode === 'datetime' ? 'border-t pt-2' : ''
              }`}
              style={{ borderColor: 'var(--line)' }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>
                  <Clock className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                  <span>{lang === 'zh' ? '触发时刻 (北京时间)' : 'Time (CST)'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onTimeChange?.(getCurrentCstHHMM())}
                  className="rounded border px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                >
                  {lang === 'zh' ? '此刻' : 'Now'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {QUICK_TIMES.map((presetT) => {
                  const selected = formattedTime === presetT;
                  return (
                    <button
                      key={presetT}
                      type="button"
                      onClick={() => onTimeChange?.(presetT)}
                      className="rounded border px-1.5 py-0.5 text-[10px] tabular-nums cursor-pointer"
                      style={
                        selected
                          ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                          : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }
                      }
                    >
                      {presetT}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <select
                    data-testid={`${testId}-hour`}
                    aria-label={lang === 'zh' ? '小时' : 'Hour'}
                    value={hour}
                    onChange={(e) => handleSelectTime(e.target.value, minute)}
                    className="h-6 rounded border px-1.5 text-[11px] font-semibold tabular-nums cursor-pointer"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    {HOURS_LIST.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <span className="font-bold text-[11px]" style={{ color: 'var(--muted)' }}>
                    :
                  </span>
                  <select
                    data-testid={`${testId}-minute`}
                    aria-label={lang === 'zh' ? '分钟' : 'Minute'}
                    value={minute}
                    onChange={(e) => handleSelectTime(hour, e.target.value)}
                    className="h-6 rounded border px-1.5 text-[11px] font-semibold tabular-nums cursor-pointer"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    {MINUTES_LIST.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  data-testid={`${testId}-done`}
                  onClick={() => setOpen(false)}
                  className="rounded border px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                  style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
                >
                  {lang === 'zh' ? '确定' : 'Done'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
