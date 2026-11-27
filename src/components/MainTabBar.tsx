import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { MAIN_TAB_LABELS, t } from '../lib/i18n';
import type { Lang, MainTabId } from '../types/radar';

export const MAIN_TAB_IDS: MainTabId[] = [
  'deals',
  'reset',
  'trending',
  'rankings',
  'ai-cn',
  'ai-global',
  'cloud-cn',
  'cloud-global',
  'nav',
  'blog',
  'notes',
  'saved',
];

interface MainTabBarProps {
  lang: Lang;
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export const MainTabBar: React.FC<MainTabBarProps> = ({
  lang,
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapsed,
}) => {
  const labels = MAIN_TAB_LABELS[lang];

  if (collapsed) {
    return (
      <div
        className="shrink-0 flex items-center justify-between border-b px-3 py-1"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold truncate"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {labels[activeTab]}
          </span>
          <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
            ({MAIN_TAB_IDS.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          title={t(lang, 'expandTabsTitle')}
          aria-label={t(lang, 'expandTabsTitle')}
          aria-expanded={false}
          className="inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <span>{t(lang, 'expandTabs')}</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <nav
      aria-label="主数据源导航"
      className="shrink-0 border-b"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="grid grid-cols-4">
        {MAIN_TAB_IDS.map((tabId, idx) => {
          const isActive = tabId === activeTab;
          const isTopRows = idx < 8;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => onSelectTab(tabId)}
              className={`relative py-1.5 px-0.5 text-center text-[11px] transition-colors cursor-pointer truncate ${
                isTopRows ? 'border-b' : ''
              }`}
              style={{
                color: isActive ? 'var(--accent)' : 'var(--muted)',
                fontWeight: isActive ? 700 : 500,
                background: isActive ? 'var(--soft)' : 'transparent',
                borderColor: isTopRows ? 'var(--line)' : undefined,
              }}
            >
              {labels[tabId]}
              {isActive && (
                <span
                  className="absolute inset-x-1 bottom-0 h-0.5 rounded-full"
                  style={{ background: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onToggleCollapsed}
        title={t(lang, 'collapseTabsTitle')}
        aria-label={t(lang, 'collapseTabsTitle')}
        aria-expanded={true}
        className="flex w-full items-center justify-center gap-1 border-t py-0.5 text-[10px] font-medium transition-colors cursor-pointer hover:bg-[var(--soft)]"
        style={{
          borderColor: 'var(--line)',
          color: 'var(--muted)',
          background: 'var(--bg)',
        }}
      >
        <ChevronUp className="h-3 w-3" />
        <span>{t(lang, 'collapseTabs')}</span>
      </button>
    </nav>
  );
};
