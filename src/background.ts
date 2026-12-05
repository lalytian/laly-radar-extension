/// <reference types="chrome" />
import { shouldPollDeals } from './lib/tabRegistry';
import {
  TAB_FREEZER_PREFS_STORAGE_KEY,
  sanitizeTabFreezerPrefs,
} from './features/browser-tools/protection';
import {
  TAB_FREEZER_ALARM_NAME,
  bootstrapTabFreezerBackground,
  isTabsPermissionChangeEvent,
  runTabFreezerSweep,
  syncTabFreezerAlarm,
  syncTabFreezerBackground,
} from './features/tab-freezer/sweep';
import { USER_PREFS_STORAGE_KEY } from './lib/preferences';
import { loadCachedChannelsManifest } from './lib/channelMarket';
import { NOTIF_UNREAD_COUNT_KEY } from './lib/notifications';
import {
  LOCAL_REMINDERS_KEY,
  LOCAL_REMINDER_DAILY_DONE_KEY,
  LOCAL_REMINDER_FIRED_KEY,
  checkDueLocalReminders,
  getNextReminderTriggerTimestamp,
} from './lib/reminders';
import {
  ALARM_NAME,
  CHANNELS_ALARM_NAME,
  CHANNELS_LAST_CHECKED_KEY,
  CWS_PENDING_UPDATE_KEY,
  REMINDER_ALARM_NAME,
  UI_PREFS_KEY,
} from './background/constants';
import {
  refreshChannelsManifestAndAlarms,
  runPollUpdates,
  syncActionBadge,
} from './background/pulsePoller';
import {
  createRuntimeMessageHandler,
  handleNotificationClicked,
} from './background/runtimeMessages';
import {
  handleTranslateContextMenuClick,
  registerTranslateContextMenus,
} from './features/translate/backgroundTranslate';

export {
  ALARM_NAME,
  CHANNELS_ALARM_NAME,
  REMINDER_ALARM_NAME,
  CHANNELS_LAST_CHECKED_KEY,
};

function ensureSidePanel(): void {
  try {
    if (typeof chrome === 'undefined') return;
    chrome.sidePanel
      ?.setPanelBehavior?.({ openPanelOnActionClick: true })
      .catch(() => {});
  } catch {
    // Ignore when sidePanel API is unavailable
  }
}

export async function syncReminderAlarm(now?: Date): Promise<void> {
  try {
    if (typeof chrome === 'undefined' || !chrome.alarms) return;
    const nextWhen = await getNextReminderTriggerTimestamp(now);
    if (nextWhen === null) {
      await chrome.alarms.clear?.(REMINDER_ALARM_NAME);
    } else {
      await chrome.alarms.create?.(REMINDER_ALARM_NAME, {
        when: Math.max(Date.now() + 1000, nextWhen),
      });
    }
  } catch {
    // Ignore reminder alarm scheduling failures
  }
}

export async function syncDynamicAlarms(
  manifest: Awaited<ReturnType<typeof loadCachedChannelsManifest>>
): Promise<void> {
  try {
    if (typeof chrome === 'undefined' || !chrome.alarms) return;
    const rawPulse = Number(manifest?.pollIntervals?.pulseMinutes ?? 5);
    const pulseMinutes = Number.isFinite(rawPulse)
      ? Math.min(60, Math.max(2, Math.round(rawPulse)))
      : 5;

    const existingPulse = await chrome.alarms.get?.(ALARM_NAME);
    if (!existingPulse || existingPulse.periodInMinutes !== pulseMinutes) {
      const jitterMs = Math.floor(Math.random() * 5000);
      await chrome.alarms.create?.(ALARM_NAME, {
        when: Date.now() + pulseMinutes * 60_000 + jitterMs,
        periodInMinutes: pulseMinutes,
      });
    }
    const existingChannels = await chrome.alarms.get?.(CHANNELS_ALARM_NAME);
    if (existingChannels) {
      await chrome.alarms.clear?.(CHANNELS_ALARM_NAME);
    }
  } catch {
    // Ignore dynamic alarm update errors
  }
}

export async function ensureAlarm(): Promise<void> {
  try {
    const [manifest, stored] = await Promise.all([
      loadCachedChannelsManifest().catch(() => null),
      chrome.storage?.local?.get?.([CHANNELS_LAST_CHECKED_KEY]).catch(() => ({})),
    ]);
    const prevChecked = Number(
      (stored as Record<string, unknown> | undefined)?.[CHANNELS_LAST_CHECKED_KEY] ?? 0
    );
    if (!Number.isFinite(prevChecked) || prevChecked <= 0) {
      await chrome.storage?.local
        ?.set?.({ [CHANNELS_LAST_CHECKED_KEY]: Date.now() })
        .catch(() => {});
    }
    await syncDynamicAlarms(manifest);
    await syncReminderAlarm();
  } catch {
    // Ignore alarm registration failures
  }
}

