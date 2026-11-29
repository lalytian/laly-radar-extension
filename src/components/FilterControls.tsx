import React, { useRef, useState } from 'react';
import { ArrowUpDown, ChevronDown, ChevronUp, SlidersHorizontal, X } from 'lucide-react';
import { t } from '../lib/i18n';
import { useHorizontalWheel } from '../lib/useHorizontalWheel';
import type { FilterChip, Lang } from '../types/radar';

export interface SubTabOption {
  key: string;
  label: string;
  count?: number;
}

export interface SortOption {
  key: string;
  label: string;
}

interface FilterControlsProps {
  lang: Lang;
  subTabs?: SubTabOption[];
  activeSubTab?: string;
  onSelectSubTab?: (key: string) => void;
  sortOptions?: SortOption[];
  activeSort?: string;
  onSelectSort?: (key: string) => void;
  primaryChips?: FilterChip[];
  activePrimary?: string;
  onSelectPrimary?: (key: string) => void;
  primaryAllLabel?: string;
  primaryAllCount?: number;
  hidePrimaryAll?: boolean;
  secondaryChips?: FilterChip[];
  activeSecondary?: string;
  onSelectSecondary?: (key: string) => void;
  secondaryLabel?: string;
  quickFilter: string;
  onQuickFilterChange: (val: string) => void;
  quickPlaceholder?: string;
  visibleCount: number;
  totalCount: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

interface ScrollableChipRowProps {
  lang: Lang;
  chips: FilterChip[];
  activeKey: string;
  onSelect: (key: string) => void;
  allLabel: string;
  allCount?: number;
  hideAll?: boolean;
  prefixLabel?: string;
}

const ScrollableChipRow: React.FC<ScrollableChipRowProps> = ({
  lang,
  chips,
  activeKey,
  onSelect,
  allLabel,
  allCount,
  hideAll = false,
  prefixLabel,
}) => {
  const [wrapped, setWrapped] = useState(false);
  const stripRef = useRef<HTMLDivElement | null>(null);

  useHorizontalWheel(stripRef, !wrapped);

  return (
    <div className="flex items-start gap-1.5">
      <div
        ref={stripRef}
        className={`flex flex-1 min-w-0 items-center gap-1 ${
          wrapped ? 'flex-wrap pb-0.5' : 'overflow-x-auto radar-scroll-x pb-1'
        }`}
      >
        {prefixLabel && (
          <span className="shrink-0 text-[10.5px] mr-0.5" style={{ color: 'var(--muted)' }}>
            {prefixLabel}:
          </span>
        )}
        {!hideAll && (
          <button
            type="button"
            onClick={() => onSelect('all')}
            className={`laly-chip ${activeKey === 'all' ? 'active' : ''}`}
          >
            <span>{allLabel}</span>
            {typeof allCount === 'number' && (
              <span className="tabular-nums opacity-75">{allCount}</span>
            )}
          </button>
        )}
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onSelect(hideAll ? chip.key : chip.key === activeKey ? 'all' : chip.key)}
            className={`laly-chip ${activeKey === chip.key ? 'active' : ''}`}
          >
            <span>{chip.label}</span>
            <span className="tabular-nums opacity-75">{chip.count}</span>
          </button>
        ))}
      </div>

      {chips.length >= 3 && (
        <button
          type="button"
          onClick={() => setWrapped((v) => !v)}
          title={wrapped ? t(lang, 'unwrapChipsTitle') : t(lang, 'wrapChipsTitle')}
          aria-expanded={wrapped}
          className="mt-0.5 shrink-0 inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: wrapped ? 'var(--soft)' : 'var(--paper)',
            borderColor: wrapped ? 'var(--accent)' : 'var(--line)',
            color: wrapped ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          <span>{wrapped ? t(lang, 'unwrapChips') : t(lang, 'wrapChips')}</span>
          {wrapped ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      )}
    </div>
  );
};

