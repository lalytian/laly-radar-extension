import React from 'react';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Languages,
  LayoutGrid,
  RefreshCw,
  Search,
  UserCircle2,
} from 'lucide-react';
import { formatCacheAge, formatVendorInitial, openExternalUrl } from '../../lib/format';
import { t } from '../../lib/i18n';
import type { AuthSession, Lang } from '../../types/radar';
import {
  LALY_GITHUB_URL,
  LALY_PORTAL_URL,
  type ToolbarLayoutFlags,
} from './toolbarLayout';

export type HeaderDrawerMode = 'none' | 'account' | 'catalog' | 'notifications' | 'translate';

interface HeaderToolbarRowProps {
  toolbarRowRef: React.RefObject<HTMLDivElement | null>;
  lang: Lang;
  toolbarLayout: ToolbarLayoutFlags;
  activeDrawer: HeaderDrawerMode;
  searchCollapsed: boolean;
  hasActiveSearch: boolean;
  isSignedIn: boolean;
  authSession: AuthSession | null;
  avatarFailed: boolean;
  portalLogoFailed: boolean;
  portalLogoSrc: string;
  catalogSeenToday: boolean;
  showCatalogHint: boolean;
  petEnabled: boolean;
  notifUnreadCount: number;
  calendarOpen: boolean;
  todayClaimCount: number;
  loading: boolean;
  cacheFetchedAt: number | null;
  onAvatarError: () => void;
  onPortalLogoError: () => void;
  onToggleAccountDrawer: () => void;
  onToggleCatalogDrawer: () => void;
  onTogglePet: () => void;
  onToggleNotificationsDrawer: () => void;
  onToggleTranslateDrawer: () => void;
  onToggleCalendar: () => void;
  onToggleLang: () => void;
  onToggleSearchCollapsed: () => void;
  onRefresh: () => void;
}

