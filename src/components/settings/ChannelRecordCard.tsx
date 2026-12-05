import React from 'react';
import { Bell, Bookmark, Compass, LayoutGrid, Pin, Shield } from 'lucide-react';
import type { DynamicChannelDef } from '../../lib/channelMarket';
import { saveUiPrefs } from '../../lib/cache';
import {
  DEFAULT_PINNED_TOOL_IDS,
  MAX_PINNED_TOOLS,
  splitTabsByDomain,
  type StartupDomainMode,
} from '../../lib/domainNavigation';
import { MAIN_TAB_LABELS } from '../../lib/i18n';
import type {
  DeepPartialPreferences,
  OptionalPermissionsMap,
  UserPreferences,
} from '../../lib/preferences';
import { useAppStore } from '../../store/useAppStore';
import type { Lang, MainTabId } from '../../types/radar';

interface ChannelRecordCardProps {
  lang: Lang;
  permissions: OptionalPermissionsMap;
  userPrefs: UserPreferences;
  enabledBuiltins: MainTabId[];
  enabledDynamics: DynamicChannelDef[];
  onOpenChannelCatalog: () => void;
  onUpdatePrefs: (patch: DeepPartialPreferences) => void;
  onPermissionToggle: (group: 'bookmarks' | 'tabs' | 'notifications', granted: boolean) => void;
}

