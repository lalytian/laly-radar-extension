import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  AuthBackendUnavailableError,
  AuthCancelledError,
  fetchAuthMe,
  getValidAccessToken,
  loadAuthSession,
  loginWithProvider,
  logoutAuthSession,
  refreshAuthSession,
  saveAuthSession,
} from '../lib/auth';
import { saveRadarApiSettings } from '../lib/cache';
import {
  fetchChannelsManifest,
  getActiveAnnouncements,
  getCompatibleDynamicChannels,
  markDynamicChannelsSeen,
  type ChannelsManifestV1,
} from '../lib/channelMarket';
import { t } from '../lib/i18n';
import {
  clearReadNotifications,
  loadLocalNotifications,
  markNotificationsRead,
  type NotificationItem,
} from '../lib/notifications';
import type { PetRoutableEvent } from '../lib/petEventRouter';
import {
  checkAllOptionalPermissions,
  DEFAULT_USER_PREFERENCES,
  pushPreferencesToCloud,
  saveUserPreferences,
  type DeepPartialPreferences,
  type OptionalPermissionsMap,
  type UserPreferences,
} from '../lib/preferences';
import type { AuthProvider, AuthSession, Lang, MainTabId } from '../types/radar';
import type { UiTouchedFlags } from './types';
import { useAppUpdateAndSnapshot } from './useAppUpdateAndSnapshot';

export interface UseAppAuthAndSyncOptions {
  lang: Lang;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
}

