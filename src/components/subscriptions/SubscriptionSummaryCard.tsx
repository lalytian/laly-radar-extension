import React from 'react';
import {
  CalendarDays,
  CreditCard,
  Download,
  Plus,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import {
  formatMoney,
  savePreferredBaseCurrency,
  SUBSCRIPTION_CURRENCIES,
  type SubscriptionCurrency,
  type SubscriptionKpis,
  type SubscriptionSort,
} from '../../lib/subscriptions';
import type { Lang } from '../../types/radar';

interface SubscriptionSummaryCardProps {
  lang: Lang;
  syncedCloud: boolean;
  baseCurrency: SubscriptionCurrency;
  loading: boolean;
  kpis: SubscriptionKpis;
  notice: { ok: boolean; text: string } | null;
  initialDayFilter?: string | null;
  query: string;
  sortMode: SubscriptionSort;
  catFilter: string;
  categoryChips: string[];
  onChangeBaseCurrency: (ccy: SubscriptionCurrency) => void;
  onOpenCalendar?: () => void;
  onRefresh: () => void;
  onOpenCreateForm: () => void;
  onToggleImport: () => void;
  onExportIcs: () => void;
  onDismissNotice: () => void;
  onClearDayFilter?: () => void;
  onChangeQuery: (q: string) => void;
  onChangeSortMode: (sort: SubscriptionSort) => void;
  onChangeCatFilter: (cat: string) => void;
}

export const SubscriptionSummaryCard: React.FC<SubscriptionSummaryCardProps> = ({
  lang,
  syncedCloud,
  baseCurrency,
  loading,
  kpis,
  notice,
  initialDayFilter,
  query,
  sortMode,
  catFilter,
  categoryChips,
  onChangeBaseCurrency,
  onOpenCalendar,
  onRefresh,
  onOpenCreateForm,
  onToggleImport,
  onExportIcs,
  onDismissNotice,
  onClearDayFilter,
  onChangeQuery,
  onChangeSortMode,
  onChangeCatFilter,
}) => {
  return (
    <>
      {/* Header & KPI Board */}
      <div
        className="rounded-xl border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <CreditCard className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[12.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? '订阅与账单管家' : 'Subscriptions & Billing'}
            </h2>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-semibold"
              style={{
                background: syncedCloud ? 'var(--soft)' : 'var(--bg)',
                color: syncedCloud ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              {syncedCloud
                ? lang === 'zh'
                  ? '云端同步'
                  : 'Cloud'
                : lang === 'zh'
                  ? '本地账本'
                  : 'Local'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              data-testid="sub-base-currency"
              aria-label={lang === 'zh' ? '折算本位币' : 'Base currency'}
              value={baseCurrency}
              onChange={(e) => {
                const ccy = e.target.value as SubscriptionCurrency;
                onChangeBaseCurrency(ccy);
                void savePreferredBaseCurrency(ccy);
              }}
              className="h-6 rounded border px-1 text-[10.5px] font-semibold cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {SUBSCRIPTION_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {onOpenCalendar && (
              <button
                type="button"
                data-testid="sub-open-calendar-btn"
                onClick={onOpenCalendar}
                title={lang === 'zh' ? '查看日历排期' : 'Open calendar'}
                className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10.5px] font-medium cursor-pointer"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
              >
                <CalendarDays className="h-3 w-3" />
                <span>{lang === 'zh' ? '日历' : 'Cal'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="sub-refresh-btn"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              aria-label={lang === 'zh' ? '刷新订阅' : 'Refresh'}
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 3 KPI Boxes */}
        <div data-testid="sub-kpis" className="grid grid-cols-3 gap-1.5">
          <div
            className="rounded-lg border px-2 py-1.5 text-center"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div data-testid="sub-kpi-monthly" className="text-[13px] font-extrabold tabular-nums truncate" style={{ color: 'var(--accent)' }}>
              {formatMoney(kpis.monthlyTotal, kpis.baseCurrency)}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '月均折算' : 'Monthly'}
            </div>
          </div>
          <div
            className="rounded-lg border px-2 py-1.5 text-center"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div data-testid="sub-kpi-yearly" className="text-[13px] font-extrabold tabular-nums truncate" style={{ color: 'var(--ink)' }}>
              {formatMoney(kpis.yearlyTotal, kpis.baseCurrency)}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '年度预估' : 'Yearly'}
            </div>
          </div>
          <div
            className="rounded-lg border px-2 py-1.5 text-center"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <div data-testid="sub-kpi-due7d" className="text-[13px] font-extrabold tabular-nums truncate" style={{ color: kpis.due7dCount > 0 ? '#b45309' : 'var(--ink)' }}>
              {kpis.due7dCount} {lang === 'zh' ? '项' : ''}
            </div>
            <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
              {lang === 'zh'
                ? `7天待扣 ${formatMoney(kpis.due7dTotal, kpis.baseCurrency)}`
                : `7d Due ${formatMoney(kpis.due7dTotal, kpis.baseCurrency)}`}
            </div>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="sub-add-btn"
            onClick={onOpenCreateForm}
            className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-semibold cursor-pointer"
            style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
          >
            <Plus className="h-3 w-3" />
            <span>{lang === 'zh' ? '新建订阅' : 'Add'}</span>
          </button>
          <button
            type="button"
            data-testid="sub-import-btn"
            onClick={onToggleImport}
            className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Upload className="h-3 w-3" />
            <span>{lang === 'zh' ? '导入 Wallos' : 'Import'}</span>
          </button>
          <button
            type="button"
            data-testid="sub-export-ics-btn"
            onClick={onExportIcs}
            className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Download className="h-3 w-3" />
            <span>.ics</span>
          </button>
          <span className="ml-auto text-[10px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? `生效 ${kpis.activeCount} · 自动续费 ${kpis.autoRenewCount}` : `${kpis.activeCount} active`}
          </span>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            background: notice.ok ? 'var(--soft)' : 'var(--warn-bg)',
            borderColor: 'var(--line)',
            color: notice.ok ? 'var(--accent)' : 'var(--warn-fg)',
          }}
        >
          <span className="truncate">{notice.text}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            className="text-[10px] font-semibold cursor-pointer"
          >
            {lang === 'zh' ? '关闭' : 'Close'}
          </button>
        </div>
      )}

      {/* Day Filter Banner (when jumped from Calendar) */}
      {initialDayFilter && (
        <div
          data-testid="sub-day-filter-banner"
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{ background: 'var(--soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
        >
          <span className="truncate font-semibold tabular-nums">
            {lang === 'zh'
              ? `仅看 ${initialDayFilter} 扣款 / 预警订阅`
              : `Filtered by ${initialDayFilter}`}
          </span>
          {onClearDayFilter && (
            <button
              type="button"
              data-testid="sub-clear-day-filter"
              onClick={onClearDayFilter}
              className="rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {lang === 'zh' ? '查看全部' : 'Show all'}
            </button>
          )}
        </div>
      )}

      {/* Search, Sort & Category Filters */}
      <div
        className="rounded-xl border p-2 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              type="text"
              data-testid="sub-search-input"
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder={lang === 'zh' ? '搜索订阅名、卡种、备注…' : 'Search subscriptions…'}
              className="w-full rounded-md border py-1 pr-2 pl-7 text-[11px] outline-none focus:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>
          <select
            data-testid="sub-sort-select"
            value={sortMode}
            onChange={(e) => onChangeSortMode(e.target.value as SubscriptionSort)}
            className="h-7 rounded-md border px-1.5 text-[10.5px] cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <option value="next_due">{lang === 'zh' ? '按到期日' : 'Due Date'}</option>
            <option value="price_desc">{lang === 'zh' ? '按月费降序' : 'Highest Monthly'}</option>
            <option value="name">{lang === 'zh' ? '按名称' : 'Name'}</option>
          </select>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {categoryChips.map((cat) => {
            const active = catFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onChangeCatFilter(cat)}
                className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                style={
                  active
                    ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                }
              >
                {cat === 'all' ? (lang === 'zh' ? '全部分类' : 'All') : cat}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
