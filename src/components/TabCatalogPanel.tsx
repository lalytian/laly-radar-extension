import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCheck, Clock, RotateCcw, X } from 'lucide-react';
import { t } from '../lib/i18n';
import { ALL_MAIN_TAB_IDS, TAB_GROUPS, TAB_REGISTRY } from '../lib/tabRegistry';
import type { Lang, MainTabId } from '../types/radar';

export const TAB_CATALOG_AUTO_CLOSE_MS = 10_000;

interface TabCatalogPanelProps {
  lang: Lang;
  enabledTabs: MainTabId[];
  activeTab: MainTabId;
  prefsLoaded?: boolean;
  autoCloseMs?: number;
  onToggleTab: (tabId: MainTabId) => void;
  onMoveTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onResetDefault: () => void;
  onSelectAll: () => void;
  onClose: () => void;
}

export const TabCatalogPanel: React.FC<TabCatalogPanelProps> = ({
  lang,
  enabledTabs,
  activeTab,
  prefsLoaded = true,
  autoCloseMs = TAB_CATALOG_AUTO_CLOSE_MS,
  onToggleTab,
  onMoveTab,
  onResetDefault,
  onSelectAll,
  onClose,
}) => {
  const isAllSelected = enabledTabs.length === ALL_MAIN_TAB_IDS.length;
  const autoCloseEnabled = autoCloseMs > 0;
  const totalSeconds = Math.max(1, Math.ceil(autoCloseMs / 1000));
  const [remainingSec, setRemainingSec] = useState<number>(totalSeconds);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadlineRef = useRef<number>(0);
  const lastMotionResetRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const resetAutoCloseTimer = useCallback(
    (throttleMotion = false) => {
      if (!autoCloseEnabled || !prefsLoaded) return;
      const now = Date.now();
      if (throttleMotion && now - lastMotionResetRef.current < 250) {
        return;
      }
      lastMotionResetRef.current = now;
      clearTimers();
      deadlineRef.current = now + autoCloseMs;
      setRemainingSec(totalSeconds);

      timeoutRef.current = setTimeout(() => {
        clearTimers();
        onCloseRef.current();
      }, autoCloseMs);

      intervalRef.current = setInterval(() => {
        const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
        setRemainingSec(left);
      }, 1000);
    },
    [autoCloseEnabled, autoCloseMs, clearTimers, prefsLoaded, totalSeconds]
  );

  useEffect(() => {
    if (!autoCloseEnabled || !prefsLoaded) {
      clearTimers();
      setRemainingSec(totalSeconds);
      return clearTimers;
    }
    resetAutoCloseTimer(false);
    return clearTimers;
  }, [autoCloseEnabled, clearTimers, prefsLoaded, resetAutoCloseTimer, totalSeconds]);

  return (
    <div
      data-testid="tab-catalog-panel"
      data-prefs-loaded={prefsLoaded ? 'true' : 'false'}
      aria-busy={!prefsLoaded}
      onMouseMove={() => resetAutoCloseTimer(true)}
      onPointerDown={() => resetAutoCloseTimer(false)}
      onClick={() => resetAutoCloseTimer(false)}
      onKeyDown={() => resetAutoCloseTimer(false)}
      onScroll={() => resetAutoCloseTimer(true)}
      onWheel={() => resetAutoCloseTimer(true)}
      onFocusCapture={() => resetAutoCloseTimer(false)}
      onTouchStart={() => resetAutoCloseTimer(false)}
      className="mb-2 rounded-lg border p-2.5 space-y-2.5 max-h-[52vh] overflow-y-auto radar-scroll"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="min-w-0 flex items-center gap-1.5">
          <span className="text-[12px] font-bold truncate" style={{ color: 'var(--accent)' }}>
            {t(lang, 'tabCatalogTitle')}
          </span>
          <span
            className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shrink-0"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {enabledTabs.length}/{ALL_MAIN_TAB_IDS.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="tab-catalog-select-all"
            disabled={!prefsLoaded || isAllSelected}
            onClick={onSelectAll}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:border-[var(--accent)]"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <CheckCheck className="h-3 w-3 shrink-0" />
            <span>{t(lang, 'tabCatalogSelectAll')}</span>
          </button>
          <button
            type="button"
            data-testid="tab-catalog-reset"
            disabled={!prefsLoaded}
            onClick={onResetDefault}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:border-[var(--accent)]"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>{t(lang, 'tabCatalogReset')}</span>
          </button>
          <button
            type="button"
            data-testid="tab-catalog-close"
            onClick={onClose}
            title={t(lang, 'tabCatalogClose')}
            aria-label={t(lang, 'tabCatalogClose')}
            className="inline-flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer hover:bg-[var(--soft)]"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] leading-snug min-w-0 flex-1" style={{ color: 'var(--muted)' }}>
          {t(lang, 'tabCatalogSubtitle')}
        </p>
        {autoCloseEnabled && (
          <span
            data-testid="tab-catalog-auto-close-hint"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums shrink-0"
            style={{ background: 'var(--soft)', color: 'var(--muted)' }}
          >
            <Clock className="h-2.5 w-2.5 shrink-0" />
            <span>
              {remainingSec}
              {t(lang, 'tabCatalogAutoCloseSuffix')}
            </span>
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {TAB_GROUPS.map((group) => {
          const entries = TAB_REGISTRY.filter((entry) => entry.group === group.id);
          return (
            <section
              key={group.id}
              data-testid={`tab-catalog-group-${group.id}`}
              className="space-y-1"
            >
              <div
                className="text-[10.5px] font-bold uppercase tracking-wide px-0.5"
                style={{ color: 'var(--muted)' }}
              >
                {group.labels[lang]}
              </div>
              <div className="space-y-1">
                {entries.map((entry) => {
                  const orderIdx = enabledTabs.indexOf(entry.id);
                  const isEnabled = orderIdx !== -1;
                  const isActive = entry.id === activeTab;
                  const isLastEnabled = isEnabled && enabledTabs.length <= 1;

                  return (
                    <div
                      key={entry.id}
                      data-testid={`tab-catalog-item-${entry.id}`}
                      className="flex items-start justify-between gap-2 rounded-md border px-2 py-1.5 transition-colors"
                      style={{
                        background: isEnabled ? 'var(--paper)' : 'transparent',
                        borderColor: isActive ? 'var(--accent)' : 'var(--line)',
                        opacity: isEnabled ? 1 : 0.78,
                      }}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          aria-label={entry.labels[lang]}
                          data-testid={`tab-catalog-toggle-${entry.id}`}
                          disabled={!prefsLoaded || isLastEnabled}
                          title={isLastEnabled ? t(lang, 'tabCatalogMinOneHint') : entry.labels[lang]}
                          onClick={() => onToggleTab(entry.id)}
                          className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          style={{
                            background: isEnabled ? '#285a40' : 'var(--paper)',
                            borderColor: isEnabled ? '#285a40' : 'var(--line)',
                            color: '#fffefa',
                          }}
                        >
                          {isEnabled && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="text-[11.5px] font-semibold truncate"
                              style={{ color: isEnabled ? 'var(--ink)' : 'var(--muted)' }}
                            >
                              {entry.labels[lang]}
                            </span>
                            {isEnabled && (
                              <span
                                className="inline-flex items-center rounded px-1 py-0 text-[9.5px] font-semibold tabular-nums shrink-0"
                                style={{
                                  background: isActive ? '#285a40' : 'var(--soft)',
                                  color: isActive ? '#fffefa' : 'var(--accent)',
                                }}
                              >
                                #{orderIdx + 1}
                              </span>
                            )}
                          </div>
                          <p
                            className="text-[10.5px] leading-snug break-words"
                            style={{ color: 'var(--muted)' }}
                          >
                            {entry.descriptions[lang]}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                        <button
                          type="button"
                          data-testid={`tab-catalog-up-${entry.id}`}
                          disabled={!prefsLoaded || !isEnabled || orderIdx <= 0}
                          title={t(lang, 'tabCatalogMoveUp')}
                          aria-label={`${t(lang, 'tabCatalogMoveUp')} ${entry.labels[lang]}`}
                          onClick={() => onMoveTab(entry.id, 'up')}
                          className="inline-flex h-5 w-5 items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                          style={{
                            background: 'var(--bg)',
                            borderColor: 'var(--line)',
                            color: 'var(--ink)',
                          }}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`tab-catalog-down-${entry.id}`}
                          disabled={!prefsLoaded || !isEnabled || orderIdx === -1 || orderIdx >= enabledTabs.length - 1}
                          title={t(lang, 'tabCatalogMoveDown')}
                          aria-label={`${t(lang, 'tabCatalogMoveDown')} ${entry.labels[lang]}`}
                          onClick={() => onMoveTab(entry.id, 'down')}
                          className="inline-flex h-5 w-5 items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:border-[var(--accent)]"
                          style={{
                            background: 'var(--bg)',
                            borderColor: 'var(--line)',
                            color: 'var(--ink)',
                          }}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
