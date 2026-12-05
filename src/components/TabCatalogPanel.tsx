import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCheck, Clock, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  getCompatibleDynamicChannels,
  type ChannelsManifestV1,
} from '../lib/channelMarket';
import { t } from '../lib/i18n';
import { ALL_MAIN_TAB_IDS, TAB_GROUPS, TAB_REGISTRY, isPlayableGameTab } from '../lib/tabRegistry';
import { GROUP_TO_DOMAIN, TAB_DOMAINS, type TabDomainId } from '../lib/domainNavigation';
import type { Lang, MainTabId } from '../types/radar';

export const TAB_CATALOG_AUTO_CLOSE_MS = 10_000;

interface TabCatalogPanelProps {
  lang: Lang;
  enabledTabs: MainTabId[];
  activeTab: MainTabId;
  prefsLoaded?: boolean;
  autoCloseMs?: number;
  installedVersion?: string;
  channelsManifest?: ChannelsManifestV1 | null;
  enabledDynamicChannels?: string[];
  onToggleTab: (tabId: MainTabId) => void;
  onMoveTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onResetDefault: () => void;
  onSelectAll: () => void;
  onToggleDynamicChannel?: (id: string) => void;
  onApplyBundle?: (channelIds: string[]) => void;
  onRefreshMarket?: () => void;
  marketRefreshing?: boolean;
  onClose: () => void;
}