export const ChannelRecordCard: React.FC<ChannelRecordCardProps> = ({
  lang,
  permissions,
  userPrefs,
  enabledBuiltins,
  enabledDynamics,
  onOpenChannelCatalog,
  onUpdatePrefs,
  onPermissionToggle,
}) => {
  const startupDomainMode = useAppStore((s) => s.startupDomainMode);
  const pinnedToolIds = useAppStore((s) => s.pinnedToolIds);
  const setStartupDomainMode = useAppStore((s) => s.setStartupDomainMode);
  const setPinnedToolIds = useAppStore((s) => s.setPinnedToolIds);
  const hasGamesEnabled = splitTabsByDomain(enabledBuiltins).games.length > 0;

  const startupOptions: Array<{ id: StartupDomainMode; label: string; disabled?: boolean }> = [
    { id: 'remember', label: lang === 'zh' ? '记忆上次' : 'Remember' },
    { id: 'tools', label: lang === 'zh' ? '工具类' : 'Tools' },
    { id: 'radar', label: lang === 'zh' ? '雷达导航' : 'Radar' },
    { id: 'games', label: lang === 'zh' ? '游戏类' : 'Games', disabled: !hasGamesEnabled },
  ];

  const handleStartupModeChange = (mode: StartupDomainMode) => {
    setStartupDomainMode(mode);
    void saveUiPrefs({ startupDomainMode: mode });
  };

  const handleResetPinnedTools = () => {
    const defaults = [...DEFAULT_PINNED_TOOL_IDS];
    setPinnedToolIds(defaults);
    void saveUiPrefs({ pinnedToolIds: defaults });
  };

  const permRows: Array<{
    key: 'bookmarks' | 'tabs' | 'notifications';
    label: string;
    granted: boolean;
    icon: React.ReactNode;
  }> = [
    {
      key: 'bookmarks',
      label: lang === 'zh' ? '书签读取 (bookmarks)' : 'Bookmarks',
      granted: permissions.bookmarks,
      icon: <Bookmark className="h-3 w-3 shrink-0" />,
    },
    {
      key: 'tabs',
      label: lang === 'zh' ? '标签页与冻结 (tabs)' : 'Tabs & Freezer',
      granted: permissions.tabs && permissions.tabGroups,
      icon: <Shield className="h-3 w-3 shrink-0" />,
    },
    {
      key: 'notifications',
      label: lang === 'zh' ? '桌面弹窗 (notifications)' : 'Desktop Alerts',
      granted: permissions.notifications,
      icon: <Bell className="h-3 w-3 shrink-0" />,
    },
  ];

  return (
    <>
      {/* 0. 默认启动页与工具应用栏设置 */}
      <div
        data-testid="ext-startup-domain-card"
        className="rounded border p-2 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Compass className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate font-bold" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? '默认启动页 & 打开记忆' : 'Startup View & Memory'}
            </span>
          </div>
          <span className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '新用户默认工具类' : 'Default: Tools'}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {startupOptions.map((opt) => {
            const active = startupDomainMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={opt.disabled}
                data-testid={`settings-startup-mode-${opt.id}`}
                onClick={() => handleStartupModeChange(opt.id)}
                title={
                  opt.disabled
                    ? lang === 'zh'
                      ? '请先在频道管理中勾选任意游戏'
                      : 'Enable a game channel first'
                    : opt.label
                }
                className="rounded border px-1 py-0.5 text-[10px] font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                style={
                  active
                    ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px]" style={{ color: 'var(--muted)' }}>
          <span className="inline-flex items-center gap-1">
            <Pin className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
            {lang === 'zh'
              ? `工具应用栏已固定 ${pinnedToolIds.length}/${MAX_PINNED_TOOLS} 个常用工具`
              : `${pinnedToolIds.length}/${MAX_PINNED_TOOLS} pinned tools`}
          </span>
          <button
            type="button"
            data-testid="settings-reset-pinned-tools"
            onClick={handleResetPinnedTools}
            className="underline cursor-pointer hover:text-[var(--accent)]"
          >
            {lang === 'zh' ? '恢复默认固定' : 'Reset pins'}
          </button>
        </div>
      </div>

      {/* 1. 我的已选频道与排序记录 */}
      <div
        data-testid="ext-user-channels-record"
        className="rounded border p-2 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate font-bold" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? '我的已选频道记录' : 'My Selected Channels'}
            </span>
            <span
              className="rounded px-1 py-0 text-[9.5px] font-semibold tabular-nums shrink-0"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              {enabledBuiltins.length + enabledDynamics.length}
            </span>
          </div>
          <button
            type="button"
            data-testid="ext-open-channel-catalog"
            onClick={onOpenChannelCatalog}
            className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            {lang === 'zh' ? '调整选择与排序' : 'Edit & Reorder'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {enabledBuiltins.map((id, idx) => (
            <span
              key={id}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <span className="tabular-nums opacity-60">#{idx + 1}</span>
              <span>{MAIN_TAB_LABELS[lang][id]}</span>
            </span>
          ))}
          {enabledDynamics.map((dyn) => (
            <span
              key={dyn.id}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px]"
              style={{ background: 'var(--soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <span>{dyn.labels[lang]}</span>
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '同步我的频道选择与排序到账号' : 'Sync channel list & order'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={userPrefs.channels.syncOrderToCloud}
            data-testid="ext-channel-sync-toggle"
            onClick={() =>
              onUpdatePrefs({
                channels: { syncOrderToCloud: !userPrefs.channels.syncOrderToCloud },
              })
            }
            className="shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={
              userPrefs.channels.syncOrderToCloud
                ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
            }
          >
            {userPrefs.channels.syncOrderToCloud
              ? lang === 'zh'
                ? '已开启'
                : 'On'
              : lang === 'zh'
                ? '仅本机'
                : 'Local'}
          </button>
        </div>
      </div>

      {/* 1. Chrome 可选权限矩阵 */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-bold" style={{ color: 'var(--ink)' }}>
            {lang === 'zh' ? 'Chrome 可选权限' : 'Optional Permissions'}
          </span>
          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '按需本地授权' : 'On-demand'}
          </span>
        </div>
        <div className="space-y-1">
          {permRows.map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-2 rounded border px-2 py-1"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span style={{ color: row.granted ? 'var(--accent)' : 'var(--muted)' }}>
                  {row.icon}
                </span>
                <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
                  {row.label}
                </span>
              </div>
              <button
                type="button"
                data-testid={`perm-toggle-${row.key}`}
                onClick={() => onPermissionToggle(row.key, row.granted)}
                className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={
                  row.granted
                    ? { background: 'var(--soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                    : { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                }
              >
                {row.granted
                  ? lang === 'zh'
                    ? '已授权 · 撤销'
                    : 'Granted · Revoke'
                  : lang === 'zh'
                    ? '去授权'
                    : 'Grant'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