export const FilterControls: React.FC<FilterControlsProps> = ({
  lang,
  subTabs,
  activeSubTab,
  onSelectSubTab,
  sortOptions,
  activeSort,
  onSelectSort,
  primaryChips,
  activePrimary = 'all',
  onSelectPrimary,
  primaryAllLabel,
  primaryAllCount,
  hidePrimaryAll = false,
  secondaryChips,
  activeSecondary = 'all',
  onSelectSecondary,
  secondaryLabel,
  quickFilter,
  onQuickFilterChange,
  quickPlaceholder,
  visibleCount,
  totalCount,
  collapsed,
  onToggleCollapsed,
}) => {
  const subTabsRef = useRef<HTMLDivElement | null>(null);
  useHorizontalWheel(subTabsRef, true);

  const hasActiveFilter =
    activePrimary !== 'all' ||
    activeSecondary !== 'all' ||
    Boolean(quickFilter.trim());

  const activeSubTabLabel =
    subTabs?.find((s) => s.key === activeSubTab)?.label ?? '';

  if (collapsed) {
    return (
      <div
        className="shrink-0 flex items-center justify-between border-b px-3 py-1"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {activeSubTabLabel && (
            <span
              className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold truncate"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              {activeSubTabLabel}
            </span>
          )}
          <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {visibleCount}/{totalCount}
          </span>
          {hasActiveFilter && (
            <span
              className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
              style={{ background: 'var(--accent)' }}
              aria-hidden="true"
            />
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          title={t(lang, 'expandFiltersTitle')}
          aria-label={t(lang, 'expandFiltersTitle')}
          aria-expanded={false}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: hasActiveFilter ? 'var(--soft)' : 'var(--paper)',
            borderColor: hasActiveFilter ? 'var(--accent)' : 'var(--line)',
            color: hasActiveFilter ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{t(lang, 'expandFilters')}</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="shrink-0 border-b"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      <div className="px-3 py-2 space-y-1.5">
        {/* 子 Tab + 结果计数 */}
        <div className="flex items-center justify-between gap-2">
          <div
            ref={subTabsRef}
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {subTabs &&
              subTabs.map((st) => {
                const active = st.key === activeSubTab;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => onSelectSubTab?.(st.key)}
                    className="shrink-0 rounded-md px-2.5 py-1 text-[11.5px] transition-colors cursor-pointer"
                    style={{
                      background: active ? '#285a40' : 'var(--paper)',
                      color: active ? '#fffefa' : 'var(--muted)',
                      border: active ? '1px solid #285a40' : '1px solid var(--line)',
                      fontWeight: active ? 650 : 500,
                    }}
                  >
                    {st.label}
                    {typeof st.count === 'number' && (
                      <span className="ml-1 opacity-80 tabular-nums">{st.count}</span>
                    )}
                  </button>
                );
              })}
          </div>

          <span className="shrink-0 text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {visibleCount}/{totalCount}
          </span>
        </div>

        {/* 主筛选 Chips */}
        {primaryChips && primaryChips.length > 0 && onSelectPrimary && (
          <ScrollableChipRow
            lang={lang}
            chips={primaryChips}
            activeKey={activePrimary}
            onSelect={onSelectPrimary}
            allLabel={primaryAllLabel ?? t(lang, 'allLabel')}
            allCount={primaryAllCount}
            hideAll={hidePrimaryAll}
          />
        )}

        {/* 次级筛选 Chips（板块 / 云状态 / 标签） */}
        {secondaryChips && secondaryChips.length > 0 && onSelectSecondary && (
          <ScrollableChipRow
            lang={lang}
            chips={secondaryChips}
            activeKey={activeSecondary}
            onSelect={onSelectSecondary}
            allLabel={t(lang, 'allLabel')}
            prefixLabel={secondaryLabel}
          />
        )}

        {/* 快捷关键词过滤 + 排序下拉 */}
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <input
              type="text"
              value={quickFilter}
              onChange={(e) => onQuickFilterChange(e.target.value)}
              placeholder={quickPlaceholder ?? t(lang, 'quickPlaceholderDeals')}
              className="h-7 w-full rounded-md border px-2 pr-6 text-[11.5px] outline-none"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
            {quickFilter && (
              <button
                type="button"
                onClick={() => onQuickFilterChange('')}
                aria-label={t(lang, 'clearSearch')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {sortOptions && sortOptions.length > 0 && onSelectSort && (
            <label
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <ArrowUpDown className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
              <select
                value={activeSort}
                onChange={(e) => onSelectSort(e.target.value)}
                aria-label={t(lang, 'sortAria')}
                className="bg-transparent text-[11px] font-medium outline-none cursor-pointer"
                style={{ color: 'var(--ink)' }}
              >
                {sortOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleCollapsed}
        title={t(lang, 'collapseFiltersTitle')}
        aria-label={t(lang, 'collapseFiltersTitle')}
        aria-expanded={true}
        className="flex w-full items-center justify-center gap-1 border-t py-0.5 text-[10px] font-medium transition-colors cursor-pointer hover:bg-[var(--soft)]"
        style={{
          borderColor: 'var(--line)',
          color: 'var(--muted)',
          background: 'var(--bg)',
        }}
      >
        <ChevronUp className="h-3 w-3" />
        <span>{t(lang, 'collapseFilters')}</span>
      </button>
    </div>
  );
};
