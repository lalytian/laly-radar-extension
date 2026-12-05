import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ChevronDown, ChevronRight, GripVertical } from 'lucide-react';
import { formatVendorInitial } from '../../lib/format';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import { sanitizeTabFaviconUrl } from '../browser-tools';
import {
  clearActiveInternalDrag,
  writeTabDragData,
  type TabDropItem,
} from '../browser-tools/tabDropProtocol';
import type { StashCopy } from './stashCopy';
import type { OpenStashableTab, StashedTabItem } from './types';

interface StashTabFaviconProps {
  item: Pick<StashedTabItem, 'url' | 'title' | 'favIconUrl'>;
}

export const StashTabFavicon: React.FC<StashTabFaviconProps> = ({ item }) => {
  const safeFavicon = useMemo(
    () => sanitizeTabFaviconUrl(item.favIconUrl) ?? '',
    [item.favIconUrl]
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeFavicon]);

  if (safeFavicon && !failed) {
    return (
      <img
        src={safeFavicon}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-4 w-4 shrink-0 rounded border object-cover"
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(item.url);
  const palette = getDeterministicBrandColor(host || item.title);
  const initial = formatVendorInitial(item.title || host);

  return (
    <span
      className="h-4 w-4 inline-flex shrink-0 items-center justify-center rounded border text-[9px] font-bold select-none"
      style={{
        background: palette.bg,
        color: palette.fg,
        borderColor: palette.ring,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
};

export interface StashOpenTabsSectionProps {
  copy: StashCopy;
  filteredOpenTabs: OpenStashableTab[];
  effectiveOpenTabsExpanded: boolean;
  multiSelectMode: boolean;
  stashBusy: boolean;
  selectedOpenTabIds: number[];
  allFilteredOpenSelected: boolean;
  onToggleExpanded: () => void;
  onToggleAllFilteredOpen: () => void;
  onStashSelected: () => void;
  onStashSingleOpenTab: (tabId: number) => void;
  onToggleOpenTabSelect: (tabId: number) => void;
}

export const StashOpenTabsSection: React.FC<StashOpenTabsSectionProps> = ({
  copy,
  filteredOpenTabs,
  effectiveOpenTabsExpanded,
  multiSelectMode,
  stashBusy,
  selectedOpenTabIds,
  allFilteredOpenSelected,
  onToggleExpanded,
  onToggleAllFilteredOpen,
  onStashSelected,
  onStashSingleOpenTab,
  onToggleOpenTabSelect,
}) => {
  const selectedOpenCount = selectedOpenTabIds.length;

  return (
    <section
      data-testid="stash-open-tabs-section"
      className="rounded-xl border overflow-hidden"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        className={`flex flex-wrap items-center gap-1.5 px-2.5 py-2 ${
          effectiveOpenTabsExpanded ? 'border-b' : ''
        }`}
        style={{ borderColor: 'var(--line)' }}
      >
        <button
          type="button"
          data-testid="stash-open-tabs-toggle"
          aria-expanded={effectiveOpenTabsExpanded}
          title={
            effectiveOpenTabsExpanded
              ? copy.collapseOpenTabsTitle
              : copy.expandOpenTabsTitle
          }
          onClick={onToggleExpanded}
          className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer hover:opacity-80"
        >
          {effectiveOpenTabsExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
          )}
          <span className="min-w-0 truncate text-[12px] font-semibold">
            {copy.openTabsHeader}
          </span>
          <span
            data-testid="stash-open-tabs-count"
            className="laly-badge laly-badge-muted tabular-nums shrink-0"
          >
            {filteredOpenTabs.length}
          </span>
        </button>

        {multiSelectMode && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="stash-open-select-all-btn"
              disabled={filteredOpenTabs.length === 0 || stashBusy}
              onClick={onToggleAllFilteredOpen}
              className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {allFilteredOpenSelected ? copy.clearSelectShort : copy.selectAllShort}
            </button>

            <button
              type="button"
              data-testid="stash-selected-open-btn"
              disabled={selectedOpenCount === 0 || stashBusy}
              onClick={onStashSelected}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
              style={
                selectedOpenCount > 0
                  ? { background: '#285a40', color: '#fffefa' }
                  : {
                      background: 'var(--soft)',
                      color: 'var(--muted)',
                      border: '1px solid var(--line)',
                    }
              }
            >
              {copy.stashSelectedBtn(selectedOpenCount)}
            </button>
          </div>
        )}
      </div>

      {effectiveOpenTabsExpanded && (
        <div
          data-testid="stash-open-tabs-list"
          className="max-h-56 overflow-y-auto overflow-x-hidden radar-scroll p-1 space-y-0.5"
        >
          {filteredOpenTabs.length === 0 ? (
            <div
              className="px-2 py-2.5 text-center text-[11px]"
              style={{ color: 'var(--muted)' }}
            >
              {copy.openTabsEmpty}
            </div>
          ) : (
            filteredOpenTabs.map((tab) => {
              const host = extractHostname(tab.url);
              const checked = selectedOpenTabIds.includes(tab.id);
              const buildDragItems = (): TabDropItem[] => {
                const batch =
                  multiSelectMode && selectedOpenTabIds.includes(tab.id)
                    ? filteredOpenTabs.filter((t) => selectedOpenTabIds.includes(t.id))
                    : [tab];
                return batch.map((t) => ({
                  url: t.url,
                  title: t.title,
                  tabId: t.id,
                  windowId: t.windowId,
                  favIconUrl: t.favIconUrl,
                  source: 'open_tab',
                }));
              };
              const onRowDragStart = (e: React.DragEvent<HTMLElement>) => {
                writeTabDragData(e, buildDragItems(), 'open_tab');
              };

              if (!multiSelectMode) {
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`stash-open-tab-${tab.id}`}
                    disabled={stashBusy}
                    draggable={!stashBusy}
                    onDragStart={onRowDragStart}
                    onDragEnd={() => clearActiveInternalDrag()}
                    title={`${copy.stashSingleTabTitle} · ${copy.dragTabHint}\n${tab.url}`}
                    onClick={() => onStashSingleOpenTab(tab.id)}
                    className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left cursor-pointer hover:bg-[var(--soft)] disabled:opacity-50"
                  >
                    <GripVertical
                      className="h-3 w-3 shrink-0 opacity-35 cursor-grab"
                      aria-hidden="true"
                    />
                    <StashTabFavicon item={tab} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium leading-tight">
                        {tab.title}
                      </div>
                      <div
                        className="truncate text-[10px] leading-tight"
                        style={{ color: 'var(--muted)' }}
                      >
                        {host || tab.url}
                      </div>
                    </div>
                    {tab.active && (
                      <span
                        className="laly-badge laly-badge-accent shrink-0"
                        style={{ fontSize: '9.5px', padding: '1px 5px' }}
                      >
                        {copy.activeTabBadge}
                      </span>
                    )}
                    <Archive
                      className="h-3 w-3 shrink-0 opacity-60"
                      style={{ color: 'var(--accent)' }}
                    />
                  </button>
                );
              }
              return (
                <label
                  key={tab.id}
                  data-testid={`stash-open-tab-${tab.id}`}
                  draggable={!stashBusy}
                  onDragStart={onRowDragStart}
                  onDragEnd={() => clearActiveInternalDrag()}
                  title={`${tab.url} · ${copy.dragTabHint}`}
                  className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 cursor-pointer hover:bg-[var(--soft)]"
                >
                  <GripVertical
                    className="h-3 w-3 shrink-0 opacity-35 cursor-grab"
                    aria-hidden="true"
                  />
                  <input
                    type="checkbox"
                    data-testid={`stash-open-tab-checkbox-${tab.id}`}
                    checked={checked}
                    aria-label={`${copy.selectItemAria}: ${tab.title}`}
                    onChange={() => onToggleOpenTabSelect(tab.id)}
                    className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40]"
                  />
                  <StashTabFavicon item={tab} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium leading-tight">
                      {tab.title}
                    </div>
                    <div
                      className="truncate text-[10px] leading-tight"
                      style={{ color: 'var(--muted)' }}
                    >
                      {host || tab.url}
                    </div>
                  </div>
                  {tab.active && (
                    <span
                      className="laly-badge laly-badge-accent shrink-0"
                      style={{ fontSize: '9.5px', padding: '1px 5px' }}
                    >
                      {copy.activeTabBadge}
                    </span>
                  )}
                </label>
              );
            })
          )}
        </div>
      )}
    </section>
  );
};
