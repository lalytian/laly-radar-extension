import React from 'react';
import { Bell, Check, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { openExternalUrl } from '../../lib/format';
import type { ReminderItem, ReminderMode } from '../../lib/reminders';
import type { Lang } from '../../types/radar';
import { DateTimePicker } from '../DateTimePicker';

interface RemindersSectionProps {
  lang: Lang;
  reminders: ReminderItem[];
  dailyDoneSetToday: Set<string>;
  addFormOpen: boolean;
  newMode: ReminderMode;
  newTitle: string;
  newTime: string;
  newTargetDate: string;
  newNotifyDays: string;
  creatingReminder: boolean;
  onToggleAddForm: () => void;
  onChangeNewMode: (mode: ReminderMode) => void;
  onChangeNewTitle: (val: string) => void;
  onChangeNewTime: (val: string) => void;
  onChangeNewTargetDate: (val: string) => void;
  onChangeNewNotifyDays: (val: string) => void;
  onCreateReminder: () => void;
  onToggleDaily: (item: ReminderItem) => void;
  onDeleteReminder: (id: string) => void;
}

export const RemindersSection: React.FC<RemindersSectionProps> = ({
  lang,
  reminders,
  dailyDoneSetToday,
  addFormOpen,
  newMode,
  newTitle,
  newTime,
  newTargetDate,
  newNotifyDays,
  creatingReminder,
  onToggleAddForm,
  onChangeNewMode,
  onChangeNewTitle,
  onChangeNewTime,
  onChangeNewTargetDate,
  onChangeNewNotifyDays,
  onCreateReminder,
  onToggleDaily,
  onDeleteReminder,
}) => {
  return (
    <section
      data-testid="calendar-reminders-section"
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
          <Bell className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          {lang === 'zh' ? '日程与防遗忘提醒' : 'Schedules & Reminders'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="calendar-add-reminder-btn"
            onClick={onToggleAddForm}
            className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10px] font-semibold cursor-pointer"
            style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
          >
            <Plus className="h-3 w-3" />
            <span>{lang === 'zh' ? '新建提醒' : 'New'}</span>
          </button>
          <button
            type="button"
            onClick={() => openExternalUrl('https://lalyvip.com/#reminders')}
            title={lang === 'zh' ? '在门户打开完整日程中心' : 'Open full portal schedule'}
            className="inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[10px] cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <ExternalLink className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      {addFormOpen && (
        <div
          className="rounded-lg border p-2 space-y-1.5"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeNewMode('daily')}
              className="rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
              style={
                newMode === 'daily'
                  ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                  : { background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }
              }
            >
              {lang === 'zh' ? '🔁 每日定时' : 'Daily'}
            </button>
            <button
              type="button"
              onClick={() => onChangeNewMode('countdown')}
              className="rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
              style={
                newMode === 'countdown'
                  ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                  : { background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }
              }
            >
              {lang === 'zh' ? '⏳ 倒计时/保活' : 'Countdown'}
            </button>
          </div>
          <input
            type="text"
            data-testid="reminder-title-input"
            value={newTitle}
            onChange={(e) => onChangeNewTitle(e.target.value)}
            placeholder={lang === 'zh' ? '例如：Codex 领每日额度 / Oracle 保活' : 'Reminder title…'}
            className="w-full rounded border px-2 py-1 text-[11px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <div className="space-y-1.5">
            {newMode === 'daily' ? (
              <DateTimePicker
                lang={lang}
                mode="time"
                timeValue={newTime}
                onTimeChange={onChangeNewTime}
                testId="reminder-time-input"
              />
            ) : (
              <DateTimePicker
                lang={lang}
                mode="datetime"
                presets="reminder"
                dateValue={newTargetDate}
                timeValue={newTime}
                onDateChange={onChangeNewTargetDate}
                onTimeChange={onChangeNewTime}
                testId="reminder-datetime-picker"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {newMode === 'countdown' && (
                <label className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--muted)' }}>
                  <span>{lang === 'zh' ? '提前' : 'Lead'}</span>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    data-testid="reminder-notify-days-input"
                    value={newNotifyDays}
                    onChange={(e) => onChangeNewNotifyDays(e.target.value)}
                    className="w-11 rounded border px-1 py-0.5 text-[10.5px] tabular-nums"
                    style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <span>{lang === 'zh' ? '天提醒' : 'd before'}</span>
                </label>
              )}
              <button
                type="button"
                data-testid="reminder-submit-btn"
                disabled={!newTitle.trim() || creatingReminder}
                onClick={onCreateReminder}
                className="ml-auto rounded border px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45"
                style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
              >
                {lang === 'zh' ? '保存' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reminders.length === 0 ? (
        <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
          {lang === 'zh'
            ? '暂无自定义提醒；点击「+ 新建提醒」可配置每日打卡与保活倒计时。'
            : 'No reminders yet. Click New to schedule daily or countdown alerts.'}
        </p>
      ) : (
        <div className="space-y-1">
          {reminders.slice(0, 8).map((r) => {
            const isDone = r.mode === 'daily' && Boolean(r.doneToday || dailyDoneSetToday.has(r.id));
            return (
              <div
                key={r.id}
                data-testid={`reminder-item-${r.id}`}
                className="flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {r.mode === 'daily' ? (
                    <button
                      type="button"
                      onClick={() => onToggleDaily(r)}
                      aria-label="Toggle reminder done"
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer"
                      style={{
                        background: isDone ? '#285a40' : 'var(--paper)',
                        borderColor: isDone ? '#285a40' : 'var(--line)',
                        color: '#fffefa',
                      }}
                    >
                      {isDone && <Check className="h-2.5 w-2.5" />}
                    </button>
                  ) : (
                    <span className="text-[10px] shrink-0">⏳</span>
                  )}
                  <span
                    className={`truncate font-medium ${isDone ? 'line-through opacity-60' : ''}`}
                    style={{ color: 'var(--ink)' }}
                  >
                    {r.target}
                  </span>
                  <span className="shrink-0 text-[9.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
                    {r.mode === 'daily'
                      ? r.triggerTimeCst || '09:00'
                      : `${r.targetDate || ''} ${r.triggerTimeCst || '09:00'}${
                          r.notifyDaysBefore
                            ? lang === 'zh'
                              ? ` · 提前${r.notifyDaysBefore}天`
                              : ` · -${r.notifyDaysBefore}d`
                            : ''
                        }`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteReminder(r.id)}
                  aria-label="Delete reminder"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded cursor-pointer opacity-60 hover:opacity-100"
                  style={{ color: 'var(--muted)' }}
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
