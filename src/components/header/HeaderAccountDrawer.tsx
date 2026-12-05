import React from 'react';
import { GitBranch, LogOut, RotateCw, ShieldCheck, X } from 'lucide-react';
import type { DynamicChannelDef } from '../../lib/channelMarket';
import { formatVendorInitial } from '../../lib/format';
import { t } from '../../lib/i18n';
import type {
  DeepPartialPreferences,
  OptionalPermissionsMap,
  UserPreferences,
} from '../../lib/preferences';
import type { UpdateCheckResult } from '../../lib/updateCheck';
import type { AuthProvider, AuthSession, Lang, MainTabId } from '../../types/radar';
import { ExtensionSettingsSection } from '../ExtensionSettingsSection';

interface HeaderAccountDrawerProps {
  lang: Lang;
  isSignedIn: boolean;
  authSession: AuthSession | null;
  avatarFailed: boolean;
  authBusy: boolean;
  authError: string | null;
  installedVersion: string;
  updateInfo: UpdateCheckResult | null;
  updateChecking: boolean;
  updateStatusNote: 'latest' | 'found' | 'error' | null;
  optionalPermissions: OptionalPermissionsMap;
  userPrefs: UserPreferences;
  enabledTabs: MainTabId[];
  enabledDynObjects: DynamicChannelDef[];
  syncingSnapshot: boolean;
  lastSnapshotSyncAt: string | null;
  snapshotStatusMsg: string | null;
  getAccessToken?: () => Promise<string | undefined>;
  onAvatarError: () => void;
  onClose: () => void;
  onLogin: (provider: AuthProvider) => void;
  onLogout: () => void;
  onRefreshAuth: () => void;
  onPermissionsChanged?: () => void;
  onUpdateUserPrefs?: (patch: DeepPartialPreferences) => void;
  onOpenChannelCatalog: () => void;
  onSyncSnapshotNow?: () => void;
  onWipeCloudSnapshots?: () => void;
  onCheckUpdate: () => void;
  onOpenUpdateRelease: () => void;
}

