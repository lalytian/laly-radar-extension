import React, { useState } from 'react';
import { Bell, BellRing, CalendarPlus, Check } from 'lucide-react';
import {
  DEAL_RESETS_CALENDAR_ICS_URL,
  type ResetPlatformStatus,
} from '../lib/resetEnhancements';
import { openExternalUrl } from '../lib/format';
import type { FilterChip, Lang } from '../types/radar';

interface ResetEnhanceStripProps {
  lang: Lang;
  platforms: ResetPlatformStatus[];
  fallbackChips: FilterChip[];
  activeProduct: string;
  onSelectProduct: (key: string) => void;
  subscribedKeys: Set<string>;
  onToggleSubscribe: (productKey: string) => void;
}

export const ResetEnhanceStrip: React.FC<ResetEnhanceStripProps> = ({
  lang,
  platforms,
  fallbackChips,
  activeProduct,
  onSelectProduct,
  subscribedKeys,
  onToggleSubscribe,
}) => {
  const [icsCopied, setIcsCopied] = useState(false);

  const handleSubscribeIcs = async () => {
    try {
      await navigator.clipboard?.writeText(DEAL_RESETS_CALENDAR_ICS_URL);
      setIcsCopied(true);
      window.setTimeout(() => setIcsCopied(false), 1800);
    } catch {
      openExternalUrl(DEAL_RESETS_CALENDAR_ICS_URL);
    }
  };

  const displayList: Array<{ key: string; name: string; status: string; statusLabel?: string }> =
    platforms.length > 0
      ? platforms.map((p) => ({
          key: p.key,
          name: p.name,
          status: p.status,
          statusLabel: p.statusLabel,
        }))
      : fallbackChips.slice(0, 6).map((c) => ({
          key: c.key,
          name: c.label,
          status: 'steady',
          statusLabel: typeof c.count === 'number' ? String(c.count) : undefined,
        }));

  if (displayList.length === 0) return null;

  return (
    <div
      data-testid="reset-platforms-strip"
      className="mx-3 mt-2 rounded-lg border px-2 py-1.5 space-y-1"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--muted)' }}>
        <span className="font-semibold truncate">
          {lang === 'zh' ? '产品状态监控 & 订阅推送' : 'Monitored Products & Alerts'}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="reset-calendar-ics-btn"
            onClick={() => void handleSubscribeIcs()}
            title={DEAL_RESETS_CALENDAR_ICS_URL}
            className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0 text-[9.5px] cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            {icsCopied ? <Check className="h-2.5 w-2.5" /> : <CalendarPlus className="h-2.5 w-2.5" />}
            <span>{icsCopied ? (lang === 'zh' ? '已复制 .ics' : 'Copied') : '.ics'}</span>
          </button>
          {activeProduct !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectProduct('all')}
              className="underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {lang === 'zh' ? '全部产品' : 'All'}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5">
        {displayList.map((p) => {
          const selected = activeProduct === p.key;
          const subscribed = subscribedKeys.has(p.key);
          const statusColor =
            p.status === 'landed'
              ? '#16a34a'
              : p.status === 'pending'
                ? '#d97706'
                : 'var(--muted)';
          return (
            <div
              key={p.key}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]"
              style={{
                background: selected ? 'var(--soft)' : 'var(--bg)',
                borderColor: selected ? 'var(--accent)' : 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <button
                type="button"
                onClick={() => onSelectProduct(selected ? 'all' : p.key)}
                className="inline-flex items-center gap-1 font-medium cursor-pointer"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: statusColor }}
                />
                <span>{p.name}</span>
                {p.statusLabel && (
                  <span className="text-[9px] opacity-75">{p.statusLabel}</span>
                )}
              </button>
              <button
                type="button"
                data-testid={`reset-sub-${p.key}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSubscribe(p.key);
                }}
                title={
                  subscribed
                    ? lang === 'zh'
                      ? '取消关注重置通知'
                      : 'Unsubscribe'
                    : lang === 'zh'
                      ? '关注产品重置通知'
                      : 'Subscribe reset alerts'
                }
                aria-label={subscribed ? 'Unsubscribe' : 'Subscribe'}
                className="inline-flex h-4 w-4 items-center justify-center rounded cursor-pointer"
                style={{ color: subscribed ? 'var(--accent)' : 'var(--muted)' }}
              >
                {subscribed ? <BellRing className="h-2.5 w-2.5" /> : <Bell className="h-2.5 w-2.5" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
