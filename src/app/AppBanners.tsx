import React from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import type { ChannelsManifestV1 } from '../lib/channelMarket';
import { openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import type { UpdateCheckResult } from '../lib/updateCheck';
import type { Lang, SearchState } from '../types/radar';

export interface AppTopBannersProps {
  lang: Lang;
  updateInfo: UpdateCheckResult | null;
  dismissedUpdateVersion: string;
  activeAnnouncements: NonNullable<ChannelsManifestV1['announcements']>;
  onApplyOrOpenUpdate: () => void;
  onDismissUpdate: () => void;
  onDismissAnnouncement: (id: string) => void;
}

export const AppTopBanners: React.FC<AppTopBannersProps> = ({
  lang,
  updateInfo,
  dismissedUpdateVersion,
  activeAnnouncements,
  onApplyOrOpenUpdate,
  onDismissUpdate,
  onDismissAnnouncement,
}) => {
  return (
    <>
      {updateInfo?.hasUpdate && dismissedUpdateVersion !== updateInfo.latestVersion && (
        <div
          className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-semibold">
              {t(lang, 'updateAvailable')} v{updateInfo.latestVersion}
            </span>
            <span className="shrink-0 text-[10px]" style={{ color: 'var(--muted)' }}>
              ({t(lang, 'updateCurrentPrefix')} v{updateInfo.currentVersion})
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onApplyOrOpenUpdate}
              className="rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {updateInfo.cwsPendingVersion
                ? t(lang, 'updateApplyNow')
                : updateInfo.isCws
                  ? t(lang, 'updateOpenStore')
                  : t(lang, 'updateDownloadZip')}
            </button>
            <button
              type="button"
              onClick={() => openExternalUrl(updateInfo.releaseUrl)}
              className="rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {t(lang, 'updateChangelog')}
            </button>
            <button
              type="button"
              onClick={onDismissUpdate}
              title={t(lang, 'updateDismissTitle')}
              aria-label={t(lang, 'updateDismissTitle')}
              className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:opacity-75"
              style={{ color: 'var(--muted)' }}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {activeAnnouncements.length > 0 && (
        <div
          data-testid="market-announcement-banner"
          className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            background: activeAnnouncements[0].level === 'warn' ? 'var(--warn-bg)' : 'var(--soft)',
            borderColor: 'var(--line)',
            color: activeAnnouncements[0].level === 'warn' ? 'var(--warn-fg)' : 'var(--accent)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (activeAnnouncements[0].actionUrl) {
                openExternalUrl(activeAnnouncements[0].actionUrl);
              }
            }}
            className="min-w-0 truncate text-left font-medium cursor-pointer hover:underline"
          >
            {activeAnnouncements[0][lang]}
          </button>
          {activeAnnouncements[0].dismissible && (
            <button
              type="button"
              data-testid="market-announcement-dismiss"
              onClick={() => onDismissAnnouncement(activeAnnouncements[0].id)}
              aria-label={lang === 'zh' ? '关闭公告' : 'Dismiss'}
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </>
  );
};

export interface SearchOverlayBannerProps {
  lang: Lang;
  searchState: NonNullable<SearchState>;
  onClearSearch: () => void;
}

export const SearchOverlayBanner: React.FC<SearchOverlayBannerProps> = ({
  lang,
  searchState,
  onClearSearch,
}) => {
  return (
    <div
      className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-2"
      style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
    >
      <span className="truncate text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
        {searchState.mode === 'pool'
          ? `${t(lang, 'poolBannerPrefix')}「${searchState.sourceLabel}」${t(lang, 'poolBannerMid')} "${searchState.query}"：${searchState.cards.length} ${t(lang, 'poolBannerUnit')}${searchState.notice ? ` · ${searchState.notice}` : ''}`
          : searchState.mode === 'penetrate'
            ? `${t(lang, 'penetrateBannerPrefix')} "${searchState.query}"：${
                searchState.loading
                  ? t(lang, 'penetrateSearching')
                  : `${searchState.data?.total ?? 0} ${t(lang, 'penetrateHitsUnit')}`
              }`
            : `${t(lang, 'githubBannerPrefix')} "${searchState.query}"：${
                searchState.loading
                  ? t(lang, 'githubSearching')
                  : `${t(lang, 'githubTotalPrefix')} ${searchState.total}`
              }`}
      </span>
      <button
        type="button"
        onClick={onClearSearch}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
        style={{
          background: 'var(--paper)',
          borderColor: 'var(--line)',
          color: 'var(--ink)',
        }}
      >
        <X className="h-3 w-3" />
        {t(lang, 'clearSearch')}
      </button>
    </div>
  );
};

export interface CachedErrorBannerProps {
  lang: Lang;
  errorMessage: string;
  onRetry: () => void;
}

export const CachedErrorBanner: React.FC<CachedErrorBannerProps> = ({
  lang,
  errorMessage,
  onRetry,
}) => (
  <div
    className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
    style={{
      background: 'var(--warn-bg)',
      borderColor: 'var(--line)',
      color: 'var(--warn-fg)',
    }}
  >
    <span className="min-w-0 truncate">
      {lang === 'zh'
        ? `刷新失败（当前展示缓存）：${errorMessage}`
        : `Refresh failed (cached): ${errorMessage}`}
    </span>
    <button
      type="button"
      onClick={onRetry}
      className="shrink-0 rounded border px-2 py-0.5 font-semibold cursor-pointer"
      style={{
        background: 'var(--paper)',
        borderColor: 'var(--line)',
        color: 'var(--ink)',
      }}
    >
      {lang === 'zh' ? '重试' : 'Retry'}
    </button>
  </div>
);
