import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Search,
  GitBranch,
  ChevronUp,
  ChevronDown,
  KeyRound,
  Eye,
  EyeOff,
  UserCircle2,
  LogOut,
  RotateCw,
  ShieldCheck,
  X,
  CalendarDays,
  LayoutGrid,
} from 'lucide-react';
import { getSearchEngines } from '../adapters/githubSearch';
import { storageGet, storageSet } from '../lib/cache';
import { formatCacheAge, formatVendorInitial, openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import type { AuthProvider, AuthSession, Lang, MainTabId, SearchEngineId } from '../types/radar';
import type { UpdateCheckResult } from '../lib/updateCheck';
import { TabCatalogPanel } from './TabCatalogPanel';

export const LALY_PORTAL_URL = 'https://lalyvip.com/';
export const LALY_GITHUB_URL = 'https://github.com/lalytian/laly-radar-extension';
export const CATALOG_SEEN_DATE_KEY = 'laly_radar_catalog_seen_date';

/** Returns local YYYY-MM-DD key so catalog click suppression resets cleanly each calendar day. */
export function getCatalogLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isCatalogSeenToday(savedDate: unknown, now = new Date()): boolean {
  return typeof savedDate === 'string' && savedDate === getCatalogLocalDateKey(now);
}

export interface ToolbarLayoutInput {
  rowWidth: number;
  lang: Lang;
  catalogOpen: boolean;
  hasClaimBadge: boolean;
  showTokenTool: boolean;
}

export interface ToolbarLayoutFlags {
  showAccountLabel: boolean;
  showCatalogLabel: boolean;
  showSearchLabel: boolean;
}

/** 根据顶部工具栏实时可用宽度计算各按钮是否展示文字标签，确保窄屏始终单行纯图标不换行。 */
export function computeToolbarLayout({
  rowWidth,
  lang,
  catalogOpen,
  hasClaimBadge,
  showTokenTool,
}: ToolbarLayoutInput): ToolbarLayoutFlags {
  const baseRightWidth =
    24 + // catalog icon
    24 + // pet icon
    (hasClaimBadge ? 40 : 24) + // calendar
    24 + // portal logo
    24 + // github logo
    (showTokenTool ? 28 : 0) + // optional token button + gap
    32 + // lang switch
    24 + // search icon
    24 + // refresh icon
    28; // button gaps

  const accountIconWidth = 30;
  const accountLabelExtra = lang === 'zh' ? 46 : 54;
  const catalogLabelExtra = lang === 'zh' ? 56 : 64;
  const searchLabelExtra = lang === 'zh' ? 40 : 50;

  const showCatalogLabel =
    catalogOpen && rowWidth >= baseRightWidth + accountIconWidth + catalogLabelExtra;
  const usedAfterCatalog =
    baseRightWidth + accountIconWidth + (showCatalogLabel ? catalogLabelExtra : 0);
  const showAccountLabel = rowWidth >= usedAfterCatalog + accountLabelExtra;
  const usedAfterAccount = usedAfterCatalog + (showAccountLabel ? accountLabelExtra : 0);
  const showSearchLabel = rowWidth >= usedAfterAccount + searchLabelExtra;

  return {
    showAccountLabel,
    showCatalogLabel,
    showSearchLabel,
  };
}

interface TopSearchHeaderProps {
  lang: Lang;
  onToggleLang: () => void;
  cacheFetchedAt: number | null;
  loading: boolean;
  onRefresh: () => void;
  mainQuery: string;
  onMainQueryChange: (val: string) => void;
  searchEngine: SearchEngineId;
  onSearchEngineChange: (engine: SearchEngineId) => void;
  onMainSearch: () => void;
  githubQuery: string;
  onGithubQueryChange: (val: string) => void;
  onGithubSearch: () => void;
  searchCollapsed: boolean;
  onToggleSearchCollapsed: () => void;
  hasActiveSearch: boolean;
  radarToken: string;
  operatorName: string;
  onSaveRadarSettings: (token: string, operator: string) => void;
  authSession: AuthSession | null;
  authBusy: boolean;
  authError: string | null;
  onLogin: (provider: AuthProvider) => void;
  onLogout: () => void;
  onRefreshAuth: () => void;
  onClearAuthError: () => void;
  calendarOpen: boolean;
  todayClaimCount: number;
  onToggleCalendar: () => void;
  installedVersion: string;
  updateInfo: UpdateCheckResult | null;
  updateChecking: boolean;
  updateStatusNote: 'latest' | 'found' | 'error' | null;
  onCheckUpdate: () => void;
  onOpenUpdateRelease: () => void;
  petEnabled: boolean;
  onTogglePet: () => void;
  enabledTabs: MainTabId[];
  activeTab: MainTabId;
  prefsLoaded?: boolean;
  onToggleTab: (tabId: MainTabId) => void;
  onMoveTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onResetDefaultTabs: () => void;
  onSelectAllTabs: () => void;
}

export const TopSearchHeader: React.FC<TopSearchHeaderProps> = ({
  lang,
  onToggleLang,
  cacheFetchedAt,
  loading,
  onRefresh,
  mainQuery,
  onMainQueryChange,
  searchEngine,
  onSearchEngineChange,
  onMainSearch,
  githubQuery,
  onGithubQueryChange,
  onGithubSearch,
  searchCollapsed,
  onToggleSearchCollapsed,
  hasActiveSearch,
  radarToken,
  operatorName,
  onSaveRadarSettings,
  authSession,
  authBusy,
  authError,
  onLogin,
  onLogout,
  onRefreshAuth,
  onClearAuthError,
  calendarOpen,
  todayClaimCount,
  onToggleCalendar,
  installedVersion,
  updateInfo,
  updateChecking,
  updateStatusNote,
  onCheckUpdate,
  onOpenUpdateRelease,
  petEnabled,
  onTogglePet,
  enabledTabs,
  activeTab,
  prefsLoaded = true,
  onToggleTab,
  onMoveTab,
  onResetDefaultTabs,
  onSelectAllTabs,
}) => {
  const engines = getSearchEngines(lang);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'token' | 'account' | 'catalog'>('none');
  const [catalogSeenLoaded, setCatalogSeenLoaded] = useState(false);
  const [catalogSeenToday, setCatalogSeenToday] = useState(false);
  const [showCatalogHint, setShowCatalogHint] = useState(false);
  const [tokenDraft, setTokenDraft] = useState(radarToken);
  const [operatorDraft, setOperatorDraft] = useState(operatorName);
  const [showToken, setShowToken] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [portalLogoFailed, setPortalLogoFailed] = useState(false);

  const portalLogoSrc =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('icons/icon32.png')
      : './icons/icon32.png';

  useEffect(() => {
    setTokenDraft(radarToken);
    setOperatorDraft(operatorName);
  }, [radarToken, operatorName]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [authSession?.user?.avatar_url]);

  useEffect(() => {
    let cancelled = false;
    void storageGet<string>(CATALOG_SEEN_DATE_KEY).then((saved) => {
      if (cancelled) return;
      setCatalogSeenToday(isCatalogSeenToday(saved));
      setCatalogSeenLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeDrawer !== 'catalog') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveDrawer('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDrawer]);

  useEffect(() => {
    if (!catalogSeenLoaded || catalogSeenToday || activeDrawer !== 'none') {
      setShowCatalogHint(false);
      return;
    }

    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerHint = () => {
      setShowCatalogHint(true);
      if (hideTimer !== null) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        hideTimer = null;
        setShowCatalogHint(false);
      }, 3400);
    };

    const initialTimer = setTimeout(triggerHint, 3000);
    const repeatInterval = setInterval(triggerHint, 20000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(repeatInterval);
      if (hideTimer !== null) clearTimeout(hideTimer);
    };
  }, [catalogSeenLoaded, catalogSeenToday, activeDrawer]);

  const handleMainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onMainSearch();
  };

  const handleGithubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGithubSearch();
  };

  const handleTokenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveRadarSettings(tokenDraft.trim(), operatorDraft.trim() || 'operator');
    setActiveDrawer('none');
  };

  const hasToken = Boolean(radarToken.trim());
  const isSignedIn = Boolean(authSession?.user);
  const showTokenTool = authSession?.user?.role === 'admin' || hasToken;
  const prevSignedInRef = useRef<boolean>(isSignedIn);
  const toolbarRowRef = useRef<HTMLDivElement | null>(null);
  const [rowWidth, setRowWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(0, window.innerWidth - 24) : 366
  );

  useEffect(() => {
    const el = toolbarRowRef.current;
    if (!el) return;

    const updateWidth = (nextWidth: number) => {
      if (Number.isFinite(nextWidth) && nextWidth > 0) {
        const rounded = Math.round(nextWidth);
        setRowWidth((prev) => (prev === rounded ? prev : rounded));
      }
    };

    updateWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateWidth(entry.contentRect.width);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const handleResize = () => updateWidth(el.getBoundingClientRect().width);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!prevSignedInRef.current && isSignedIn) {
      setActiveDrawer('none');
    }
    prevSignedInRef.current = isSignedIn;
  }, [isSignedIn]);

  const toolbarLayout = computeToolbarLayout({
    rowWidth,
    lang,
    catalogOpen: activeDrawer === 'catalog',
    hasClaimBadge: todayClaimCount > 0,
    showTokenTool,
  });
  const mainPlaceholder =
    searchEngine === 'pool'
      ? t(lang, 'mainSearchPlaceholderPool')
      : searchEngine === 'penetrate'
        ? t(lang, 'mainSearchPlaceholderPenetrate')
        : t(lang, 'mainSearchPlaceholderExt');

  return (
    <header
      className="relative z-30 shrink-0 border-b px-3 pt-2 pb-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        ref={toolbarRowRef}
        data-testid="toolbar-row"
        className={`relative z-30 flex flex-nowrap items-center justify-between gap-1.5 ${
          searchCollapsed && activeDrawer === 'none' ? '' : 'mb-2'
        }`}
      >
        <button
          type="button"
          data-testid="toolbar-account-btn"
          onClick={() => {
            onClearAuthError();
            setActiveDrawer((d) => (d === 'account' ? 'none' : 'account'));
          }}
          title={
            isSignedIn
              ? `${authSession!.user.display_name}`
              : t(lang, 'authAccountTitle')
          }
          aria-label={t(lang, 'authAccountTitle')}
          className={`inline-flex h-6 items-center rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
            toolbarLayout.showAccountLabel
              ? 'min-w-0 max-w-[110px] min-[390px]:max-w-[155px] gap-1.5 px-1.5'
              : 'w-6 shrink-0 justify-center px-0'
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
                  onError={() => setAvatarFailed(true)}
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

        <div data-testid="toolbar-actions" className="flex items-center gap-1 shrink-0">
          {(() => {
            const isBursting =
              showCatalogHint && activeDrawer === 'none' && !catalogSeenToday;
            const highlightCatalog = activeDrawer === 'catalog' || !catalogSeenToday;
            return (
              <button
                type="button"
                data-testid="toolbar-tab-catalog"
                aria-expanded={activeDrawer === 'catalog'}
                aria-label={t(lang, 'tabCatalogTitle')}
                title={t(lang, 'tabCatalogTitle')}
                onClick={() => {
                  if (!catalogSeenToday) {
                    setCatalogSeenToday(true);
                    setShowCatalogHint(false);
                    void storageSet(CATALOG_SEEN_DATE_KEY, getCatalogLocalDateKey());
                  }
                  setActiveDrawer((d) => (d === 'catalog' ? 'none' : 'catalog'));
                }}
                className={`relative inline-flex h-6 items-center justify-center rounded-md border text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] ${
                  toolbarLayout.showCatalogLabel ? 'gap-1 px-1.5' : 'w-6 px-0'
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
            );
          })()}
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
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer"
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
            onClick={onToggleCalendar}
            title={t(lang, 'calendarBtnTitle')}
            aria-label={t(lang, 'calendarBtnTitle')}
            className={`inline-flex h-6 items-center justify-center gap-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
              todayClaimCount > 0 ? 'px-1.5' : 'w-6'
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
          <a
            data-testid="toolbar-portal-link"
            href={LALY_PORTAL_URL}
            onClick={(e) => {
              e.preventDefault();
              openExternalUrl(LALY_PORTAL_URL);
            }}
            title={t(lang, 'portalLinkTitle')}
            aria-label={t(lang, 'portalLinkTitle')}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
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
                onError={() => setPortalLogoFailed(true)}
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
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer hover:border-[var(--accent)]"
            style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
          </a>
          {showTokenTool && (
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'token' ? 'none' : 'token'))}
              title={hasToken ? t(lang, 'penetrateTokenSaved') : t(lang, 'penetrateTokenUnset')}
              aria-label={t(lang, 'penetrateTokenUnset')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer"
              style={{
                borderColor:
                  hasToken || activeDrawer === 'token' ? 'var(--accent)' : 'var(--line)',
                background:
                  hasToken || activeDrawer === 'token' ? 'var(--soft)' : 'var(--bg)',
                color:
                  hasToken || activeDrawer === 'token' ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLang}
            title={t(lang, 'switchLangTitle')}
            aria-label={t(lang, 'switchLangTitle')}
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1.5 text-[11px] font-semibold transition-colors cursor-pointer hover:border-[var(--accent)]"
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
              toolbarLayout.showSearchLabel ? 'gap-0.5 px-1.5' : 'w-6 px-0'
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
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--ink)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 频道自选抽屉 */}
      {activeDrawer === 'catalog' && (
        <TabCatalogPanel
          lang={lang}
          enabledTabs={enabledTabs}
          activeTab={activeTab}
          prefsLoaded={prefsLoaded}
          onToggleTab={onToggleTab}
          onMoveTab={onMoveTab}
          onResetDefault={onResetDefaultTabs}
          onSelectAll={onSelectAllTabs}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {/* 账号登录抽屉 */}
      {activeDrawer === 'account' && (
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
                      onError={() => setAvatarFailed(true)}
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
                  onClick={() => setActiveDrawer('none')}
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
                  onClick={() => setActiveDrawer('none')}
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
      )}

      {/* Token 配置折叠区 */}
      {activeDrawer === 'token' && (
        <form
          onSubmit={handleTokenSubmit}
          className="mb-2 rounded-lg border p-2 space-y-1.5"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
              {t(lang, 'penetrateTokenUnset')}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                {showToken ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                title={t(lang, 'collapse')}
                aria-label={t(lang, 'collapse')}
                className="inline-flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer hover:bg-[var(--soft)]"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <input
              type={showToken ? 'text' : 'password'}
              value={tokenDraft}
              onChange={(e) => setTokenDraft(e.target.value)}
              placeholder={t(lang, 'penetrateTokenPlaceholder')}
              className="h-6.5 flex-1 min-w-0 rounded border px-2 text-[11.5px] outline-none"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
            <input
              type="text"
              value={operatorDraft}
              onChange={(e) => setOperatorDraft(e.target.value)}
              placeholder={t(lang, 'penetrateOperatorLabel')}
              className="h-6.5 w-20 shrink-0 rounded border px-1.5 text-[11.5px] outline-none"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            {hasToken && (
              <button
                type="button"
                onClick={() => {
                  setTokenDraft('');
                  onSaveRadarSettings('', operatorDraft.trim() || 'operator');
                }}
                className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--muted)',
                }}
              >
                {t(lang, 'penetrateClear')}
              </button>
            )}
            <button
              type="submit"
              className="rounded px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {t(lang, 'penetrateSave')}
            </button>
          </div>
        </form>
      )}

      {!searchCollapsed && (
        <>
          <form onSubmit={handleMainSubmit} className="mb-1.5 flex items-center gap-1">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--muted)' }}
              />
              <input
                type="text"
                value={mainQuery}
                onChange={(e) => onMainQueryChange(e.target.value)}
                placeholder={mainPlaceholder}
                className="h-7 w-full rounded-md border pl-7 pr-2 text-[12px] outline-none focus:ring-1"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            <select
              value={searchEngine}
              onChange={(e) => onSearchEngineChange(e.target.value as SearchEngineId)}
              aria-label={t(lang, 'searchEngineAria')}
              className="h-7 shrink-0 rounded-md border px-1.5 text-[11.5px] font-medium outline-none cursor-pointer"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {engines.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-7 shrink-0 rounded-md px-2.5 text-[11.5px] font-semibold cursor-pointer"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {t(lang, 'searchBtn')}
            </button>
          </form>

          <form onSubmit={handleGithubSubmit} className="flex items-center gap-1">
            <div className="relative flex-1 min-w-0">
              <GitBranch
                className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--muted)' }}
              />
              <input
                type="text"
                value={githubQuery}
                onChange={(e) => onGithubQueryChange(e.target.value)}
                placeholder={t(lang, 'githubSearchPlaceholder')}
                className="h-7 w-full rounded-md border pl-7 pr-2 text-[12px] outline-none focus:ring-1"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            <button
              type="submit"
              className="h-7 shrink-0 rounded-md border px-2.5 text-[11.5px] font-semibold cursor-pointer"
              style={{
                background: 'var(--soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              {t(lang, 'githubSearchBtn')}
            </button>
          </form>
        </>
      )}
    </header>
  );
};
