import { useCallback } from 'react';
import type React from 'react';
import { getValidAccessToken } from '../lib/auth';
import { saveUiPrefs, storageRemove } from '../lib/cache';
import { isDynamicChannelId } from '../lib/channelMarket';
import { openExternalUrl } from '../lib/format';
import {
  loadLocalNotifications,
  markNotificationsRead,
  type NotificationItem,
} from '../lib/notifications';
import { PENDING_PANEL_INTENT_KEY, type PendingPanelIntent } from '../lib/preferences';
import { isValidMainTabId } from '../lib/tabRegistry';
import { useAppStore } from '../store/useAppStore';
import type { AuthSession, MainTabId, SearchState } from '../types/radar';
import type { AppRefreshContext, ExternalDrawerIntent } from './types';

export interface UseAppIntentAndPetActionsOptions {
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  enabledTabsRef: React.MutableRefObject<MainTabId[]>;
  refreshCtxRef: React.MutableRefObject<AppRefreshContext>;
  resolveFreshJwt: () => Promise<string | null>;
  setActiveTab: React.Dispatch<React.SetStateAction<MainTabId>>;
  setSubTabs: React.Dispatch<React.SetStateAction<Record<MainTabId, string>>>;
  setActiveDynamicTabId: React.Dispatch<React.SetStateAction<string | null>>;
  setCalendarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSearchState: React.Dispatch<React.SetStateAction<SearchState>>;
  setExternalDrawerIntent: React.Dispatch<React.SetStateAction<ExternalDrawerIntent>>;
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  handleSelectTab: (tab: MainTabId) => void;
  handleSelectDynamicTab: (dynId: string) => void;
  openSubscriptionsChannel: (day?: string) => void;
}

