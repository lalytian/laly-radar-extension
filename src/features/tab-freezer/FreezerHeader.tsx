import React, { useState } from 'react';
import { Clock, Globe, Plus, Shield, Snowflake, Sun, X } from 'lucide-react';
import {
  AUTO_FREEZE_MINUTES_OPTIONS,
  type AutoFreezeMinutes,
  type TabFreezerPrefs,
} from '../browser-tools';
import {
  addWhitelistDomain,
  removeWhitelistDomain,
  updateAutoFreezeMinutes,
  whitelistActiveTabDomain,
} from './freezerApi';
import type { FreezerCopy } from './freezerCopy';
import type { FreezerScope, TabFreezerSnapshot, WhitelistValidationError } from './types';

export interface FreezerHeaderProps {
  copy: FreezerCopy;
  snapshot: TabFreezerSnapshot;
  prefs: TabFreezerPrefs;
  busy: boolean;
  scope: FreezerScope;
  multiSelectMode: boolean;
  selectedCount: number;
  selectableCount: number;
  allSelectableSelected: boolean;
  selectedCounts: { freezable: number; frozen: number };
  actionNotice: string | null;
  currentTabWhitelisted: boolean;
  onScopeChange: (scope: FreezerScope) => void;
  onFreezeAll: () => void;
  onWakeAll: () => void;
  onToggleMultiSelectMode: () => void;
  onToggleSelectAllTabs: () => void;
  onFreezeSelected: () => void;
  onWakeSelected: () => void;
  onDismissNotice: () => void;
  runBusyTask: <T>(task: () => Promise<T>, fallback: T) => Promise<T>;
  onApplyPrefs: (nextPrefs: TabFreezerPrefs, requerySnapshot: boolean) => Promise<void>;
}

