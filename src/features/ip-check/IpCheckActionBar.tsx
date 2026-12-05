import React from 'react';
import { ArrowRight, Lock, Play, RefreshCw, Search } from 'lucide-react';
import type { IpCheckCopy } from './ipCheckCopy';
import type { IpCheckMode } from './types';

interface IpCheckActionBarProps {
  copy: IpCheckCopy;
  signedIn: boolean;
  busy: boolean;
  loadingBasic: boolean;
  loadingDeep: boolean;
  currentMode: IpCheckMode | null;
  countdownSec: number;
  targetIpDraft: string;
  errorBanner: { text: string; showLogin: boolean } | null;
  onChangeDraft: (val: string) => void;
  onRefreshBasic: () => void;
  onRunDeep: () => void;
  onQueryTarget: () => void;
  onLogin?: () => void;
}

export const IpCheckActionBar: React.FC<IpCheckActionBarProps> = ({
  copy,
  signedIn,
  busy,
  loadingBasic,
  loadingDeep,
  currentMode,
  countdownSec,
  targetIpDraft,
  errorBanner,
  onChangeDraft,
  onRefreshBasic,
  onRunDeep,
  onQueryTarget,
  onLogin,
}) => (
  <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="ip-check-refresh-basic"
          disabled={busy}
          onClick={onRefreshBasic}
          className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <RefreshCw className={`h-3 w-3 ${loadingBasic ? 'animate-spin' : ''}`} />
          <span>{copy.refreshBasicBtn}</span>
        </button>

        <button
          type="button"
          data-testid="ip-check-run-deep"
          disabled={busy || countdownSec > 0}
          onClick={onRunDeep}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {loadingDeep ? (
            <RefreshCw className="h-3 w-3 animate-spin" />
          ) : currentMode === 'deep' ? (
            <RefreshCw className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3 fill-current" />
          )}
          <span>
            {loadingDeep
              ? copy.runningDeepBtn
              : currentMode === 'deep'
                ? copy.rerunDeepBtn
                : copy.runDeepBtn}
          </span>
          {!loadingDeep && <ArrowRight className="h-3 w-3 opacity-80" />}
        </button>
      </div>

      {currentMode && (
        <span
          data-testid="ip-check-mode-pill"
          className="rounded-full border px-2 py-0.5 text-[9.5px] font-medium tabular-nums shrink-0"
          style={{
            background: currentMode === 'deep' ? 'rgba(5, 150, 105, 0.10)' : 'var(--bg)',
            borderColor: currentMode === 'deep' ? '#10b981' : 'var(--line)',
            color: currentMode === 'deep' ? '#047857' : 'var(--muted)',
          }}
        >
          {currentMode === 'deep' ? copy.modeDeepBadge : copy.modeBasicBadge}
        </span>
      )}
    </div>

    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        onQueryTarget();
      }}
    >
      <input
        type="text"
        data-testid="ip-check-target-input"
        value={targetIpDraft}
        onChange={(e) => onChangeDraft(e.target.value)}
        placeholder={signedIn ? copy.targetIpPlaceholderSignedIn : copy.targetIpPlaceholder}
        className="h-7 min-w-0 flex-1 rounded-lg border px-2 text-[11px] outline-none"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
      />
      <button
        type="submit"
        data-testid="ip-check-target-submit"
        disabled={busy || !targetIpDraft.trim()}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
      >
        {!signedIn && <Lock className="h-3 w-3" />}
        <Search className="h-3 w-3" />
        <span>{copy.queryTargetBtn}</span>
      </button>
    </form>

    {errorBanner && (
      <div
        data-testid="ip-check-error-banner"
        role="alert"
        className="rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
        style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-fg)', color: 'var(--danger-fg)' }}
      >
        <span>{errorBanner.text}</span>
        {errorBanner.showLogin && onLogin && (
          <button
            type="button"
            data-testid="ip-check-login-cta"
            onClick={onLogin}
            className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-bold cursor-pointer"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            {copy.loginCta}
          </button>
        )}
      </div>
    )}
  </div>
);