export async function pollUpdates(): Promise<void> {
  return runPollUpdates({
    syncReminderAlarm,
    syncDynamicAlarms,
  });
}

export function handleUiPrefsStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  if (areaName !== 'local') return;
  if (USER_PREFS_STORAGE_KEY in changes || NOTIF_UNREAD_COUNT_KEY in changes) {
    void syncActionBadge();
  }
  if (!(UI_PREFS_KEY in changes)) return;
  const change = changes[UI_PREFS_KEY];
  const wasEnabled = shouldPollDeals(change.oldValue);
  const isEnabled = shouldPollDeals(change.newValue);
  if (!isEnabled) {
    void chrome.action?.setBadgeText?.({ text: '' });
    return;
  }
  if (!wasEnabled && isEnabled) {
    void pollUpdates();
  }
}

export function handleTabFreezerPrefsStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  if (areaName !== 'local' || !(TAB_FREEZER_PREFS_STORAGE_KEY in changes)) return;
  const prev = sanitizeTabFreezerPrefs(changes[TAB_FREEZER_PREFS_STORAGE_KEY].oldValue);
  const next = sanitizeTabFreezerPrefs(changes[TAB_FREEZER_PREFS_STORAGE_KEY].newValue);
  if (prev.autoFreezeMinutes !== next.autoFreezeMinutes) {
    void syncTabFreezerAlarm();
  }
}

export function handleBackgroundStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
): void {
  handleUiPrefsStorageChange(changes, areaName);
  handleTabFreezerPrefsStorageChange(changes, areaName);
  if (
    areaName === 'local' &&
    (LOCAL_REMINDERS_KEY in changes ||
      LOCAL_REMINDER_DAILY_DONE_KEY in changes ||
      LOCAL_REMINDER_FIRED_KEY in changes)
  ) {
    void syncReminderAlarm();
  }
}

ensureSidePanel();

if (typeof chrome !== 'undefined') {
  const handlePermissionsChanged = (perms?: chrome.permissions.Permissions) => {
    if (isTabsPermissionChangeEvent(perms)) {
      void syncTabFreezerBackground();
    }
  };

  chrome.runtime?.onInstalled?.addListener(() => {
    ensureSidePanel();
    registerTranslateContextMenus();
    void chrome.storage?.local?.remove?.(CWS_PENDING_UPDATE_KEY);
    void ensureAlarm();
    void pollUpdates();
    void syncTabFreezerBackground();
    void refreshChannelsManifestAndAlarms(syncDynamicAlarms);
  });

  chrome.runtime?.onStartup?.addListener(() => {
    ensureSidePanel();
    registerTranslateContextMenus();
    void ensureAlarm();
    void pollUpdates();
    void syncTabFreezerBackground();
    void refreshChannelsManifestAndAlarms(syncDynamicAlarms);
  });

  chrome.contextMenus?.onClicked?.addListener((info, tab) => {
    void handleTranslateContextMenuClick(info, tab);
  });

  chrome.runtime?.onUpdateAvailable?.addListener((details) => {
    const version = String(details?.version ?? '').trim();
    if (version) {
      void chrome.storage?.local?.set?.({ [CWS_PENDING_UPDATE_KEY]: version });
    }
  });

  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      void pollUpdates();
    } else if (alarm.name === CHANNELS_ALARM_NAME) {
      void refreshChannelsManifestAndAlarms(syncDynamicAlarms);
    } else if (alarm.name === REMINDER_ALARM_NAME) {
      void checkDueLocalReminders().then(async (added) => {
        if (added.length > 0) await syncActionBadge();
        await syncReminderAlarm();
      });
    } else if (alarm.name === TAB_FREEZER_ALARM_NAME) {
      void runTabFreezerSweep();
    }
  });

  chrome.notifications?.onClicked?.addListener((notificationId) => {
    void handleNotificationClicked(notificationId);
  });

  chrome.storage?.onChanged?.addListener(handleBackgroundStorageChange);
  chrome.permissions?.onAdded?.addListener?.(handlePermissionsChanged);
  chrome.permissions?.onRemoved?.addListener?.(handlePermissionsChanged);
  void bootstrapTabFreezerBackground();

  chrome.runtime?.onMessage?.addListener(
    createRuntimeMessageHandler({ pollUpdates, syncDynamicAlarms })
  );
}