export const FreezerHeader: React.FC<FreezerHeaderProps> = ({
  copy,
  snapshot,
  prefs,
  busy,
  scope,
  multiSelectMode,
  selectedCount,
  selectableCount,
  allSelectableSelected,
  selectedCounts,
  actionNotice,
  currentTabWhitelisted,
  onScopeChange,
  onFreezeAll,
  onWakeAll,
  onToggleMultiSelectMode,
  onToggleSelectAllTabs,
  onFreezeSelected,
  onWakeSelected,
  onDismissNotice,
  runBusyTask,
  onApplyPrefs,
}) => {
  const [whitelistInput, setWhitelistInput] = useState('');
  const [whitelistError, setWhitelistError] = useState<string | null>(null);

  const mapWhitelistError = (err: WhitelistValidationError): string =>
    err === 'empty' ? copy.whitelistEmptyError : copy.whitelistInvalidError;

  const handleAutoFreezeChange = (minutes: AutoFreezeMinutes) =>
    void runBusyTask(async () => {
      const nextPrefs = await updateAutoFreezeMinutes(prefs, minutes);
      await onApplyPrefs(nextPrefs, false);
    }, undefined);

  const handleSubmitWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await runBusyTask<WhitelistValidationError | null>(async () => {
      const res = await addWhitelistDomain(prefs, whitelistInput);
      if (!res.ok) return res.error;
      await onApplyPrefs(res.prefs, true);
      return null;
    }, null);
    if (err) {
      setWhitelistError(mapWhitelistError(err));
      return;
    }
    setWhitelistInput('');
    setWhitelistError(null);
  };

  const handleWhitelistActive = async () => {
    if (!snapshot.activeTabHostname) return;
    const err = await runBusyTask<WhitelistValidationError | null>(async () => {
      const res = await whitelistActiveTabDomain(prefs, snapshot.activeTabHostname);
      if (!res.ok) return res.error;
      await onApplyPrefs(res.prefs, true);
      return null;
    }, null);
    if (err) {
      setWhitelistError(mapWhitelistError(err));
      return;
    }
    setWhitelistError(null);
  };

  const handleRemoveWhitelist = (domain: string) =>
    void runBusyTask(async () => {
      const nextPrefs = await removeWhitelistDomain(prefs, domain);
      await onApplyPrefs(nextPrefs, true);
    }, undefined);

  return (
    <>
      {/* Summary & native freeze controls */}
      <div
        className="shrink-0 border-b px-3 py-2 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="laly-badge laly-badge-muted tabular-nums">
            {copy.totalLabel(snapshot.summary.total)}
          </span>
          <span className="laly-badge laly-badge-accent tabular-nums">
            {copy.activeLabel(snapshot.summary.active)}
          </span>
          <span className="laly-badge laly-badge-blue tabular-nums">
            <Snowflake className="h-2.5 w-2.5" />
            {copy.frozenLabel(snapshot.summary.frozen)}
          </span>
          <span className="laly-badge laly-badge-warn tabular-nums">
            <Shield className="h-2.5 w-2.5" />
            {copy.protectedLabel(snapshot.summary.protectedCount)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="freezer-freeze-all-btn"
            disabled={busy || snapshot.summary.freezable === 0}
            onClick={onFreezeAll}
            className="inline-flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <Snowflake className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {snapshot.summary.freezable > 0
                ? copy.freezeAllCountBtn(snapshot.summary.freezable)
                : copy.freezeAllBtn}
            </span>
          </button>

          <button
            type="button"
            data-testid="freezer-wake-all-btn"
            disabled={busy || snapshot.summary.frozen === 0}
            onClick={onWakeAll}
            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <Sun className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.wakeAllBtn}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="freezer-scope-current"
              disabled={busy}
              onClick={() => onScopeChange('current')}
              className={`laly-chip ${scope === 'current' ? 'active' : ''}`}
            >
              {copy.scopeCurrent}
            </button>
            <button
              type="button"
              data-testid="freezer-scope-all"
              disabled={busy}
              onClick={() => onScopeChange('all')}
              className={`laly-chip ${scope === 'all' ? 'active' : ''}`}
            >
              {copy.scopeAll}
            </button>
          </div>

          <button
            type="button"
            data-testid="freezer-multiselect-toggle"
            aria-pressed={multiSelectMode}
            disabled={busy}
            onClick={onToggleMultiSelectMode}
            className={`laly-chip shrink-0 ${multiSelectMode ? 'active' : ''}`}
          >
            <span>{multiSelectMode ? copy.exitMultiSelect : copy.enterMultiSelect}</span>
          </button>
        </div>

        {multiSelectMode && (
          <div
            data-testid="freezer-selection-bar"
            className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[11px]"
            style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center gap-1.5">
              <span className="font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
                {copy.selectedSummary(selectedCount)}
              </span>
              <button
                type="button"
                data-testid="freezer-select-all-btn"
                disabled={busy || selectableCount === 0}
                onClick={onToggleSelectAllTabs}
                className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {allSelectableSelected ? copy.clearSelectShort : copy.selectAllShort}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="freezer-freeze-selected-btn"
                disabled={busy || selectedCounts.freezable === 0}
                onClick={onFreezeSelected}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
                style={
                  selectedCounts.freezable > 0
                    ? { background: '#285a40', color: '#fffefa' }
                    : {
                        background: 'var(--paper)',
                        color: 'var(--muted)',
                        border: '1px solid var(--line)',
                      }
                }
              >
                <Snowflake className="h-3 w-3 shrink-0" />
                <span>{copy.freezeSelectedBtn(selectedCounts.freezable)}</span>
              </button>

              <button
                type="button"
                data-testid="freezer-wake-selected-btn"
                disabled={busy || selectedCounts.frozen === 0}
                onClick={onWakeSelected}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <Sun className="h-3 w-3 shrink-0" />
                <span>{copy.wakeSelectedBtn(selectedCounts.frozen)}</span>
              </button>
            </div>
          </div>
        )}

        {actionNotice && (
          <div
            data-testid="freezer-action-notice"
            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[11px] font-medium"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            <span className="min-w-0 flex-1 truncate">{actionNotice}</span>
            <button
              type="button"
              onClick={onDismissNotice}
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded cursor-pointer hover:opacity-75"
              aria-label="Close"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 min-w-0">
          <label
            htmlFor="freezer-auto-select-el"
            className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium"
            style={{ color: 'var(--muted)' }}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">{copy.autoFreezeLabel}</span>
          </label>

          <select
            id="freezer-auto-select-el"
            data-testid="freezer-auto-select"
            value={String(prefs.autoFreezeMinutes)}
            disabled={busy}
            onChange={(e) => {
              const parsed = Number(e.target.value) as AutoFreezeMinutes;
              if (AUTO_FREEZE_MINUTES_OPTIONS.includes(parsed)) {
                handleAutoFreezeChange(parsed);
              }
            }}
            className="h-7 shrink-0 rounded-md border px-2 text-[11.5px] outline-none cursor-pointer"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            {AUTO_FREEZE_MINUTES_OPTIONS.map((minutes) => (
              <option key={minutes} value={String(minutes)}>
                {copy.autoOptions[minutes]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Domain whitelist manager */}
      <div
        className="shrink-0 border-b px-3 py-2 space-y-1.5"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-semibold">
            <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">{copy.whitelistTitle}</span>
            {prefs.domainWhitelist.length > 0 && (
              <span className="tabular-nums text-[10.5px]" style={{ color: 'var(--muted)' }}>
                ({prefs.domainWhitelist.length})
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="freezer-whitelist-current-btn"
            disabled={busy || !snapshot.activeTabHostname || currentTabWhitelisted}
            onClick={() => void handleWhitelistActive()}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
            title={snapshot.activeTabHostname || undefined}
          >
            <Shield className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              {currentTabWhitelisted ? copy.whitelistCurrentDone : copy.whitelistCurrentBtn}
            </span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmitWhitelist(e)} className="flex items-center gap-1.5 min-w-0">
          <input
            type="text"
            data-testid="freezer-whitelist-input"
            value={whitelistInput}
            onChange={(e) => {
              setWhitelistInput(e.target.value);
              if (whitelistError) setWhitelistError(null);
            }}
            placeholder={copy.whitelistInputPlaceholder}
            className="h-7 min-w-0 flex-1 rounded-md border px-2 text-[11.5px] outline-none"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="submit"
            data-testid="freezer-whitelist-add-btn"
            disabled={busy}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <Plus className="h-3 w-3" />
            <span>{copy.whitelistAddBtn}</span>
          </button>
        </form>

        {whitelistError && (
          <div
            data-testid="freezer-whitelist-error"
            className="rounded-md px-2 py-1 text-[10.5px] font-medium"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
          >
            {whitelistError}
          </div>
        )}

        {prefs.domainWhitelist.length === 0 ? (
          <p className="text-[10.5px] leading-snug" style={{ color: 'var(--muted)' }}>
            {copy.whitelistEmptyHint}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {prefs.domainWhitelist.map((domain) => (
              <span
                key={domain}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium max-w-full"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <span className="max-w-[200px] truncate">{domain}</span>
                <button
                  type="button"
                  data-testid={`freezer-whitelist-remove-${domain}`}
                  disabled={busy}
                  onClick={() => handleRemoveWhitelist(domain)}
                  title={copy.removeWhitelistTitle(domain)}
                  aria-label={copy.removeWhitelistTitle(domain)}
                  className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full cursor-pointer hover:bg-[var(--soft)]"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
};