export const HeaderToolbarRow: React.FC<HeaderToolbarRowProps> = ({
  toolbarRowRef,
  lang,
  toolbarLayout,
  activeDrawer,
  searchCollapsed,
  hasActiveSearch,
  isSignedIn,
  authSession,
  avatarFailed,
  portalLogoFailed,
  portalLogoSrc,
  catalogSeenToday,
  showCatalogHint,
  petEnabled,
  notifUnreadCount,
  calendarOpen,
  todayClaimCount,
  loading,
  cacheFetchedAt,
  onAvatarError,
  onPortalLogoError,
  onToggleAccountDrawer,
  onToggleCatalogDrawer,
  onTogglePet,
  onToggleNotificationsDrawer,
  onToggleTranslateDrawer,
  onToggleCalendar,
  onToggleLang,
  onToggleSearchCollapsed,
  onRefresh,
}) => {
  const isBursting = showCatalogHint && activeDrawer === 'none' && !catalogSeenToday;
  const highlightCatalog = activeDrawer === 'catalog' || !catalogSeenToday;

  return (
    <div
      ref={toolbarRowRef}
      data-testid="toolbar-row"
      className={`relative z-40 flex flex-nowrap items-center justify-between gap-1 ${
        searchCollapsed && activeDrawer === 'none' ? '' : 'mb-2'
      }`}
    >
      <button
        type="button"
        data-testid="toolbar-account-btn"
        onClick={onToggleAccountDrawer}
        title={
          isSignedIn
            ? `${authSession!.user.display_name}`
            : t(lang, 'authAccountTitle')
        }
        aria-label={t(lang, 'authAccountTitle')}
        className={`inline-flex h-6 items-center rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
          toolbarLayout.showAccountLabel
            ? 'min-w-0 max-w-[104px] min-[390px]:max-w-[148px] gap-1 px-1.5'
            : 'w-[22px] shrink-0 justify-center px-0'
        }`}
        style={{
          borderColor:
            isSignedIn || activeDrawer === 'account' ? 'var(--accent)' : 'var(--line)',
          background:
            isSignedIn || activeDrawer === 'account' ? 'var(--soft)' : 'var(--bg)',
          color:
            isSignedIn || activeDrawer === 'account' ? 'var(--accent)' : 'var(--ink)',
        }}
      >
        {isSignedIn ? (
          <>
            {authSession!.user.avatar_url && !avatarFailed ? (
              <img
                src={authSession!.user.avatar_url}
                alt=""
                onError={onAvatarError}
                className="h-4 w-4 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {formatVendorInitial(authSession!.user.display_name)}
              </span>
            )}
            {toolbarLayout.showAccountLabel && (
              <span className="truncate font-semibold">
                {authSession!.user.display_name}
              </span>
            )}
          </>
        ) : (
          <>
            <UserCircle2 className="h-3.5 w-3.5 shrink-0" />
            {toolbarLayout.showAccountLabel && (
              <span className="truncate">{t(lang, 'authSignIn')}</span>
            )}
          </>
        )}
      </button>

      <div data-testid="toolbar-actions" className="flex items-center gap-[2px] shrink-0">
        <button
          type="button"
          data-testid="toolbar-tab-catalog"
          aria-expanded={activeDrawer === 'catalog'}
          aria-label={t(lang, 'tabCatalogTitle')}
          title={t(lang, 'tabCatalogTitle')}
          onClick={onToggleCatalogDrawer}
          className={`relative inline-flex h-6 items-center justify-center rounded-md border text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] ${
            toolbarLayout.showCatalogLabel ? 'gap-1 px-1.5' : 'w-[22px] px-0'
          } ${
            isBursting
              ? 'laly-catalog-btn-pulse transition-transform hover:scale-105 active:scale-95'
              : 'transition-colors hover:scale-105 active:scale-95'
          }`}
          style={{
            borderColor: highlightCatalog ? 'var(--accent)' : 'var(--line)',
            background: highlightCatalog ? 'var(--soft)' : 'var(--bg)',
            color: highlightCatalog ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          <LayoutGrid
            className={`h-3.5 w-3.5 shrink-0 ${
              isBursting ? 'laly-catalog-icon-pulse' : ''
            }`}
          />
          {!catalogSeenToday && activeDrawer !== 'catalog' && (
            <span
              aria-hidden="true"
              className={`laly-catalog-dot pointer-events-none absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full ${
                isBursting ? 'laly-catalog-dot-active' : ''
              }`}
              style={{ background: 'var(--accent)' }}
            />
          )}
          {toolbarLayout.showCatalogLabel && (
            <span data-testid="toolbar-tab-catalog-label">{t(lang, 'tabCatalogBtn')}</span>
          )}
          {isBursting && (
            <span
              data-testid="toolbar-tab-catalog-hint"
              aria-hidden="true"
              className="laly-catalog-hint-pill"
            >
              {t(lang, 'tabCatalogHint')}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="toolbar-pet-toggle"
          aria-pressed={petEnabled}
          onClick={onTogglePet}
          title={
            lang === 'zh'
              ? petEnabled
                ? '关闭史莱姆宠物（释放内存）'
                : '开启史莱姆宠物'
              : petEnabled
                ? 'Disable Slime Pet (save memory)'
                : 'Enable Slime Pet'
          }
          aria-label={
            lang === 'zh'
              ? petEnabled
                ? '关闭史莱姆宠物（释放内存）'
                : '开启史莱姆宠物'
              : petEnabled
                ? 'Disable Slime Pet (save memory)'
                : 'Enable Slime Pet'
          }
          className="inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer"
          style={{
            borderColor: petEnabled ? 'var(--accent)' : 'var(--line)',
            background: petEnabled ? 'var(--soft)' : 'var(--bg)',
            color: petEnabled ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 3.2c1.1 1.6 1.9 2.4 1.6 3.5h-3.1c-.4-1 .4-1.9 1.5-3.5Z"
              fill="currentColor"
              opacity="0.85"
            />
            <path
              d="M4.5 15.6C4.5 10 7.7 7.4 12 7.4s7.5 2.6 7.5 8.2c0 2.9-3.2 3.9-7.5 3.9s-7.5-1-7.5-3.9Z"
              fill="currentColor"
              fillOpacity="0.2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="9.6" cy="13.5" r="1.2" fill="currentColor" />
            <circle cx="14.4" cy="13.5" r="1.2" fill="currentColor" />
          </svg>
        </button>

        <button
          type="button"
          data-testid="toolbar-notif-bell"
          aria-expanded={activeDrawer === 'notifications'}
          onClick={onToggleNotificationsDrawer}
          title={
            lang === 'zh'
              ? `消息通知中心${notifUnreadCount > 0 ? ` (${notifUnreadCount})` : ''}`
              : `Notifications${notifUnreadCount > 0 ? ` (${notifUnreadCount})` : ''}`
          }
          aria-label={lang === 'zh' ? '消息通知中心' : 'Notifications'}
          className="relative inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            borderColor:
              activeDrawer === 'notifications' || notifUnreadCount > 0
                ? 'var(--accent)'
                : 'var(--line)',
            background:
              activeDrawer === 'notifications' || notifUnreadCount > 0
                ? 'var(--soft)'
                : 'var(--bg)',
            color:
              activeDrawer === 'notifications' || notifUnreadCount > 0
                ? 'var(--accent)'
                : 'var(--ink)',
          }}
        >
          <Bell className="h-3.5 w-3.5 shrink-0" />
          {notifUnreadCount > 0 && (
            <span
              data-testid="toolbar-notif-unread-dot"
              aria-hidden="true"
              className="pointer-events-none absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full"
              style={{ background: '#dc2626' }}
            />
          )}
        </button>

        <button
          type="button"
          data-testid="toolbar-calendar-btn"
          onClick={onToggleCalendar}
          title={t(lang, 'calendarBtnTitle')}
          aria-label={t(lang, 'calendarBtnTitle')}
          className={`inline-flex h-6 items-center justify-center gap-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
            todayClaimCount > 0 ? 'px-1' : 'w-[22px]'
          }`}
          style={{
            borderColor:
              calendarOpen || todayClaimCount > 0 ? 'var(--accent)' : 'var(--line)',
            background:
              calendarOpen ? '#285a40' : todayClaimCount > 0 ? 'var(--soft)' : 'var(--bg)',
            color: calendarOpen ? '#fffefa' : todayClaimCount > 0 ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          {todayClaimCount > 0 && <span className="tabular-nums">{todayClaimCount}</span>}
        </button>

        <button
          type="button"
          data-testid="toolbar-translate-btn"
          aria-expanded={activeDrawer === 'translate'}
          onClick={onToggleTranslateDrawer}
          title={lang === 'zh' ? '快捷翻译 / 双语翻译当前页' : 'Quick Translate / Bilingual Page'}
          aria-label={lang === 'zh' ? '快捷翻译 / 双语翻译当前页' : 'Quick Translate / Bilingual Page'}
          className="inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            borderColor: activeDrawer === 'translate' ? 'var(--accent)' : 'var(--line)',
            background: activeDrawer === 'translate' ? 'var(--soft)' : 'var(--bg)',
            color: activeDrawer === 'translate' ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          <Languages className="h-3.5 w-3.5 shrink-0" />
        </button>

        <a
          data-testid="toolbar-portal-link"
          href={LALY_PORTAL_URL}
          onClick={(e) => {
            e.preventDefault();
            openExternalUrl(LALY_PORTAL_URL);
          }}
          title={t(lang, 'portalLinkTitle')}
          aria-label={t(lang, 'portalLinkTitle')}
          className="inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
        >
          {portalLogoFailed ? (
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              L
            </span>
          ) : (
            <img
              src={portalLogoSrc}
              alt=""
              onError={onPortalLogoError}
              className="h-3.5 w-3.5 rounded-full object-cover"
            />
          )}
        </a>

        <a
          data-testid="toolbar-github-link"
          href={LALY_GITHUB_URL}
          onClick={(e) => {
            e.preventDefault();
            openExternalUrl(LALY_GITHUB_URL);
          }}
          title={t(lang, 'githubLinkTitle')}
          aria-label={t(lang, 'githubLinkTitle')}
          className="inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
        </a>

        <button
          type="button"
          onClick={onToggleLang}
          title={t(lang, 'switchLangTitle')}
          aria-label={t(lang, 'switchLangTitle')}
          className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md border px-1 text-[10.5px] font-semibold transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--accent)' }}
        >
          {t(lang, 'switchLangLabel')}
        </button>

        <button
          type="button"
          data-testid="toolbar-search-toggle"
          onClick={onToggleSearchCollapsed}
          title={searchCollapsed ? t(lang, 'expandSearchTitle') : t(lang, 'collapseSearchTitle')}
          aria-label={
            searchCollapsed ? t(lang, 'expandSearchTitle') : t(lang, 'collapseSearchTitle')
          }
          className={`inline-flex h-6 items-center justify-center rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
            toolbarLayout.showSearchLabel ? 'gap-0.5 px-1.5' : 'w-[22px] px-0'
          }`}
          style={{
            borderColor: searchCollapsed && hasActiveSearch ? 'var(--accent)' : 'var(--line)',
            background: searchCollapsed && hasActiveSearch ? 'var(--soft)' : 'var(--bg)',
            color: searchCollapsed && hasActiveSearch ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          {toolbarLayout.showSearchLabel ? (
            searchCollapsed ? (
              <>
                <Search className="h-3 w-3 shrink-0" />
                <span data-testid="toolbar-search-label">{t(lang, 'expandSearch')}</span>
                <ChevronDown className="h-3 w-3 shrink-0" />
              </>
            ) : (
              <>
                <span data-testid="toolbar-search-label">{t(lang, 'collapseSearch')}</span>
                <ChevronUp className="h-3 w-3 shrink-0" />
              </>
            )
          ) : searchCollapsed ? (
            <Search className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title={`${t(lang, 'refreshTitle')} (${t(lang, 'cacheLabel')}: ${formatCacheAge(cacheFetchedAt, lang)})`}
          aria-label={`${t(lang, 'refreshTitle')} (${t(lang, 'cacheLabel')}: ${formatCacheAge(cacheFetchedAt, lang)})`}
          className="inline-flex h-6 w-[22px] items-center justify-center rounded-md border transition-colors cursor-pointer disabled:opacity-50"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
};
