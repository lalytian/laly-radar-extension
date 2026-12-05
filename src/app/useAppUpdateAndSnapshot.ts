import { useCallback, useMemo, useState } from 'react';
import type React from 'react';
import { getValidAccessToken } from '../lib/auth';
import { uploadBrowserSnapshot, wipeCloudBrowserSnapshots } from '../lib/browserSnapshot';
import { openExternalUrl } from '../lib/format';
import {
  mergeUserPreferences,
  saveUserPreferences,
  type UserPreferences,
} from '../lib/preferences';
import {
  checkExtensionUpdate,
  dismissUpdateVersion,
  getInstalledVersion,
  type UpdateCheckResult,
} from '../lib/updateCheck';
import type { AuthSession, Lang } from '../types/radar';
import type { UiTouchedFlags } from './types';

export interface UseAppUpdateAndSnapshotOptions {
  lang: Lang;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  userPrefsRef: React.MutableRefObject<UserPreferences>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  setUserPrefs: React.Dispatch<React.SetStateAction<UserPreferences>>;
}

export function useAppUpdateAndSnapshot({
  lang,
  authSessionRef,
  userPrefsRef,
  uiTouchedRef,
  setUserPrefs,
}: UseAppUpdateAndSnapshotOptions) {
  const installedVersion = useMemo(() => getInstalledVersion(), []);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState('');
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateStatusNote, setUpdateStatusNote] = useState<'latest' | 'found' | 'error' | null>(
    null
  );

  const [syncingSnapshot, setSyncingSnapshot] = useState(false);
  const [lastSnapshotSyncAt, setLastSnapshotSyncAt] = useState<string | null>(null);
  const [snapshotStatusMsg, setSnapshotStatusMsg] = useState<string | null>(null);

  const handleSyncSnapshotNow = useCallback(async () => {
    setSyncingSnapshot(true);
    setSnapshotStatusMsg(null);
    try {
      const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
      const outcome = await uploadBrowserSnapshot(jwt, userPrefsRef.current, installedVersion);
      if (outcome.ok) {
        setLastSnapshotSyncAt(outcome.syncedAt ?? new Date().toISOString());
        setSnapshotStatusMsg(
          lang === 'zh'
            ? `已同步 ${outcome.uploadedCount ?? 0} 条（过滤 ${outcome.filteredCount ?? 0} 条隐私链接）`
            : `Synced ${outcome.uploadedCount ?? 0} items`
        );
      } else {
        setSnapshotStatusMsg(
          lang === 'zh'
            ? `同步未完成：${outcome.reason ?? '未知原因'}`
            : `Sync skipped: ${outcome.reason}`
        );
      }
    } finally {
      setSyncingSnapshot(false);
    }
  }, [authSessionRef, userPrefsRef, installedVersion, lang]);

  const handleWipeCloudSnapshots = useCallback(async () => {
    setSyncingSnapshot(true);
    try {
      const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
      const res = await wipeCloudBrowserSnapshots(jwt);
      if (res.ok) {
        setLastSnapshotSyncAt(null);
        setUserPrefs((prev) =>
          mergeUserPreferences(prev, { bookmarkSync: { cloudSyncEnabled: false } })
        );
        void saveUserPreferences({ bookmarkSync: { cloudSyncEnabled: false } });
        setSnapshotStatusMsg(
          lang === 'zh'
            ? `已清空云端快照${typeof res.deletedCount === 'number' ? `（${res.deletedCount} 条）` : ''}（本地书签不受影响）`
            : `Cloud snapshots wiped${typeof res.deletedCount === 'number' ? ` (${res.deletedCount})` : ''}`
        );
      } else {
        setSnapshotStatusMsg(lang === 'zh' ? '云端接口暂未就绪' : 'Cloud endpoint unavailable');
      }
    } finally {
      setSyncingSnapshot(false);
    }
  }, [authSessionRef, setUserPrefs, lang]);

  const handleManualCheckUpdate = async () => {
    setUpdateChecking(true);
    setUpdateStatusNote(null);
    try {
      const info = await checkExtensionUpdate({ forceRefresh: true });
      if (!info) {
        setUpdateStatusNote('error');
        return;
      }
      uiTouchedRef.current.updateInfo = true;
      setUpdateInfo(info);
      if (info.hasUpdate) {
        uiTouchedRef.current.dismissedUpdateVersion = true;
        await dismissUpdateVersion('');
        setDismissedUpdateVersion('');
        setUpdateStatusNote('found');
      } else {
        setUpdateStatusNote('latest');
      }
    } catch {
      setUpdateStatusNote('error');
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleApplyOrOpenUpdate = () => {
    if (!updateInfo) return;
    if (updateInfo.cwsPendingVersion && typeof chrome !== 'undefined' && chrome.runtime?.reload) {
      chrome.runtime.reload();
      return;
    }
    openExternalUrl(
      updateInfo.isCws ? updateInfo.storeUrl : updateInfo.downloadUrl || updateInfo.releaseUrl
    );
  };

  const handleDismissUpdate = () => {
    if (!updateInfo?.latestVersion) return;
    uiTouchedRef.current.dismissedUpdateVersion = true;
    setDismissedUpdateVersion(updateInfo.latestVersion);
    void dismissUpdateVersion(updateInfo.latestVersion);
  };

  return {
    installedVersion,
    updateInfo,
    setUpdateInfo,
    dismissedUpdateVersion,
    setDismissedUpdateVersion,
    updateChecking,
    updateStatusNote,
    syncingSnapshot,
    lastSnapshotSyncAt,
    setLastSnapshotSyncAt,
    snapshotStatusMsg,
    handleSyncSnapshotNow,
    handleWipeCloudSnapshots,
    handleManualCheckUpdate,
    handleApplyOrOpenUpdate,
    handleDismissUpdate,
  };
}
