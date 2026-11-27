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
} from 'lucide-react';
import { getSearchEngines } from '../adapters/githubSearch';
import { formatCacheAge, formatVendorInitial } from '../lib/format';
import { t } from '../lib/i18n';
import type { AuthProvider, AuthSession, Lang, SearchEngineId } from '../types/radar';
import type { UpdateCheckResult } from '../lib/updateCheck';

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
}) => {
  const engines = getSearchEngines(lang);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'token' | 'account'>('none');
  const [tokenDraft, setTokenDraft] = useState(radarToken);
  const [operatorDraft, setOperatorDraft] = useState(operatorName);
  const [showToken, setShowToken] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setTokenDraft(radarToken);
    setOperatorDraft(operatorName);
  }, [radarToken, operatorName]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [authSession?.user?.avatar_url]);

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

  useEffect(() => {
    if (!prevSignedInRef.current && isSignedIn) {
      setActiveDrawer('none');
    }
    prevSignedInRef.current = isSignedIn;
  }, [isSignedIn]);
  const mainPlaceholder =
    searchEngine === 'pool'
      ? t(lang, 'mainSearchPlaceholderPool')
      : searchEngine === 'penetrate'
        ? t(lang, 'mainSearchPlaceholderPenetrate')
        : t(lang, 'mainSearchPlaceholderExt');

  return (
    <header
      className="shrink-0 border-b px-3 pt-2 pb-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        className={`flex items-center justify-between gap-1.5 ${
          searchCollapsed && activeDrawer === 'none' ? '' : 'mb-2'
        }`}
      >
        <button
          type="button"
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
          className="inline-flex h-6 min-w-0 max-w-[155px] items-center gap-1.5 rounded-md border px-1.5 text-[11px] font-medium transition-colors cursor-pointer"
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
              <span className="truncate font-semibold">
                {authSession!.user.display_name}
              </span>
            </>
          ) : (
            <>
              <UserCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(lang, 'authSignIn')}</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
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
            onClick={onToggleSearchCollapsed}
            title={searchCollapsed ? t(lang, 'expandSearchTitle') : t(lang, 'collapseSearchTitle')}
            aria-label={
              searchCollapsed ? t(lang, 'expandSearchTitle') : t(lang, 'collapseSearchTitle')
            }
            className="inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 text-[11px] font-medium transition-colors cursor-pointer"
            style={{
              borderColor: searchCollapsed && hasActiveSearch ? 'var(--accent)' : 'var(--line)',
              background: searchCollapsed && hasActiveSearch ? 'var(--soft)' : 'var(--bg)',
              color: searchCollapsed && hasActiveSearch ? 'var(--accent)' : 'var(--ink)',
            }}
          >
            {searchCollapsed ? (
              <>
                <Search className="h-3 w-3" />
                <span>{t(lang, 'expandSearch')}</span>
                <ChevronDown className="h-3 w-3" />
              </>
            ) : (
              <>
                <span>{t(lang, 'collapseSearch')}</span>
                <ChevronUp className="h-3 w-3" />
              </>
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
