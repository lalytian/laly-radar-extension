import React, { useEffect, useRef } from 'react';
import { Coins, Compass, Gamepad2, Wrench } from 'lucide-react';
import { hasTabOrUrlDragTypes } from '../features/browser-tools/tabDropProtocol';
import { TAB_DOMAINS, type TabDomainId } from '../lib/domainNavigation';
import type { Lang } from '../types/radar';

export interface DomainSwitcherProps {
  lang: Lang;
  activeDomain: TabDomainId;
  hasGames: boolean;
  walletPoints: number;
  radarBadgeCount?: number;
  onSelectDomain: (domain: TabDomainId) => void;
}

export const DomainSwitcher: React.FC<DomainSwitcherProps> = ({
  lang,
  activeDomain,
  hasGames,
  walletPoints,
  radarBadgeCount = 0,
  onSelectDomain,
}) => {
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDragTimer = () => {
    if (dragTimerRef.current !== null) {
      clearTimeout(dragTimerRef.current);
      dragTimerRef.current = null;
    }
  };

  useEffect(() => clearDragTimer, []);

  // Requirement #3: hide Games domain completely unless the user checked at least one game.
  const visibleDomains = TAB_DOMAINS.filter((d) => d.id !== 'games' || hasGames);

  const renderIcon = (id: TabDomainId) => {
    if (id === 'tools') return <Wrench className="h-3 w-3 shrink-0" />;
    if (id === 'radar') return <Compass className="h-3 w-3 shrink-0" />;
    return <Gamepad2 className="h-3 w-3 shrink-0" />;
  };

  return (
    <div
      data-testid="domain-switcher"
      role="tablist"
      aria-label={lang === 'zh' ? '频道大类切换' : 'Channel domains'}
      className="shrink-0 flex items-center gap-1 border-b px-2.5 py-1"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      {visibleDomains.map((domain) => {
        const isActive = activeDomain === domain.id;
        return (
          <button
            key={domain.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`domain-tab-${domain.id}`}
            onClick={() => onSelectDomain(domain.id)}
            onDragOver={(e) => {
              if (domain.id !== 'tools' || isActive || !hasTabOrUrlDragTypes(e)) return;
              e.preventDefault();
              if (dragTimerRef.current === null) {
                dragTimerRef.current = setTimeout(() => {
                  dragTimerRef.current = null;
                  onSelectDomain('tools');
                }, 280);
              }
            }}
            onDragLeave={clearDragTimer}
            onDrop={clearDragTimer}
            className="flex flex-1 min-w-0 items-center justify-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer"
            style={
              isActive
                ? {
                    background: 'var(--paper)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                    fontWeight: 700,
                  }
                : {
                    background: 'transparent',
                    borderColor: 'transparent',
                    color: 'var(--muted)',
                    fontWeight: 500,
                  }
            }
          >
            {renderIcon(domain.id)}
            <span className="truncate">{domain.shortLabels[lang]}</span>
            {domain.id === 'radar' && radarBadgeCount > 0 && !isActive && (
              <span
                className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: 'var(--accent)' }}
                aria-hidden="true"
              />
            )}
            {domain.id === 'games' && walletPoints > 0 && (
              <span
                className="inline-flex items-center gap-0.5 rounded px-1 py-0 text-[9.5px] font-semibold tabular-nums shrink-0"
                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
              >
                <Coins className="h-2.5 w-2.5" />
                {walletPoints > 9999 ? `${(walletPoints / 1000).toFixed(1)}k` : walletPoints}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
