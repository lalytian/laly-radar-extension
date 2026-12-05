import React, { useState } from 'react';
import type { DynamicChannelDef } from '../lib/channelMarket';
import {
  fetchAuthorizedSessions,
  requestTelegramBindCode,
  revokeAuthorizedSession,
  unbindTelegramAccount,
  type AuthorizedSession,
  type TelegramBindCodeInfo,
} from '../lib/browserSnapshot';
import {
  requestOptionalPermissionGroup,
  revokeOptionalPermissionGroup,
  type OptionalPermissionsMap,
  type UserPreferences,
  type DeepPartialPreferences,
} from '../lib/preferences';
import type { Lang, MainTabId } from '../types/radar';
import { ChannelRecordCard } from './settings/ChannelRecordCard';
import { NotificationsSettingsCard } from './settings/NotificationsSettingsCard';
import { SyncAndDevicesCard } from './settings/SyncAndDevicesCard';

interface ExtensionSettingsSectionProps {
  lang: Lang;
  signedIn: boolean;
  getAccessToken?: () => Promise<string | undefined>;
  permissions: OptionalPermissionsMap;
  onPermissionsChanged: () => void;
  userPrefs: UserPreferences;
  onUpdatePrefs: (patch: DeepPartialPreferences) => void;
  enabledBuiltins: MainTabId[];
  enabledDynamics: DynamicChannelDef[];
  onOpenChannelCatalog: () => void;
  syncingSnapshot: boolean;
  lastSnapshotSyncAt: string | null;
  snapshotStatusMsg: string | null;
  onSyncSnapshotNow: () => void;
  onWipeCloudSnapshots: () => void;
}

export const ExtensionSettingsSection: React.FC<ExtensionSettingsSectionProps> = ({
  lang,
  signedIn,
  getAccessToken,
  permissions,
  onPermissionsChanged,
  userPrefs,
  onUpdatePrefs,
  enabledBuiltins,
  enabledDynamics,
  onOpenChannelCatalog,
  syncingSnapshot,
  lastSnapshotSyncAt,
  snapshotStatusMsg,
  onSyncSnapshotNow,
  onWipeCloudSnapshots,
}) => {
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [sessions, setSessions] = useState<AuthorizedSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [tgBusy, setTgBusy] = useState(false);
  const [tgBindInfo, setTgBindInfo] = useState<TelegramBindCodeInfo | null>(null);
  const [tgError, setTgError] = useState<string | null>(null);

  const handleRequestTgBind = async () => {
    if (!signedIn || !getAccessToken) return;
    setTgBusy(true);
    setTgError(null);
    try {
      const token = await getAccessToken();
      const res = await requestTelegramBindCode(token);
      if (res.ok && res.info) {
        setTgBindInfo(res.info);
      } else {
        setTgError(
          res.error === 'rate_limited'
            ? lang === 'zh'
              ? '请求过于频繁，请稍后再试'
              : 'Rate limited, retry later'
            : lang === 'zh'
              ? '生成绑定码失败，请确认已登录'
              : 'Failed to generate bind code'
        );
      }
    } finally {
      setTgBusy(false);
    }
  };

  const handleUnbindTg = async () => {
    if (!signedIn || !getAccessToken) return;
    setTgBusy(true);
    setTgError(null);
    try {
      const token = await getAccessToken();
      const ok = await unbindTelegramAccount(token);
      if (ok) {
        setTgBindInfo(null);
        onUpdatePrefs({ notifications: { telegramBound: false } });
      }
    } finally {
      setTgBusy(false);
    }
  };

  const loadSessions = async () => {
    if (!signedIn || !getAccessToken) {
      setSessions([]);
      return;
    }
    setSessionsLoading(true);
    try {
      const token = await getAccessToken();
      const list = await fetchAuthorizedSessions(token);
      setSessions(list);
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleToggleDevices = () => {
    const next = !devicesOpen;
    setDevicesOpen(next);
    if (next) {
      void loadSessions();
    }
  };

  const handleRevokeSession = async (id: string) => {
    if (!signedIn || !getAccessToken) return;
    const token = await getAccessToken();
    const ok = await revokeAuthorizedSession(id, token);
    if (ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const handlePermissionToggle = (group: 'bookmarks' | 'tabs' | 'notifications', granted: boolean) => {
    if (granted) {
      void revokeOptionalPermissionGroup(group).then(() => onPermissionsChanged());
      return;
    }
    // Synchronously invoke chrome.permissions.request before any await.
    void requestOptionalPermissionGroup(group).then(() => onPermissionsChanged());
  };

  return (
    <div
      data-testid="ext-settings-section"
      className="border-t pt-2 space-y-2 text-[11px] max-h-[46vh] overflow-y-auto radar-scroll pr-0.5"
      style={{ borderColor: 'var(--line)' }}
    >
      <ChannelRecordCard
        lang={lang}
        permissions={permissions}
        userPrefs={userPrefs}
        enabledBuiltins={enabledBuiltins}
        enabledDynamics={enabledDynamics}
        onOpenChannelCatalog={onOpenChannelCatalog}
        onUpdatePrefs={onUpdatePrefs}
        onPermissionToggle={handlePermissionToggle}
      />

      <SyncAndDevicesCard
        lang={lang}
        signedIn={signedIn}
        userPrefs={userPrefs}
        syncingSnapshot={syncingSnapshot}
        lastSnapshotSyncAt={lastSnapshotSyncAt}
        snapshotStatusMsg={snapshotStatusMsg}
        confirmWipe={confirmWipe}
        devicesOpen={devicesOpen}
        sessions={sessions}
        sessionsLoading={sessionsLoading}
        onUpdatePrefs={onUpdatePrefs}
        onSyncSnapshotNow={onSyncSnapshotNow}
        onSetConfirmWipe={setConfirmWipe}
        onWipeCloudSnapshots={onWipeCloudSnapshots}
        onToggleDevices={handleToggleDevices}
        onRevokeSession={(id) => void handleRevokeSession(id)}
      />

      <NotificationsSettingsCard
        lang={lang}
        signedIn={signedIn}
        userPrefs={userPrefs}
        matrixOpen={matrixOpen}
        tgBusy={tgBusy}
        tgBindInfo={tgBindInfo}
        tgError={tgError}
        onUpdatePrefs={onUpdatePrefs}
        onToggleMatrix={() => setMatrixOpen((v) => !v)}
        onRequestTgBind={() => void handleRequestTgBind()}
        onUnbindTg={() => void handleUnbindTg()}
      />
    </div>
  );
};