export const TabCatalogPanel: React.FC<TabCatalogPanelProps> = ({
  lang,
  enabledTabs,
  activeTab,
  prefsLoaded = true,
  autoCloseMs = TAB_CATALOG_AUTO_CLOSE_MS,
  installedVersion = '1.2.0',
  channelsManifest = null,
  enabledDynamicChannels = [],
  onToggleTab,
  onMoveTab,
  onResetDefault,
  onSelectAll,
  onToggleDynamicChannel,
  onApplyBundle,
  onRefreshMarket,
  marketRefreshing = false,
  onClose,
}) => {
  const isAllSelected = enabledTabs.length === ALL_MAIN_TAB_IDS.length;
  const dynamicChannels = getCompatibleDynamicChannels(channelsManifest, installedVersion);
  const dynamicEnabledSet = new Set(enabledDynamicChannels);
  const featuredBundles = channelsManifest?.featuredBundles ?? [];
  const builtinOverrides = channelsManifest?.builtinOverrides ?? {};
  const autoCloseEnabled = autoCloseMs > 0;
  const totalSeconds = Math.max(1, Math.ceil(autoCloseMs / 1000));
  const [remainingSec, setRemainingSec] = useState<number>(totalSeconds);
  const [domainFilter, setDomainFilter] = useState<'all' | TabDomainId>('all');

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
          {onRefreshMarket && (
            <button
              type="button"
              data-testid="tab-catalog-refresh-market"
              disabled={!prefsLoaded || marketRefreshing}
              onClick={onRefreshMarket}
              title={lang === 'zh' ? '检查云端新频道' : 'Check remote channels'}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:border-[var(--accent)]"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--accent)',
              }}
            >
              <RefreshCw className={`h-3 w-3 shrink-0 ${marketRefreshing ? 'animate-spin' : ''}`} />
              <span>{lang === 'zh' ? '检查新频道' : 'Sync'}</span>
            </button>
          )}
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

      {featuredBundles.length > 0 && onApplyBundle && (
        <div
          className="flex flex-wrap items-center gap-1 rounded border px-2 py-1.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <span className="inline-flex items-center gap-1 text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
            <Sparkles className="h-3 w-3 shrink-0" />
            {lang === 'zh' ? '推荐组合:' : 'Packs:'}
          </span>
          {featuredBundles.map((bundle) => (
            <button
              key={bundle.id}
              type="button"
              data-testid={`tab-catalog-bundle-${bundle.id}`}
              onClick={() => onApplyBundle(bundle.channelIds)}
              title={bundle.description[lang]}
              className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {bundle.title[lang]}
            </button>
          ))}
        </div>
      )}

      <div
        data-testid="tab-catalog-domain-tabs"
        className="grid grid-cols-4 gap-1"
      >
        {(
          [
            { id: 'all', label: lang === 'zh' ? '全部' : 'All' },
            ...TAB_DOMAINS.map((d) => ({ id: d.id, label: d.shortLabels[lang] })),
          ] as Array<{ id: 'all' | TabDomainId; label: string }>
        ).map((item) => {
          const selected = domainFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`tab-catalog-domain-${item.id}`}
              onClick={() => setDomainFilter(item.id)}
              className="rounded border px-1.5 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors"
              style={
                selected
                  ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                  : { background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5">
        {TAB_GROUPS.filter(
          (group) => domainFilter === 'all' || GROUP_TO_DOMAIN[group.id] === domainFilter
        ).map((group) => {
          const domainMeta = TAB_DOMAINS.find((d) => d.id === GROUP_TO_DOMAIN[group.id]);
          const entries = TAB_REGISTRY.filter((entry) => entry.group === group.id);
          const dynEntries = dynamicChannels.filter((dyn) => dyn.group === group.id);
          return (
            <section
              key={group.id}
              data-testid={`tab-catalog-group-${group.id}`}
              className="space-y-1"
            >
              <div
                className="flex items-center justify-between gap-1 text-[10.5px] font-bold uppercase tracking-wide px-0.5"
                style={{ color: 'var(--muted)' }}
              >
                <span>{group.labels[lang]}</span>
                {domainMeta && (
                  <span
                    className="rounded px-1 py-0 text-[9px] font-semibold normal-case"
                    style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                  >
                    {domainMeta.labels[lang]}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                {entries.map((entry) => {
                  const isAutoMall = entry.id === 'game-mall';
                  const hasPlayableGames = enabledTabs.some(isPlayableGameTab);
                  const orderIdx = enabledTabs.indexOf(entry.id);
                  const isEnabled = isAutoMall ? hasPlayableGames : orderIdx !== -1;
                  const isActive = entry.id === activeTab;
                  const isLastEnabled = isEnabled && enabledTabs.filter((id) => id !== 'game-mall').length <= 1;
                  const ov = builtinOverrides[entry.id];
                  const displayLabel = ov?.labels?.[lang] || entry.labels[lang];
                  const displayDesc = ov?.descriptions?.[lang] || entry.descriptions[lang];
                  const overrideBadge = ov?.badge;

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
                          aria-label={displayLabel}
                          data-testid={`tab-catalog-toggle-${entry.id}`}
                          disabled={!prefsLoaded || isAutoMall || isLastEnabled}
                          title={
                            isAutoMall
                              ? lang === 'zh'
                                ? '开启任意游戏后自动显示并固定首位'
                                : 'Auto-enabled at #1 whenever any game is active'
                              : isLastEnabled
                                ? t(lang, 'tabCatalogMinOneHint')
                                : displayLabel
                          }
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
                              {displayLabel}
                            </span>
                            {isAutoMall && (
                              <span
                                className="inline-flex items-center rounded px-1 py-0 text-[9px] font-bold shrink-0"
                                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                              >
                                {lang === 'zh' ? '随游戏自动置顶' : 'Auto #1'}
                              </span>
                            )}
                            {overrideBadge && (
                              <span
                                className="inline-flex items-center rounded px-1 py-0 text-[9px] font-bold shrink-0"
                                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                              >
                                {overrideBadge}
                              </span>
                            )}
                            {isEnabled && !isAutoMall && (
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
                            {displayDesc}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                        <button
                          type="button"
                          data-testid={`tab-catalog-up-${entry.id}`}
                          disabled={!prefsLoaded || isAutoMall || !isEnabled || orderIdx <= 0}
                          title={t(lang, 'tabCatalogMoveUp')}
                          aria-label={`${t(lang, 'tabCatalogMoveUp')} ${displayLabel}`}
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
                          disabled={
                            !prefsLoaded ||
                            isAutoMall ||
                            !isEnabled ||
                            orderIdx === -1 ||
                            orderIdx >= enabledTabs.length - 1
                          }
                          title={t(lang, 'tabCatalogMoveDown')}
                          aria-label={`${t(lang, 'tabCatalogMoveDown')} ${displayLabel}`}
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

                {dynEntries.map((dyn) => {
                  const isDynEnabled = dynamicEnabledSet.has(dyn.id);
                  return (
                    <div
                      key={dyn.id}
                      data-testid={`tab-catalog-item-${dyn.id}`}
                      className="flex items-start justify-between gap-2 rounded-md border px-2 py-1.5 transition-colors"
                      style={{
                        background: isDynEnabled ? 'var(--paper)' : 'transparent',
                        borderColor: 'var(--line)',
                        opacity: isDynEnabled ? 1 : 0.85,
                      }}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isDynEnabled}
                          aria-label={dyn.labels[lang]}
                          data-testid={`tab-catalog-toggle-${dyn.id}`}
                          disabled={!prefsLoaded || !onToggleDynamicChannel}
                          onClick={() => onToggleDynamicChannel?.(dyn.id)}
                          className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-45"
                          style={{
                            background: isDynEnabled ? '#285a40' : 'var(--paper)',
                            borderColor: isDynEnabled ? '#285a40' : 'var(--line)',
                            color: '#fffefa',
                          }}
                        >
                          {isDynEnabled && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="text-[11.5px] font-semibold truncate"
                              style={{ color: 'var(--ink)' }}
                            >
                              {dyn.labels[lang]}
                            </span>
                            <span
                              className="inline-flex items-center rounded px-1 py-0 text-[9px] font-bold shrink-0"
                              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                            >
                              {dyn.badge || 'CLOUD'}
                            </span>
                          </div>
                          {dyn.descriptions[lang] && (
                            <p
                              className="text-[10.5px] leading-snug break-words"
                              style={{ color: 'var(--muted)' }}
                            >
                              {dyn.descriptions[lang]}
                            </p>
                          )}
                        </div>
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
