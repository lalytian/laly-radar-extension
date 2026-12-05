import React, { useState } from 'react';
import { Bell, Flag, X } from 'lucide-react';
import { createReminder, type ReminderMode } from '../lib/reminders';
import { submitInvalidReport } from '../lib/tickets';
import type { Lang } from '../types/radar';
import { DateTimePicker } from './DateTimePicker';

export interface QuickActionTarget {
  id: string;
  title: string;
  url?: string;
  sourceModule?: string;
  targetType?: string;
}

interface CardQuickActionModalProps {
  lang: Lang;
  mode: 'reminder' | 'report';
  target: QuickActionTarget;
  signedIn: boolean;
  getAccessToken?: () => Promise<string | undefined>;
  todayKey: string;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export const CardQuickActionModal: React.FC<CardQuickActionModalProps> = ({
  lang,
  mode,
  target,
  signedIn,
  getAccessToken,
  todayKey,
  onClose,
  onSuccess,
}) => {
  const [remMode, setRemMode] = useState<ReminderMode>('daily');
  const [title, setTitle] = useState(target.title);
  const [triggerTime, setTriggerTime] = useState('09:00');
  const [targetDate, setTargetDate] = useState(todayKey);
  const [notifyDays, setNotifyDays] = useState('0');
  const [reportKind, setReportKind] = useState('报失效');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const token = signedIn && getAccessToken ? await getAccessToken() : undefined;
      if (mode === 'reminder') {
        const clean = title.trim() || target.title;
        const leadDays =
          remMode === 'countdown'
            ? Math.max(0, Math.min(365, Math.floor(Number(notifyDays) || 0)))
            : 0;
        const res = await createReminder(
          {
            mode: remMode,
            target: clean,
            sourceModule: target.sourceModule ?? 'extension_card',
            triggerTimeCst: triggerTime || '09:00',
            targetDate: remMode === 'countdown' ? targetDate : undefined,
            notifyDaysBefore: leadDays,
            channels: ['web', 'extension'],
            note: note.trim() || undefined,
          },
          token
        );
        const msg =
          lang === 'zh'
            ? res.syncedCloud
              ? '已创建云端提醒，可在日历中查看'
              : '已保存本地提醒（登录后可同步云端）'
            : res.syncedCloud
              ? 'Cloud reminder saved'
              : 'Local reminder saved';
        setFeedback({ ok: true, msg });
        onSuccess?.(msg);
        window.setTimeout(onClose, 650);
      } else {
        if (!token) {
          setFeedback({
            ok: false,
            msg:
              lang === 'zh'
                ? '报失效与工单仅限登录用户提交，请先在右上角账号中心登录'
                : 'Sign-in required to submit invalid reports',
          });
          return;
        }
        const res = await submitInvalidReport(
          {
            kind: reportKind,
            title: `${reportKind}：${title.trim() || target.title}`,
            description:
              note.trim() || `对象 ${target.title} (${target.url || target.id}) 存在异常/失效`,
            targetType: target.targetType ?? target.sourceModule ?? 'deal',
            targetId: target.id,
            targetUrl: target.url,
          },
          token
        );
        if (res.ok) {
          const msg =
            lang === 'zh'
              ? `工单提交成功${res.ticketId ? ` (#${res.ticketId})` : ''}`
              : 'Report submitted';
          setFeedback({ ok: true, msg });
          onSuccess?.(msg);
          window.setTimeout(onClose, 700);
        } else {
          setFeedback({
            ok: false,
            msg:
              res.reason === 'auth_required'
                ? lang === 'zh'
                  ? '登录态无效或已过期，请重新登录'
                  : 'Sign-in required'
                : lang === 'zh'
                  ? '提交失败，请稍后重试'
                  : 'Submit failed',
          });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="card-quick-action-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[330px] rounded-xl border p-3 shadow-xl space-y-2.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {mode === 'reminder' ? (
              <Bell className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            ) : (
              <Flag className="h-4 w-4 shrink-0" style={{ color: 'var(--warn-fg)' }} />
            )}
            <h3 className="truncate text-[12.5px] font-bold">
              {mode === 'reminder'
                ? lang === 'zh'
                  ? '设定卡片提醒'
                  : 'Schedule Reminder'
                : lang === 'zh'
                  ? '快捷报失效 / 纠错'
                  : 'Report Issue'}
            </h3>
          </div>
          <button
            type="button"
            data-testid="quick-modal-close-btn"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <label className="block text-[10.5px] font-medium" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '关联条目' : 'Target'}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded border px-2 py-1 text-[11px] outline-none"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>

        {mode === 'reminder' ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRemMode('daily')}
                  className="rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
                  style={
                    remMode === 'daily'
                      ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                      : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                  }
                >
                  {lang === 'zh' ? '🔁 每日定时' : 'Daily'}
                </button>
                <button
                  type="button"
                  onClick={() => setRemMode('countdown')}
                  className="rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
                  style={
                    remMode === 'countdown'
                      ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                      : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                  }
                >
                  {lang === 'zh' ? '⏳ 倒计时/保活' : 'Countdown'}
                </button>
              </div>
              {remMode === 'daily' ? (
                <DateTimePicker
                  lang={lang}
                  mode="time"
                  timeValue={triggerTime}
                  onTimeChange={setTriggerTime}
                  testId="quick-modal-time-input"
                />
              ) : (
                <div className="space-y-1.5">
                  <DateTimePicker
                    lang={lang}
                    mode="datetime"
                    presets="reminder"
                    dateValue={targetDate}
                    timeValue={triggerTime}
                    onDateChange={setTargetDate}
                    onTimeChange={setTriggerTime}
                    testId="quick-modal-datetime-picker"
                  />
                  <label className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--muted)' }}>
                    <span>{lang === 'zh' ? '提前' : 'Lead'}</span>
                    <input
                      type="number"
                      min="0"
                      max="365"
                      data-testid="quick-modal-notify-days-input"
                      value={notifyDays}
                      onChange={(e) => setNotifyDays(e.target.value)}
                      className="w-11 rounded border px-1 py-0.5 text-[10.5px] tabular-nums"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                    <span>{lang === 'zh' ? '天提醒' : 'd before'}</span>
                  </label>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1 flex-wrap">
            {(['报失效', '价格纠错', '链接异常'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setReportKind(k)}
                className="rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
                style={
                  reportKind === k
                    ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                }
              >
                {k}
              </button>
            ))}
          </div>
        )}

        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            mode === 'reminder'
              ? lang === 'zh'
                ? '备注（可选）…'
                : 'Note (optional)…'
              : lang === 'zh'
                ? '简述失效或变动说明…'
                : 'Describe issue…'
          }
          className="w-full rounded border px-2 py-1 text-[11px] outline-none resize-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />

        {feedback && (
          <div
            className="rounded border px-2 py-1 text-[10.5px]"
            style={{
              background: feedback.ok ? 'var(--soft)' : 'var(--warn-bg)',
              borderColor: feedback.ok ? 'var(--accent)' : 'var(--line)',
              color: feedback.ok ? 'var(--accent)' : 'var(--warn-fg)',
            }}
          >
            {feedback.msg}
          </div>
        )}

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded border px-2.5 py-1 text-[11px] cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            {lang === 'zh' ? '取消' : 'Cancel'}
          </button>
          <button
            type="submit"
            data-testid="quick-modal-submit-btn"
            disabled={submitting}
            className="rounded border px-3 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
          >
            {mode === 'reminder'
              ? lang === 'zh'
                ? '保存提醒'
                : 'Save'
              : lang === 'zh'
                ? '提交工单'
                : 'Submit'}
          </button>
        </div>
      </form>
    </div>
  );
};
