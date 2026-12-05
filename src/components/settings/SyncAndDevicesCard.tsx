import React from 'react';
import { Cloud, RefreshCw, Trash2 } from 'lucide-react';
import type { AuthorizedSession } from '../../lib/browserSnapshot';
import type {
  DeepPartialPreferences,
  OverflowPolicy,
  UserPreferences,
} from '../../lib/preferences';
import type { Lang } from '../../types/radar';

interface SyncAndDevicesCardProps {
  lang: Lang;
  signedIn: boolean;
  userPrefs: UserPreferences;
  syncingSnapshot: boolean;
  lastSnapshotSyncAt: string | null;
  snapshotStatusMsg: string | null;
  confirmWipe: boolean;
  devicesOpen: boolean;
  sessions: AuthorizedSession[];
  sessionsLoading: boolean;
  onUpdatePrefs: (patch: DeepPartialPreferences) => void;
  onSyncSnapshotNow: () => void;
  onSetConfirmWipe: (val: boolean) => void;
  onWipeCloudSnapshots: () => void;
  onToggleDevices: () => void;
  onRevokeSession: (id: string) => void;
}

export const SyncAndDevicesCard: React.FC<SyncAndDevicesCardProps> = ({
  lang,
  signedIn,
  userPrefs,
  syncingSnapshot,
  lastSnapshotSyncAt,
  snapshotStatusMsg,
  confirmWipe,
  devicesOpen,
  sessions,
  sessionsLoading,
  onUpdatePrefs,
  onSyncSnapshotNow,
  onSetConfirmWipe,
  onWipeCloudSnapshots,
  onToggleDevices,
  onRevokeSession,
}) => {
  return (
    <div
      className="rounded border p-2 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Cloud className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="truncate font-bold" style={{ color: 'var(--ink)' }}>
            {lang === 'zh' ? '书签与收纳组云快照' : 'Cloud Bookmark Snapshot'}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={userPrefs.bookmarkSync.cloudSyncEnabled}
          data-testid="ext-cloud-sync-toggle"
          onClick={() =>
            onUpdatePrefs({
              bookmarkSync: {
                cloudSyncEnabled: !userPrefs.bookmarkSync.cloudSyncEnabled,
              },
            })
          }
          className="shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
          style={
            userPrefs.bookmarkSync.cloudSyncEnabled
              ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
              : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
          }
        >
          {userPrefs.bookmarkSync.cloudSyncEnabled
            ? lang === 'zh'
              ? '已开启'
              : 'On'
            : lang === 'zh'
              ? '默认关闭'
              : 'Off'}
        </button>
      </div>

      <p className="text-[10px] leading-snug" style={{ color: 'var(--muted)' }}>
        {lang === 'zh'
          ? '未开启前数据仅留在本机。开启后会自动跳过内网/localhost 并剥离 token 等敏感参数后上传。'
          : 'Local-only by default. Opt-in sync strips private URLs and sensitive query keys before upload.'}
      </p>

      <div className="flex items-center justify-between gap-2">
        <span className="font-medium" style={{ color: 'var(--muted)' }}>
          {lang === 'zh' ? '超 2,000 条策略' : 'Overflow Policy'}
        </span>
        <select
          data-testid="ext-overflow-policy-select"
          value={userPrefs.bookmarkSync.overflowPolicy}
          onChange={(e) =>
            onUpdatePrefs({
              bookmarkSync: { overflowPolicy: e.target.value as OverflowPolicy },
            })
          }
          className="rounded border px-1.5 py-0.5 text-[10px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <option value="latest_2000">
            {lang === 'zh' ? '保留最近 2,000 条（推荐）' : 'Keep recent 2,000'}
          </option>
          <option value="folder_only">
            {lang === 'zh' ? '仅同步已选目录' : 'Selected folders only'}
          </option>
          <option value="gzip_snapshot">
            {lang === 'zh' ? '压缩归档全部快照' : 'Gzip archive all'}
          </option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="ext-sync-now-btn"
            disabled={!signedIn || !userPrefs.bookmarkSync.cloudSyncEnabled || syncingSnapshot}
            onClick={onSyncSnapshotNow}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <RefreshCw className={`h-2.5 w-2.5 ${syncingSnapshot ? 'animate-spin' : ''}`} />
            {lang === 'zh' ? '立即同步' : 'Sync now'}
          </button>

          {confirmWipe ? (
            <button
              type="button"
              data-testid="ext-wipe-cloud-confirm"
              disabled={!signedIn || syncingSnapshot}
              onClick={() => {
                onSetConfirmWipe(false);
                onWipeCloudSnapshots();
              }}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
              style={{
                background: 'var(--danger-bg)',
                borderColor: 'var(--danger-fg)',
                color: 'var(--danger-fg)',
              }}
            >
              <Trash2 className="h-2.5 w-2.5" />
              {lang === 'zh' ? '确认清空云端？' : 'Confirm wipe?'}
            </button>
          ) : (
            <button
              type="button"
              data-testid="ext-wipe-cloud-btn"
              disabled={!signedIn || syncingSnapshot}
              onClick={() => onSetConfirmWipe(true)}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              <Trash2 className="h-2.5 w-2.5" />
              {lang === 'zh' ? '清空云端' : 'Wipe cloud'}
            </button>
          )}
        </div>

        {lastSnapshotSyncAt && (
          <span className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
            {lastSnapshotSyncAt.slice(11, 16)}
          </span>
        )}
      </div>

      {snapshotStatusMsg && (
        <p className="text-[10px]" style={{ color: 'var(--accent)' }}>
          {snapshotStatusMsg}
        </p>
      )}

      <div className="pt-0.5">
        <button
          type="button"
          data-testid="ext-devices-toggle"
          onClick={onToggleDevices}
          className="w-full flex items-center justify-between rounded border px-2 py-1 text-[10px] font-semibold cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <span>{lang === 'zh' ? '已授权设备列表与踢下线' : 'Authorized Devices & Sessions'}</span>
          <span style={{ color: 'var(--accent)' }}>{devicesOpen ? '▴' : '▾'}</span>
        </button>
        {devicesOpen && (
          <div data-testid="ext-devices-panel" className="mt-1.5 space-y-1 text-[10px]">
            {!signedIn ? (
              <p style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '登录后可查看与吊销已授权设备会话' : 'Sign in to manage authorized devices'}
              </p>
            ) : sessionsLoading ? (
              <p style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '正在拉取已授权设备…' : 'Loading authorized sessions…'}
              </p>
            ) : sessions.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '暂无已授权设备记录（或 /account/api/me/devices 接入中）' : 'No active devices found'}
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  data-testid={`ext-session-${s.id}`}
                  className="flex items-center justify-between gap-2 rounded border px-2 py-1"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold" style={{ color: 'var(--ink)' }}>
                      {s.deviceName} {s.extVersion ? `v${s.extVersion}` : ''}
                    </div>
                    <div className="truncate text-[9.5px]" style={{ color: 'var(--muted)' }}>
                      {s.clientType === 'chrome_extension' ? 'Chrome 插件' : 'Web'} · {s.lastSeenAt || 'active'}
                    </div>
                  </div>
                  {s.isCurrent ? (
                    <span
                      className="shrink-0 rounded px-1.5 py-0 text-[9.5px] font-semibold"
                      style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                    >
                      {lang === 'zh' ? '当前设备' : 'Current'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`ext-revoke-session-${s.id}`}
                      onClick={() => onRevokeSession(s.id)}
                      className="shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] cursor-pointer"
                      style={{
                        background: 'var(--danger-bg)',
                        borderColor: 'var(--danger-fg)',
                        color: 'var(--danger-fg)',
                      }}
                    >
                      {lang === 'zh' ? '踢下线' : 'Revoke'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