export function useAppAuthAndSync({ lang, uiTouchedRef }: UseAppAuthAndSyncOptions) {
  const [radarToken, setRadarToken] = useState('');
  const [operatorName, setOperatorName] = useState('operator');
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const authSessionRef = useRef<AuthSession | null>(null);
  useEffect(() => {
    authSessionRef.current = authSession;
  }, [authSession]);

  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() =>
    structuredClone(DEFAULT_USER_PREFERENCES)
  );
  const userPrefsRef = useRef<UserPreferences>(userPrefs);
  userPrefsRef.current = userPrefs;
  const [optionalPermissions, setOptionalPermissions] = useState<OptionalPermissionsMap>({
    bookmarks: false,
    favicon: false,
    tabs: false,
    tabGroups: false,
    notifications: false,
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [channelsManifest, setChannelsManifest] = useState<ChannelsManifestV1 | null>(null);
  const [enabledDynamicIds, setEnabledDynamicIds] = useState<string[]>([]);
  const enabledDynamicIdsRef = useRef(enabledDynamicIds);
  enabledDynamicIdsRef.current = enabledDynamicIds;
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [marketRefreshing, setMarketRefreshing] = useState(false);

  const updateAndSnapshot = useAppUpdateAndSnapshot({
    lang,
    authSessionRef,
    userPrefsRef,
    uiTouchedRef,
    setUserPrefs,
  });

  const resolveFreshJwt = useCallback(async (): Promise<string | null> => {
    const token = await getValidAccessToken();
    const current = await loadAuthSession();
    setAuthSession((prev) => {
      if (prev?.access_token === current?.access_token) return prev;
      return current;
    });
    return token;
  }, []);

  const getOptionalAccessToken = useCallback(async (): Promise<string | undefined> => {
    return authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
  }, []);

  const refreshOptionalPermissions = useCallback(async () => {
    const perms = await checkAllOptionalPermissions();
    setOptionalPermissions(perms);
  }, []);

  const handleUpdateUserPrefs = useCallback(async (patch: DeepPartialPreferences) => {
    const next = await saveUserPreferences(patch);
    setUserPrefs(next);
    const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
    if (jwt) {
      void pushPreferencesToCloud(jwt, next);
    }
  }, []);

  const persistUserChannelRecord = useCallback(
    (nextBuiltins: MainTabId[], nextDynamics: string[], hasCustomized = true) => {
      const updatedAt = new Date().toISOString();
      void handleUpdateUserPrefs({
        channels: {
          enabledIds: nextBuiltins,
          dynamicEnabledIds: nextDynamics,
          hasCustomizedOrder: hasCustomized,
          updatedAt,
        },
      });
    },
    [handleUpdateUserPrefs]
  );

  const handleRefreshChannelMarket = useCallback(
    async (firePetEvent: (ev: PetRoutableEvent) => void) => {
      setMarketRefreshing(true);
      try {
        const res = await fetchChannelsManifest({
          force: true,
          extVersion: updateAndSnapshot.installedVersion,
        });
        if (res.manifest) {
          setChannelsManifest(res.manifest);
          if (res.newDynamicIds.length > 0) {
            void markDynamicChannelsSeen(res.newDynamicIds);
            firePetEvent({
              channelId: res.newDynamicIds[0],
              kind: 'dynamic',
              title:
                lang === 'zh'
                  ? `频道市场上新 ${res.newDynamicIds.length} 个云端频道`
                  : `${res.newDynamicIds.length} new cloud channels`,
            });
          }
        }
      } finally {
        setMarketRefreshing(false);
      }
    },
    [updateAndSnapshot.installedVersion, lang]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
    await markNotificationsRead('all', jwt);
    setNotifications(await loadLocalNotifications());
  }, []);

  const handleClearReadNotifications = useCallback(async () => {
    const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
    const remaining = await clearReadNotifications(jwt);
    setNotifications(remaining);
  }, []);

  const handleLogin = async (
    provider: AuthProvider,
    onSignedIn?: (session: AuthSession) => void
  ) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const session = await loginWithProvider(provider);
      uiTouchedRef.current.authSession = true;
      setAuthSession(session);
      if (session.user.display_name) {
        uiTouchedRef.current.operatorName = true;
        setOperatorName(session.user.display_name);
        void saveRadarApiSettings({ operator: session.user.display_name });
      }
      onSignedIn?.(session);
    } catch (err) {
      if (err instanceof AuthBackendUnavailableError) {
        setAuthError(t(lang, 'authBackendNotReady'));
      } else if (err instanceof AuthCancelledError) {
        setAuthError(t(lang, 'authCancelled'));
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async (onSignedOut?: () => void) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await logoutAuthSession();
      uiTouchedRef.current.authSession = true;
      setAuthSession(null);
      onSignedOut?.();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshAuth = async () => {
    if (!authSession) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const activeSession =
        authSession.expires_at - Date.now() > 60_000
          ? authSession
          : await refreshAuthSession(authSession);
      const user = await fetchAuthMe(activeSession.access_token);
      const updated: AuthSession = { ...activeSession, user };
      await saveAuthSession(updated);
      setAuthSession(updated);
    } catch (err) {
      if (err instanceof AuthBackendUnavailableError) {
        setAuthError(t(lang, 'authBackendNotReady'));
      } else {
        setAuthError(err instanceof Error ? err.message : 'Refresh failed');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveRadarSettings = (
    token: string,
    operator: string,
    onSavedWithToken?: (cleanToken: string) => void
  ) => {
    const cleanToken = token.trim();
    const cleanOp = operator.trim() || 'operator';
    uiTouchedRef.current.radarToken = true;
    uiTouchedRef.current.operatorName = true;
    setRadarToken(cleanToken);
    setOperatorName(cleanOp);
    void saveRadarApiSettings({ token: cleanToken, operator: cleanOp });
    onSavedWithToken?.(cleanToken);
  };

  const compatibleDynamicTabs = useMemo(
    () => getCompatibleDynamicChannels(channelsManifest, updateAndSnapshot.installedVersion),
    [channelsManifest, updateAndSnapshot.installedVersion]
  );

  const visibleDynamicTabs = useMemo(() => {
    const enabledSet = new Set(enabledDynamicIds);
    return compatibleDynamicTabs.filter((d) => enabledSet.has(d.id));
  }, [compatibleDynamicTabs, enabledDynamicIds]);

  const activeAnnouncements = useMemo(
    () =>
      getActiveAnnouncements(
        channelsManifest,
        updateAndSnapshot.installedVersion,
        dismissedAnnIds
      ),
    [channelsManifest, updateAndSnapshot.installedVersion, dismissedAnnIds]
  );

  const notifUnreadCount = useMemo(
    () => notifications.reduce((sum, it) => sum + (it.read ? 0 : 1), 0),
    [notifications]
  );

  return {
    radarToken,
    setRadarToken,
    operatorName,
    setOperatorName,
    authSession,
    setAuthSession,
    authBusy,
    authError,
    setAuthError,
    authSessionRef,
    userPrefs,
    setUserPrefs,
    userPrefsRef,
    optionalPermissions,
    setOptionalPermissions,
    notifications,
    setNotifications,
    notifUnreadCount,
    channelsManifest,
    setChannelsManifest,
    enabledDynamicIds,
    setEnabledDynamicIds,
    enabledDynamicIdsRef,
    dismissedAnnIds,
    setDismissedAnnIds,
    marketRefreshing,
    compatibleDynamicTabs,
    visibleDynamicTabs,
    activeAnnouncements,
    resolveFreshJwt,
    getOptionalAccessToken,
    refreshOptionalPermissions,
    handleUpdateUserPrefs,
    persistUserChannelRecord,
    handleRefreshChannelMarket,
    handleMarkAllNotificationsRead,
    handleClearReadNotifications,
    handleLogin,
    handleLogout,
    handleRefreshAuth,
    handleSaveRadarSettings,
    ...updateAndSnapshot,
  };
}
