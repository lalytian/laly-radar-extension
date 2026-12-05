import React from 'react';
import { Edit3, ExternalLink, History, Pause, Play, RotateCw, Trash2 } from 'lucide-react';
import { openExternalUrl } from '../../lib/format';
import {
  diffDaysIso,
  formatMoney,
  type SubscriptionCurrency,
  type SubscriptionItem,
  type SubscriptionPaymentItem,
  type SubscriptionUnit,
} from '../../lib/subscriptions';
import type { Lang } from '../../types/radar';

export function unitLabel(lang: Lang, unit: SubscriptionUnit): string {
  if (lang === 'zh') {
    if (unit === 'day') return '天';
    if (unit === 'week') return '周';
    if (unit === 'year') return '年';
    return '月';
  }
  return unit;
}

export interface SubscriptionPaymentsState {
  items: SubscriptionPaymentItem[];
  totalAmount: number;
  totalAmountCny: number;
  currency: string;
  loading: boolean;
}

interface SubscriptionItemRowProps {
  lang: Lang;
  item: SubscriptionItem;
  todayIso: string;
  baseCurrency: SubscriptionCurrency;
  paymentsOpen: boolean;
  payState?: SubscriptionPaymentsState;
  onRoll: (item: SubscriptionItem) => void;
  onTogglePayments: (subId: string) => void;
  onEdit: (item: SubscriptionItem) => void;
  onToggleActive: (item: SubscriptionItem) => void;
  onDelete: (item: SubscriptionItem) => void;
}

