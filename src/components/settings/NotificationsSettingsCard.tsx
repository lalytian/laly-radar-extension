import React from 'react';
import { ExternalLink, Moon, Sparkles } from 'lucide-react';
import type { TelegramBindCodeInfo } from '../../lib/browserSnapshot';
import { openExternalUrl } from '../../lib/format';
import type {
  BadgeMode,
  DeepPartialPreferences,
  PetActivityLevel,
  PetTheme,
  UserPreferences,
} from '../../lib/preferences';
import type { Lang } from '../../types/radar';
import { DateTimePicker } from '../DateTimePicker';

interface NotificationsSettingsCardProps {
  lang: Lang;
  signedIn: boolean;
  userPrefs: UserPreferences;
  matrixOpen: boolean;
  tgBusy: boolean;
  tgBindInfo: TelegramBindCodeInfo | null;
  tgError: string | null;
  onUpdatePrefs: (patch: DeepPartialPreferences) => void;
  onToggleMatrix: () => void;
  onRequestTgBind: () => void;
  onUnbindTg: () => void;
}

export const NotificationsSettingsCard: React.FC<NotificationsSettingsCardProps> = ({
  lang,
  signedIn,
  userPrefs,
  matrixOpen,
  tgBusy,
  tgBindInfo,
  tgError,
  onUpdatePrefs,
  onToggleMatrix,
  onRequestTgBind,
  onUnbindTg,
}) => {
  const activityLevels: Array<{ id: PetActivityLevel; zh: string; en: string }> = [
    { id: 'quiet', zh: '安静', en: 'Quiet' },
    { id: 'important', zh: '重要', en: 'Key' },
    { id: 'all', zh: '全频道', en: 'All' },
  ];

  return (
    <div
      className="rounded border p-2 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--ink)' }}>
          <Sparkles className="h-3 w-3" style={{ color: 'var(--accent)' }} />
          {lang === 'zh' ? '史莱姆播报活跃度' : 'Pet Cue Activity'}
        </span>
        <div className="flex items-center gap-0.5">
          {activityLevels.map((lv) => {
            const active = userPrefs.pet.activityLevel === lv.id;
            return (
              <button
                key={lv.id}
                type="button"
                data-testid={`pet-activity-${lv.id}`}
                onClick={() => onUpdatePrefs({ pet: { activityLevel: lv.id } })}
                className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                style={
                  active
                    ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                }
              >
                {lv[lang]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="font-medium" style={{ color: 'var(--muted)' }}>
          {lang === 'zh' ? '插件图标角标' : 'Badge Counter'}
        </span>
        <select
          data-testid="ext-badge-mode-select"
          value={userPrefs.notifications.channels.extension.badgeMode}
          onChange={(e) =>
            onUpdatePrefs({
              notifications: {
                channels: {
                  extension: { badgeMode: e.target.value as BadgeMode },
                },
              },
            })
          }
          className="rounded border px-1.5 py-0.5 text-[10px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <option value="all">
            {lang === 'zh' ? '全部提醒 + 必抢线索' : 'All Notifs + Deals'}
          </option>
          <option value="important">
            {lang === 'zh' ? '仅重要通知' : 'Important Only'}
          </option>
          <option value="off">{lang === 'zh' ? '关闭角标' : 'Off'}</option>
        </select>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--muted)' }}>
          <Moon className="h-3 w-3" />
          {lang === 'zh'
            ? `免打扰 (${userPrefs.notifications.quietHours.start}–${userPrefs.notifications.quietHours.end})`
            : `Quiet (${userPrefs.notifications.quietHours.start}–${userPrefs.notifications.quietHours.end})`}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={userPrefs.notifications.quietHours.enabled}
          data-testid="ext-quiet-hours-toggle"
          onClick={() =>
            onUpdatePrefs({
              notifications: {
                quietHours: { enabled: !userPrefs.notifications.quietHours.enabled },
              },
            })
          }
          className="rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
          style={
            userPrefs.notifications.quietHours.enabled
              ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
              : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
          }
        >
          {userPrefs.notifications.quietHours.enabled
            ? lang === 'zh'
              ? '已开启'
              : 'On'
            : lang === 'zh'
              ? '关闭'
              : 'Off'}
        </button>
      </div>

      {userPrefs.notifications.quietHours.enabled && (
        <div
          data-testid="ext-quiet-hours-range"
          className="rounded border p-1.5 space-y-1.5"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="space-y-1">
            <span className="block text-[10px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '免打扰开始时刻' : 'Quiet Start'}
            </span>
            <DateTimePicker
              lang={lang}
              mode="time"
              timeValue={userPrefs.notifications.quietHours.start}
              onTimeChange={(start) =>
                onUpdatePrefs({
                  notifications: { quietHours: { start } },
                })
              }
              testId="ext-quiet-start-picker"
            />
          </div>
          <div className="space-y-1">
            <span className="block text-[10px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '免打扰结束时刻' : 'Quiet End'}
            </span>
            <DateTimePicker
              lang={lang}
              mode="time"
              timeValue={userPrefs.notifications.quietHours.end}
              onTimeChange={(end) =>
                onUpdatePrefs({
                  notifications: { quietHours: { end } },
                })
              }
              testId="ext-quiet-end-picker"
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="font-medium" style={{ color: 'var(--muted)' }}>
          {lang === 'zh' ? '桌宠主题与静音' : 'Pet Theme & Sound'}
        </span>
        <div className="flex items-center gap-1">
          <select
            data-testid="pet-theme-select"
            value={userPrefs.pet.theme}
            onChange={(e) =>
              onUpdatePrefs({ pet: { theme: e.target.value as PetTheme } })
            }
            className="rounded border px-1.5 py-0.5 text-[10px]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <option value="moss">{lang === 'zh' ? '苔藓绿' : 'Moss'}</option>
            <option value="cyan">{lang === 'zh' ? '冰川青' : 'Cyan'}</option>
            <option value="amber">{lang === 'zh' ? '琥珀金' : 'Amber'}</option>
          </select>
          <button
            type="button"
            role="switch"
            aria-checked={userPrefs.pet.muted}
            data-testid="pet-mute-toggle"
            onClick={() => onUpdatePrefs({ pet: { muted: !userPrefs.pet.muted } })}
            className="rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={
              userPrefs.pet.muted
                ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
            }
          >
            {userPrefs.pet.muted ? (lang === 'zh' ? '静音' : 'Muted') : lang === 'zh' ? '有声' : 'Sound'}
          </button>
        </div>
      </div>

      <div className="pt-0.5">
        <button
          type="button"
          data-testid="ext-notif-matrix-toggle"
          onClick={onToggleMatrix}
          className="w-full flex items-center justify-between rounded border px-2 py-1 text-[10px] font-semibold cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <span>{lang === 'zh' ? '分频道通知矩阵（角标 / 弹窗 / 宠物）' : 'Per-Channel Notification Matrix'}</span>
          <span style={{ color: 'var(--accent)' }}>{matrixOpen ? '▴' : '▾'}</span>
        </button>
        {matrixOpen && (
          <div className="mt-1.5 space-y-1">
            {(
              [
                ['deals', lang === 'zh' ? '羊毛雷达' : 'Deals'],
                ['reset', lang === 'zh' ? '额度重置' : 'Reset'],
                ['reminders', lang === 'zh' ? '日程提醒' : 'Reminders'],
                ['ai_news', lang === 'zh' ? 'AI 热点' : 'AI News'],
                ['relays', lang === 'zh' ? '中转站' : 'Relays'],
              ] as const
            ).map(([chId, label]) => {
              const rule = userPrefs.notifications.perChannelRules[chId] ?? {
                badge: true,
                popup: false,
                petCue: true,
              };
              return (
                <div
                  key={chId}
                  className="flex items-center justify-between gap-1 rounded border px-1.5 py-1 text-[10px]"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                >
                  <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
                    {label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {(
                      [
                        ['badge', lang === 'zh' ? '角标' : 'Badge'],
                        ['popup', lang === 'zh' ? '弹窗' : 'Popup'],
                        ['petCue', lang === 'zh' ? '宠物' : 'Pet'],
                      ] as const
                    ).map(([field, chipLabel]) => {
                      const on = Boolean(rule[field]);
                      return (
                        <button
                          key={field}
                          type="button"
                          onClick={() =>
                            onUpdatePrefs({
                              notifications: {
                                perChannelRules: {
                                  [chId]: {
                                    ...rule,
                                    [field]: !on,
                                  },
                                },
                              },
                            })
                          }
                          className="rounded border px-1 py-0 text-[9.5px] cursor-pointer"
                          style={
                            on
                              ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                              : { background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }
                          }
                        >
                          {chipLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="pt-0.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium" style={{ color: 'var(--muted)' }}>
            {lang === 'zh'
              ? userPrefs.notifications.telegramBound
                ? 'Telegram 推送（已绑定）'
                : 'Telegram Bot 绑定'
              : userPrefs.notifications.telegramBound
                ? 'Telegram (Bound)'
                : 'Telegram Bot Link'}
          </span>
          {userPrefs.notifications.telegramBound ? (
            <button
              type="button"
              data-testid="ext-telegram-unbind-btn"
              disabled={!signedIn || tgBusy}
              onClick={onUnbindTg}
              className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40"
              style={{
                background: 'var(--danger-bg)',
                borderColor: 'var(--danger-fg)',
                color: 'var(--danger-fg)',
              }}
            >
              {lang === 'zh' ? '解除绑定' : 'Unbind'}
            </button>
          ) : (
            <button
              type="button"
              data-testid="ext-telegram-bind-btn"
              disabled={!signedIn || tgBusy}
              onClick={onRequestTgBind}
              className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              {tgBusy
                ? lang === 'zh'
                  ? '生成中…'
                  : 'Generating...'
                : lang === 'zh'
                  ? '生成绑定码'
                  : 'Get Bind Code'}
            </button>
          )}
        </div>
        {tgBindInfo && (
          <div
            data-testid="ext-telegram-bind-code"
            className="flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10px]"
            style={{ background: 'var(--bg)', borderColor: 'var(--accent)' }}
          >
            <code className="font-mono font-bold" style={{ color: 'var(--ink)' }}>
              {tgBindInfo.command}
            </code>
            <button
              type="button"
              onClick={() => openExternalUrl(tgBindInfo.deepLink)}
              className="underline font-semibold cursor-pointer shrink-0"
              style={{ color: 'var(--accent)' }}
            >
              {lang === 'zh' ? '打开 Bot' : 'Open Bot'}
            </button>
          </div>
        )}
        {tgError && (
          <p className="text-[9.5px]" style={{ color: 'var(--danger-fg)' }}>
            {tgError}
          </p>
        )}
      </div>

      <div className="flex justify-end pt-0.5">
        <button
          type="button"
          onClick={() => openExternalUrl('https://lalyvip.com/#account')}
          className="inline-flex items-center gap-1 text-[10px] font-semibold underline cursor-pointer"
          style={{ color: 'var(--accent)' }}
        >
          <span>{lang === 'zh' ? '在门户个人中心管理完整配置' : 'Open full portal settings'}</span>
          <ExternalLink className="h-2.5 w-2.5" />
        </button>
      </div>
    </div>
  );
};
