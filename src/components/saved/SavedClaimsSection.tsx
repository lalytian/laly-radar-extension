import React from 'react';
import { CalendarDays } from 'lucide-react';
import { openExternalUrl, safeUrl } from '../../lib/format';
import type { ClaimBadgeItem, ClaimLogItem, ClaimSourceTab, Lang } from '../../types/radar';

interface SavedClaimsSectionProps {
  lang: Lang;
  todayClaims: ClaimLogItem[];
  permanentBadges: ClaimBadgeItem[];
  onOpenCalendar?: () => void;
  onTogglePermanent?: (
    target: {
      claim_key: string;
      source_tab: ClaimSourceTab | '';
      title: string;
      vendor: string;
      url: string;
    },
    currentlyPermanent: boolean
  ) => void;
}

export const SavedClaimsSection: React.FC<SavedClaimsSectionProps> = ({
  lang,
  todayClaims,
  permanentBadges,
  onOpenCalendar,
  onTogglePermanent,
}) => {
  return (
    <div
      data-testid="saved-claims-panel"
      className="flex-1 overflow-y-auto radar-scroll p-3 pb-14 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-bold">
          {lang === 'zh' ? `今日已打卡 (${todayClaims.length})` : `Today's Claims (${todayClaims.length})`}
        </h3>
        {onOpenCalendar && (
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <CalendarDays className="h-3 w-3" />
            <span>{lang === 'zh' ? '打卡日历' : 'Calendar'}</span>
          </button>
        )}
      </div>
      {todayClaims.length === 0 ? (
        <div
          className="rounded-xl border p-3 text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '今天还没有打卡记录。' : 'No claim logs recorded today.'}
        </div>
      ) : (
        <div className="space-y-1.5">
          {todayClaims.map((log) => (
            <div
              key={`${log.claim_key}:${log.claim_date}`}
              className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-semibold">{log.title}</div>
                <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  {log.vendor || log.source_tab} · {log.claim_date}
                </div>
              </div>
              {safeUrl(log.url) && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(safeUrl(log.url))}
                  className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                >
                  {lang === 'zh' ? '前往' : 'Open'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <h3 className="pt-1 text-[12px] font-bold">
        {lang === 'zh' ? `永久权益标记 (${permanentBadges.length})` : `Permanent Perks (${permanentBadges.length})`}
      </h3>
      {permanentBadges.length === 0 ? (
        <div
          className="rounded-xl border p-3 text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh'
            ? '暂无永久权益标记，可在福利卡点击 🎗 标记长期权益。'
            : 'No permanent perks pinned yet.'}
        </div>
      ) : (
        <div className="space-y-1.5">
          {permanentBadges.map((b) => (
            <div
              key={b.claim_key}
              className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-semibold">{b.title}</div>
                <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  {b.vendor || b.source_tab}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {safeUrl(b.url) && (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(safeUrl(b.url))}
                    className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                    style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                  >
                    {lang === 'zh' ? '直达' : 'Go'}
                  </button>
                )}
                {onTogglePermanent && (
                  <button
                    type="button"
                    onClick={() =>
                      onTogglePermanent(
                        {
                          claim_key: b.claim_key,
                          source_tab: b.source_tab,
                          title: b.title,
                          vendor: b.vendor,
                          url: b.url,
                        },
                        true
                      )
                    }
                    className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                    style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                  >
                    {lang === 'zh' ? '取消' : 'Remove'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