export const SubscriptionItemRow: React.FC<SubscriptionItemRowProps> = ({
  lang,
  item,
  todayIso,
  baseCurrency,
  paymentsOpen,
  payState,
  onRoll,
  onTogglePayments,
  onEdit,
  onToggleActive,
  onDelete,
}) => {
  const daysLeft = diffDaysIso(todayIso, item.nextDate);
  const dueBadge =
    !item.active
      ? lang === 'zh'
        ? '已暂停'
        : 'Paused'
      : daysLeft < 0
        ? lang === 'zh'
          ? `已过 ${Math.abs(daysLeft)} 天`
          : `${Math.abs(daysLeft)}d ago`
        : daysLeft === 0
          ? lang === 'zh'
            ? '今天扣款'
            : 'Due today'
          : daysLeft <= 3
            ? lang === 'zh'
              ? `${daysLeft} 天后`
              : `In ${daysLeft}d`
            : item.nextDate;

  return (
    <div
      data-testid={`sub-card-${item.id}`}
      className="rounded-xl border p-2.5 space-y-2"
      style={{
        background: 'var(--paper)',
        borderColor: 'var(--line)',
        opacity: item.active ? 1 : 0.72,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {item.url ? (
              <button
                type="button"
                onClick={() => openExternalUrl(item.url!)}
                className="inline-flex min-w-0 items-center gap-1 text-left text-[12.5px] font-bold hover:underline cursor-pointer"
                style={{ color: 'var(--ink)' }}
              >
                <span className="truncate">{item.name}</span>
                <ExternalLink className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
              </button>
            ) : (
              <span className="truncate text-[12.5px] font-bold" style={{ color: 'var(--ink)' }}>
                {item.name}
              </span>
            )}
            <span className="laly-badge laly-badge-muted shrink-0">{item.category}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px]" style={{ color: 'var(--muted)' }}>
            <span className="tabular-nums">
              {lang === 'zh' ? '下次扣款：' : 'Next: '}
              <strong style={{ color: 'var(--ink)' }}>{item.nextDate}</strong>
            </span>
            <span>· {item.paymentMethod}</span>
            <span>
              · {item.autoRenew ? (lang === 'zh' ? '自动续费' : 'Auto') : (lang === 'zh' ? '手动续费' : 'Manual')}
            </span>
            {item.notifyDaysBefore > 0 && (
              <span>· {lang === 'zh' ? `提前${item.notifyDaysBefore}天提醒` : `${item.notifyDaysBefore}d alert`}</span>
            )}
          </div>
        </div>

        <div className="text-right shrink-0 space-y-0.5">
          <div className="text-[12.5px] font-extrabold tabular-nums" style={{ color: 'var(--ink)' }}>
            {formatMoney(item.price, item.currency)}
            <span className="text-[10px] font-normal" style={{ color: 'var(--muted)' }}>
              /{item.freq > 1 ? `${item.freq}` : ''}
              {unitLabel(lang, item.unit)}
            </span>
          </div>
          {item.monthlyAmount !== null && item.currency !== baseCurrency && (
            <div className="text-[10px] tabular-nums" style={{ color: 'var(--muted)' }}>
              ≈ {formatMoney(item.monthlyAmount, baseCurrency)}/{lang === 'zh' ? '月' : 'mo'}
            </div>
          )}
          <span
            className="inline-block rounded px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums"
            style={{
              background:
                item.active && daysLeft <= 3 ? 'var(--warn-bg)' : 'var(--bg)',
              color:
                item.active && daysLeft <= 3 ? 'var(--warn-fg)' : 'var(--muted)',
            }}
          >
            {dueBadge}
          </span>
        </div>
      </div>

      {item.notes && (
        <p className="text-[10.5px] leading-snug break-words" style={{ color: 'var(--muted)' }}>
          {item.notes}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t" style={{ borderColor: 'var(--line)' }}>
        <button
          type="button"
          data-testid={`sub-roll-${item.id}`}
          onClick={() => onRoll(item)}
          className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-semibold cursor-pointer"
          style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
        >
          <RotateCw className="h-2.5 w-2.5" />
          <span>{lang === 'zh' ? '已续费' : 'Roll'}</span>
        </button>
        <button
          type="button"
          data-testid={`sub-payments-${item.id}`}
          onClick={() => onTogglePayments(item.id)}
          className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <History className="h-2.5 w-2.5" />
          <span>
            {lang === 'zh' ? '账单' : 'Paid'} ({item.paidCycles})
          </span>
        </button>
        <button
          type="button"
          data-testid={`sub-edit-${item.id}`}
          onClick={() => onEdit(item)}
          className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <Edit3 className="h-2.5 w-2.5" />
          <span>{lang === 'zh' ? '编辑' : 'Edit'}</span>
        </button>
        <button
          type="button"
          data-testid={`sub-toggle-active-${item.id}`}
          onClick={() => onToggleActive(item)}
          aria-label={item.active ? 'Pause subscription' : 'Resume subscription'}
          className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {item.active ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
        </button>
        <button
          type="button"
          data-testid={`sub-delete-${item.id}`}
          onClick={() => onDelete(item)}
          aria-label="Delete subscription"
          className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer hover:border-[var(--danger-fg)]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          <Trash2 className="h-2.5 w-2.5" />
        </button>
      </div>

      {paymentsOpen && (
        <div
          data-testid={`sub-payments-panel-${item.id}`}
          className="rounded-lg border p-2 space-y-1 text-[10.5px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          {payState?.loading ? (
            <div style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '加载付款记录中…' : 'Loading payments…'}
            </div>
          ) : !payState || payState.items.length === 0 ? (
            <div style={{ color: 'var(--muted)' }}>
              {lang === 'zh'
                ? '暂无历史扣款记录；点击「已续费」将自动记账并推进下期扣款日。'
                : 'No payment history yet.'}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between font-semibold" style={{ color: 'var(--ink)' }}>
                <span>
                  {lang === 'zh' ? `历史付款 (${payState.items.length})` : `Payments (${payState.items.length})`}
                </span>
                <span className="tabular-nums">
                  {lang === 'zh' ? '累计 ' : 'Total '}
                  {payState.totalAmount} {payState.currency}
                  {payState.totalAmountCny > 0 ? ` (≈ ¥${payState.totalAmountCny})` : ''}
                </span>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {payState.items.map((p) => (
                  <div
                    key={p.id}
                    data-testid={`sub-payment-row-${p.id}`}
                    className="flex items-center justify-between gap-2 rounded border px-2 py-1"
                    style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
                  >
                    <span className="tabular-nums" style={{ color: 'var(--ink)' }}>
                      {p.billingDate}
                    </span>
                    <span className="font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {p.amount} {p.currency}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