export const HeaderAccountDrawer: React.FC<HeaderAccountDrawerProps> = ({
  lang,
  isSignedIn,
  authSession,
  avatarFailed,
  authBusy,
  authError,
  installedVersion,
  updateInfo,
  updateChecking,
  updateStatusNote,
  optionalPermissions,
  userPrefs,
  enabledTabs,
  enabledDynObjects,
  syncingSnapshot,
  lastSnapshotSyncAt,
  snapshotStatusMsg,
  getAccessToken,
  onAvatarError,
  onClose,
  onLogin,
  onLogout,
  onRefreshAuth,
  onPermissionsChanged,
  onUpdateUserPrefs,
  onOpenChannelCatalog,
  onSyncSnapshotNow,
  onWipeCloudSnapshots,
  onCheckUpdate,
  onOpenUpdateRelease,
}) => {
  return (
    <div
      className="mb-2 rounded-lg border p-2.5 space-y-2"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      {isSignedIn ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {authSession!.user.avatar_url && !avatarFailed ? (
                <img
                  src={authSession!.user.avatar_url}
                  alt=""
                  onError={onAvatarError}
                  className="h-8 w-8 shrink-0 rounded-full object-cover border"
                  style={{ borderColor: 'var(--line)' }}
                />
              ) : (
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
                  style={{ background: '#285a40', color: '#fffefa' }}
                >
                  {formatVendorInitial(authSession!.user.display_name)}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[12.5px] font-bold">
                    {authSession!.user.display_name}
                  </span>
                  <span
                    className="laly-badge laly-badge-accent"
                    title={authSession!.user.role}
                  >
                    <ShieldCheck className="h-2.5 w-2.5" />
                    {authSession!.user.role === 'admin'
                      ? t(lang, 'authRoleAdmin')
                      : t(lang, 'authRoleUser')}
                  </span>
                </div>
                {authSession!.user.email && (
                  <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                    {authSession!.user.email}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              title={t(lang, 'collapse')}
              aria-label={t(lang, 'collapse')}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {(authSession!.user.providers?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1">
              {authSession!.user.providers!.map((p) => (
                <span key={p} className="laly-badge laly-badge-blue">
                  {p === 'google' ? 'Google' : 'GitHub'}
                </span>
              ))}
            </div>
          )}

          {authError && (
            <p className="text-[11px]" style={{ color: 'var(--danger-fg)' }}>
              {authError}
            </p>
          )}

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={onRefreshAuth}
              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-50"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <RotateCw className={`h-3 w-3 ${authBusy ? 'animate-spin' : ''}`} />
              {t(lang, 'authRefreshProfile')}
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                background: 'var(--danger-bg)',
                borderColor: 'var(--danger-fg)',
                color: 'var(--danger-fg)',
              }}
            >
              <LogOut className="h-3 w-3" />
              {t(lang, 'authSignOut')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold" style={{ color: 'var(--accent)' }}>
              {t(lang, 'authAccountTitle')}
            </span>
            <button
              type="button"
              onClick={onClose}
              title={t(lang, 'collapse')}
              aria-label={t(lang, 'collapse')}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors cursor-pointer hover:bg-[var(--soft)]"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {t(lang, 'authHint')}
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => onLogin('google')}
              className="inline-flex h-7.5 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <span className="font-bold text-[#4285F4]">G</span>
              <span className="truncate">
                {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGoogle')}
              </span>
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => onLogin('github')}
              className="inline-flex h-7.5 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                background: '#285a40',
                borderColor: '#285a40',
                color: '#fffefa',
              }}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="truncate">
                {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGithub')}
              </span>
            </button>
          </div>

          {authError && (
            <p className="text-[11px] leading-snug" style={{ color: 'var(--danger-fg)' }}>
              {authError}
            </p>
          )}
        </>
      )}

      {onUpdateUserPrefs && (
        <ExtensionSettingsSection
          lang={lang}
          signedIn={isSignedIn}
          getAccessToken={getAccessToken}
          permissions={optionalPermissions}
          onPermissionsChanged={() => onPermissionsChanged?.()}
          userPrefs={userPrefs}
          onUpdatePrefs={onUpdateUserPrefs}
          enabledBuiltins={enabledTabs}
          enabledDynamics={enabledDynObjects}
          onOpenChannelCatalog={onOpenChannelCatalog}
          syncingSnapshot={syncingSnapshot}
          lastSnapshotSyncAt={lastSnapshotSyncAt}
          snapshotStatusMsg={snapshotStatusMsg}
          onSyncSnapshotNow={() => onSyncSnapshotNow?.()}
          onWipeCloudSnapshots={() => onWipeCloudSnapshots?.()}
        />
      )}

      <div
        className="flex items-center justify-between gap-2 border-t pt-2 text-[10.5px]"
        style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>
            v{installedVersion}
          </span>
          {updateInfo?.hasUpdate ? (
            <button
              type="button"
              onClick={onOpenUpdateRelease}
              className="truncate font-semibold underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {t(lang, 'updateAvailable')} v{updateInfo.latestVersion}
            </button>
          ) : updateStatusNote === 'latest' ? (
            <span>· {t(lang, 'updateUpToDate')}</span>
          ) : updateStatusNote === 'error' ? (
            <span style={{ color: 'var(--warn-fg)' }}>· {t(lang, 'updateCheckFailed')}</span>
          ) : null}
        </div>
        <button
          type="button"
          disabled={updateChecking}
          onClick={onCheckUpdate}
          className="inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer disabled:opacity-50"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <RotateCw className={`h-2.5 w-2.5 ${updateChecking ? 'animate-spin' : ''}`} />
          {updateChecking ? t(lang, 'updateChecking') : t(lang, 'updateCheckBtn')}
        </button>
      </div>
    </div>
  );
};