export function useAppIntentAndPetActions({
  authSessionRef,
  enabledTabsRef,
  refreshCtxRef,
  resolveFreshJwt,
  setActiveTab,
  setSubTabs,
  setActiveDynamicTabId,
  setCalendarOpen,
  setSearchState,
  setExternalDrawerIntent,
  setNotifications,
  handleSelectTab,
  handleSelectDynamicTab,
  openSubscriptionsChannel,
}: UseAppIntentAndPetActionsOptions) {
  const applyPendingPanelIntent = useCallback(
    (intent: PendingPanelIntent | null | undefined) => {
      if (!intent || typeof intent !== 'object') return;
      if (typeof intent.ts === 'number' && Date.now() - intent.ts > 30_000) {
        void storageRemove(PENDING_PANEL_INTENT_KEY);
        return;
      }
      void storageRemove(PENDING_PANEL_INTENT_KEY);
      if (intent.targetTab === 'reminders') {
        setCalendarOpen(true);
        setSearchState(null);
      } else if (intent.targetTab === 'ai-news' || intent.targetTab === 'ai_news') {
        setActiveDynamicTabId(null);
        setActiveTab('ai-news');
        setCalendarOpen(false);
        setSearchState(null);
      } else if (intent.targetTab === 'ai-daily' || intent.targetTab === 'ai_daily') {
        setActiveDynamicTabId(null);
        setActiveTab('deals');
        setSubTabs((prev) => ({ ...prev, deals: 'ai_daily' }));
        setCalendarOpen(false);
        setSearchState(null);
      } else if (intent.targetTab === 'subscriptions' || intent.targetTab === 'billing') {
        setActiveDynamicTabId(null);
        setActiveTab('subscriptions');
        setCalendarOpen(false);
        setSearchState(null);
      } else if (intent.targetTab && isValidMainTabId(intent.targetTab)) {
        setActiveDynamicTabId(null);
        setActiveTab(intent.targetTab);
        useAppStore.getState().markKeepAliveTabVisited(intent.targetTab);
        setCalendarOpen(false);
        setSearchState(null);
      }
      if (intent.targetSection === 'notifications') {
        setExternalDrawerIntent((prev) => ({ drawer: 'notifications', seq: (prev?.seq ?? 0) + 1 }));
      } else if (intent.targetSection === 'market') {
        setExternalDrawerIntent((prev) => ({ drawer: 'catalog', seq: (prev?.seq ?? 0) + 1 }));
      } else if (intent.targetSection === 'translate') {
        setExternalDrawerIntent((prev) => ({ drawer: 'translate', seq: (prev?.seq ?? 0) + 1 }));
      } else if (
        intent.targetSection === 'permissions' ||
        intent.targetSection === 'pet' ||
        intent.targetSection === 'account'
      ) {
        setExternalDrawerIntent((prev) => ({ drawer: 'account', seq: (prev?.seq ?? 0) + 1 }));
      }
    },
    [setActiveDynamicTabId, setActiveTab, setCalendarOpen, setExternalDrawerIntent, setSearchState, setSubTabs]
  );

  const handleSelectNotification = useCallback(
    async (item: NotificationItem) => {
      const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
      await markNotificationsRead([item.id], jwt);
      setNotifications(await loadLocalNotifications());
      if (item.targetTab === 'reminders') {
        setCalendarOpen(true);
        setSearchState(null);
      } else if (item.targetTab === 'ai-news' || item.targetTab === 'ai_news') {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setSearchState(null);
        setActiveTab('ai-news');
      } else if (item.targetTab === 'ai-daily' || item.targetTab === 'ai_daily') {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setSearchState(null);
        setActiveTab('deals');
        setSubTabs((prev) => ({ ...prev, deals: 'ai_daily' }));
      } else if (
        item.targetTab === 'subscriptions' ||
        item.targetTab === 'billing' ||
        item.kind === 'subscription'
      ) {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setSearchState(null);
        setActiveTab('subscriptions');
      } else if (item.targetTab && isValidMainTabId(item.targetTab)) {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setSearchState(null);
        setActiveTab(item.targetTab);
        useAppStore.getState().markKeepAliveTabVisited(item.targetTab);
      } else if (item.targetTab && isDynamicChannelId(item.targetTab)) {
        setCalendarOpen(false);
        setSearchState(null);
        setActiveDynamicTabId(item.targetTab);
      } else if (item.targetUrl) {
        openExternalUrl(item.targetUrl);
      }
    },
    [
      authSessionRef,
      setNotifications,
      setCalendarOpen,
      setSearchState,
      setActiveDynamicTabId,
      setActiveTab,
      setSubTabs,
    ]
  );

  const handlePetRefreshCurrent = useCallback(() => {
    const {
      activeTab: tab,
      subTabs: subs,
      lang: l,
      ensureCurrentTabLoaded: load,
    } = refreshCtxRef.current;
    load(tab, subs[tab], true, l);
  }, [refreshCtxRef]);

  const handlePetOpenNotifications = useCallback(() => {
    setExternalDrawerIntent((prev) => ({
      drawer: 'notifications',
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [setExternalDrawerIntent]);

  const handlePetChannelAction = useCallback(
    (action: string, targetTab?: string) => {
      if (action === 'deals-must-grab') {
        if (enabledTabsRef.current.includes('deals')) {
          handleSelectTab('deals');
          setSubTabs((prev) => {
            const next = { ...prev, deals: 'must_grab' };
            void saveUiPrefs({ activeSubTabs: next });
            return next;
          });
        }
        return;
      }
      if (action === 'subscriptions') {
        if (enabledTabsRef.current.includes('subscriptions')) {
          openSubscriptionsChannel();
        }
        return;
      }
      if (action === 'mini-game') {
        if (targetTab && isValidMainTabId(targetTab) && enabledTabsRef.current.includes(targetTab)) {
          handleSelectTab(targetTab);
        }
        return;
      }
      if (isValidMainTabId(action) && enabledTabsRef.current.includes(action)) {
        handleSelectTab(action);
      }
    },
    [enabledTabsRef, handleSelectTab, openSubscriptionsChannel, setSubTabs]
  );

  const handlePetNoticeClick = useCallback(
    (notice: { targetTab?: string; notifIds?: string[] }) => {
      if (notice.notifIds && notice.notifIds.length > 0) {
        void resolveFreshJwt().then((jwt) =>
          markNotificationsRead(notice.notifIds!, jwt ?? undefined).then(() =>
            loadLocalNotifications().then(setNotifications)
          )
        );
      }
      if (notice.targetTab === 'reminders') {
        setCalendarOpen(true);
      } else if (notice.targetTab === 'ai-news' || notice.targetTab === 'ai_news') {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setActiveTab('ai-news');
      } else if (notice.targetTab === 'ai-daily' || notice.targetTab === 'ai_daily') {
        setActiveDynamicTabId(null);
        setCalendarOpen(false);
        setActiveTab('deals');
        setSubTabs((prev) => ({ ...prev, deals: 'ai_daily' }));
      } else if (notice.targetTab === 'subscriptions' || notice.targetTab === 'billing') {
        openSubscriptionsChannel();
      } else if (notice.targetTab && isValidMainTabId(notice.targetTab)) {
        handleSelectTab(notice.targetTab);
      } else if (notice.targetTab && isDynamicChannelId(notice.targetTab)) {
        handleSelectDynamicTab(notice.targetTab);
      }
    },
    [
      resolveFreshJwt,
      setNotifications,
      setCalendarOpen,
      setActiveDynamicTabId,
      setActiveTab,
      setSubTabs,
      openSubscriptionsChannel,
      handleSelectTab,
      handleSelectDynamicTab,
    ]
  );

  return {
    applyPendingPanelIntent,
    handleSelectNotification,
    handlePetRefreshCurrent,
    handlePetOpenNotifications,
    handlePetChannelAction,
    handlePetNoticeClick,
  };
}
