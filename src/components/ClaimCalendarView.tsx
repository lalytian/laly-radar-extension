import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Cloud, CreditCard, RefreshCw, X } from 'lucide-react';
import { computeClaimStreak, type ClaimBadgeTarget } from '../lib/claims';
import {
  createReminder,
  deleteReminder,
  fetchReminderCalendar,
  fetchRemindersList,
  loadLocalDailyDoneMap,
  toggleReminderDailyDone,
  type ReminderCalendarResponse,
  type ReminderItem,
  type ReminderMode,
} from '../lib/reminders';
import {
  formatMoney,
  loadLocalSubscriptions,
  subtractDaysIso,
  type SubscriptionItem,
} from '../lib/subscriptions';
import { t } from '../lib/i18n';
import type { ClaimBadgeItem, ClaimLogItem, Lang } from '../types/radar';
import { CalendarMonthGrid, shiftMonthKey } from './calendar/CalendarMonthGrid';
import { ClaimSelectedDaySection, ClaimSummaryAndBadges } from './calendar/ClaimBadgesSection';
import { RemindersSection } from './calendar/RemindersSection';

interface ClaimCalendarViewProps {
  lang: Lang;
  logs: ClaimLogItem[];
  badges: ClaimBadgeItem[];
  navIconByHost?: Map<string, string>;
  signedIn: boolean;
  syncing: boolean;
  cloudUnavailable: boolean;
  todayKey: string;
  getAccessToken?: () => Promise<string | undefined>;
  onSyncCloud: () => void;
  onClose: () => void;
  onUnstamp: (claimKey: string, dateKey: string) => void;
  onTogglePermanent: (target: ClaimBadgeTarget, currentlyPermanent: boolean) => void;
  onOpenSubscriptions?: (day?: string) => void;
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
  getAccessToken,
  onSyncCloud,
  onClose,
  onUnstamp,
  onTogglePermanent,
  onOpenSubscriptions,
}) => {
  const [viewMonth, setViewMonth] = useState<string>(() => todayKey.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [localSubs, setLocalSubs] = useState<SubscriptionItem[]>([]);
  const [dailyDoneMap, setDailyDoneMap] = useState<Record<string, string[]>>({});
  const [calendarAgg, setCalendarAgg] = useState<ReminderCalendarResponse | null>(null);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [newMode, setNewMode] = useState<ReminderMode>('daily');
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newTargetDate, setNewTargetDate] = useState(todayKey);
  const [newNotifyDays, setNewNotifyDays] = useState('0');
  const [creatingReminder, setCreatingReminder] = useState(false);

  const loadRemindersData = useCallback(async () => {
    const token = signedIn && getAccessToken ? await getAccessToken() : undefined;
    const [listRes, calRes, doneMap, subs] = await Promise.all([
      fetchRemindersList(token),
      fetchReminderCalendar(viewMonth, token),
      loadLocalDailyDoneMap(),
      loadLocalSubscriptions(),
    ]);
    setReminders(listRes.items);
    setCalendarAgg(calRes.data);
    setDailyDoneMap(doneMap);
    setLocalSubs(subs);
  }, [signedIn, getAccessToken, viewMonth]);

  useEffect(() => {
    void loadRemindersData();
  }, [loadRemindersData]);

  useEffect(() => {
    setNewTargetDate(selectedDate);
  }, [selectedDate]);

  const dailyDoneSetToday = useMemo(
    () => new Set(dailyDoneMap[todayKey] ?? []),
    [dailyDoneMap, todayKey]
  );

  const dailyReminders = useMemo(
    () => reminders.filter((r) => r.mode === 'daily' && r.active),
    [reminders]
  );

  const countdownsByDate = useMemo(() => {
    const map = new Map<string, ReminderItem[]>();
    for (const r of reminders) {
      if (r.mode === 'countdown' && r.targetDate && r.active) {
        const arr = map.get(r.targetDate) ?? [];
        arr.push(r);
        map.set(r.targetDate, arr);
      }
    }
    return map;
  }, [reminders]);

  const localSubMarkersByDate = useMemo(() => {
    const dueMap = new Map<string, Array<{ name: string; amount?: string }>>();
    const notifyMap = new Map<string, Array<{ name: string }>>();
    for (const sub of localSubs) {
      if (!sub.active) continue;
      const dueArr = dueMap.get(sub.nextDate) ?? [];
      dueArr.push({ name: sub.name, amount: formatMoney(sub.price, sub.currency) });
      dueMap.set(sub.nextDate, dueArr);
      if (sub.notifyDaysBefore > 0) {
        const alertDay = subtractDaysIso(sub.nextDate, sub.notifyDaysBefore);
        const notifyArr = notifyMap.get(alertDay) ?? [];
        notifyArr.push({ name: sub.name });
        notifyMap.set(alertDay, notifyArr);
      }
    }
    return { dueMap, notifyMap };
  }, [localSubs]);

  const handleCreateReminder = async () => {
    const title = newTitle.trim();
    if (!title || creatingReminder) return;
    setCreatingReminder(true);
    try {
      const token = signedIn && getAccessToken ? await getAccessToken() : undefined;
      const leadDays =
        newMode === 'countdown'
          ? Math.max(0, Math.min(365, Math.floor(Number(newNotifyDays) || 0)))
          : 0;
      await createReminder(
        {
          mode: newMode,
          target: title,
          triggerTimeCst: newTime || '09:00',
          targetDate: newMode === 'countdown' ? newTargetDate : undefined,
          notifyDaysBefore: leadDays,
          channels: ['web', 'extension'],
        },
        token
      );
      setNewTitle('');
      setNewNotifyDays('0');
      setAddFormOpen(false);
      await loadRemindersData();
    } finally {
      setCreatingReminder(false);
    }
  };

  const handleToggleDaily = async (item: ReminderItem) => {
    const nextDone = !(item.doneToday || dailyDoneSetToday.has(item.id));
    const token = signedIn && getAccessToken ? await getAccessToken() : undefined;
    await toggleReminderDailyDone(item.id, todayKey, nextDone, token);
    await loadRemindersData();
  };

  const handleDeleteReminder = async (id: string) => {
    const token = signedIn && getAccessToken ? await getAccessToken() : undefined;
    await deleteReminder(id, token);
    await loadRemindersData();
  };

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
            {onOpenSubscriptions && (
              <button
                type="button"
                data-testid="calendar-open-subscriptions-btn"
                onClick={() => onOpenSubscriptions()}
                title={lang === 'zh' ? '打开订阅与账单管家' : 'Open Subscriptions & Billing'}
                className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
              >
                <CreditCard className="h-3 w-3" />
                <span>{lang === 'zh' ? '订阅账单' : 'Subs'}</span>
              </button>
            )}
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
        <ClaimSummaryAndBadges
          lang={lang}
          todayCount={todayCount}
          streakDays={streakDays}
          permanentBadges={permanentBadges}
          navIconByHost={navIconByHost}
          onTogglePermanent={onTogglePermanent}
        />

        <CalendarMonthGrid
          lang={lang}
          viewMonth={viewMonth}
          selectedDate={selectedDate}
          todayKey={todayKey}
          calendarCells={calendarCells}
          logsByDate={logsByDate}
          navIconByHost={navIconByHost}
          calendarAgg={calendarAgg}
          dailyRemindersCount={dailyReminders.length}
          countdownsByDate={countdownsByDate}
          localSubDueMap={localSubMarkersByDate.dueMap}
          localSubNotifyMap={localSubMarkersByDate.notifyMap}
          onPrevMonth={() => setViewMonth((m) => shiftMonthKey(m, -1))}
          onNextMonth={() => setViewMonth((m) => shiftMonthKey(m, 1))}
          onBackToday={() => {
            setViewMonth(todayKey.slice(0, 7));
            setSelectedDate(todayKey);
          }}
          onSelectDate={setSelectedDate}
        />

        <RemindersSection
          lang={lang}
          reminders={reminders}
          dailyDoneSetToday={dailyDoneSetToday}
          addFormOpen={addFormOpen}
          newMode={newMode}
          newTitle={newTitle}
          newTime={newTime}
          newTargetDate={newTargetDate}
          newNotifyDays={newNotifyDays}
          creatingReminder={creatingReminder}
          onToggleAddForm={() => setAddFormOpen((v) => !v)}
          onChangeNewMode={setNewMode}
          onChangeNewTitle={setNewTitle}
          onChangeNewTime={setNewTime}
          onChangeNewTargetDate={setNewTargetDate}
          onChangeNewNotifyDays={setNewNotifyDays}
          onCreateReminder={() => void handleCreateReminder()}
          onToggleDaily={(item) => void handleToggleDaily(item)}
          onDeleteReminder={(id) => void handleDeleteReminder(id)}
        />

        <ClaimSelectedDaySection
          lang={lang}
          selectedDate={selectedDate}
          selectedLogs={selectedLogs}
          badgeByKey={badgeByKey}
          navIconByHost={navIconByHost}
          calendarAgg={calendarAgg}
          localSubDueMap={localSubMarkersByDate.dueMap}
          localSubNotifyMap={localSubMarkersByDate.notifyMap}
          onOpenSubscriptions={onOpenSubscriptions}
          onTogglePermanent={onTogglePermanent}
          onUnstamp={onUnstamp}
        />
      </div>
    </div>
  );
};
