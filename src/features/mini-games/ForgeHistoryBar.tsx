import React from 'react';
import { Sparkles } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { ForgeFireworkBurstSpec } from './forgeEngine';
import { ForgeFireworksCanvas } from './ForgeFireworksCanvas';
import type { ForgeCopy } from './forgeCopy';
import type { ForgeState, ForgeSuccessGrade } from './types';

interface ForgeCelebrationOverlayProps {
  copy: ForgeCopy;
  successFx: {
    key: number;
    grade: ForgeSuccessGrade;
    toLevel: number;
    bonusTicketGranted: boolean;
    largeCount: number;
    smallCount: number;
    bursts: ForgeFireworkBurstSpec[];
  };
}

export const ForgeCelebrationOverlay: React.FC<ForgeCelebrationOverlayProps> = ({
  copy,
  successFx,
}) => (
  <div
    key={`page-fw-${successFx.grade}`}
    data-testid="forge-page-fireworks"
    data-success-grade={successFx.grade}
    data-large-count={successFx.largeCount}
    data-small-count={successFx.smallCount}
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-50 !mt-0 overflow-hidden"
  >
    <ForgeFireworksCanvas
      triggerKey={successFx.key}
      bursts={successFx.bursts}
      grade={successFx.grade}
    />

    {successFx.grade === 'great' ? (
      <div
        key={`toast-${successFx.key}`}
        data-testid="forge-celebration-toast"
        data-success-grade="great"
        className="laly-toast-pop-great absolute left-1/2 top-[13%] flex flex-col items-center gap-0.5 rounded-2xl px-3.5 py-1.5 text-center"
        style={{
          background: 'linear-gradient(135deg, #7c2d12 0%, #be123c 50%, #d97706 100%)',
          border: '1.5px solid #fde047',
          color: '#fffbeb',
          boxShadow: '0 8px 22px rgba(190, 18, 60, 0.3)',
          minWidth: '176px',
        }}
      >
        <span
          className="text-[9.5px] font-extrabold tracking-widest uppercase"
          style={{ color: '#fde047' }}
        >
          ★ {copy.greatBadge} ★
        </span>
        <span className="text-[16px] font-black leading-tight tracking-tight tabular-nums">
          {copy.greatToast(successFx.toLevel)}
        </span>
        <span className="text-[10px] font-semibold" style={{ color: '#fef3c7' }}>
          {copy.greatSubtitle(successFx.toLevel, successFx.bonusTicketGranted)}
        </span>
      </div>
    ) : (
      <div
        key={`toast-${successFx.key}`}
        data-testid="forge-celebration-toast"
        data-success-grade="normal"
        className="laly-toast-pop-normal absolute left-1/2 top-[10%] inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] font-bold"
        style={{
          background: 'rgba(20, 83, 45, 0.94)',
          border: '1.5px solid #34d399',
          color: '#ecfdf5',
          boxShadow: '0 6px 16px rgba(5, 150, 105, 0.24)',
        }}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: '#6ee7b7' }} />
        <span>{copy.normalToast(successFx.toLevel)}</span>
      </div>
    )}
  </div>
);

interface ForgeHistoryBarProps {
  lang: Lang;
  copy: ForgeCopy;
  state: ForgeState;
}

const ForgeHistoryBarInner: React.FC<ForgeHistoryBarProps> = ({ lang, copy, state }) => (
  <>
    {/* Stats Grid */}
    <div className="grid grid-cols-4 gap-1.5">
      <div
        className="rounded-lg border px-2 py-1.5 text-center"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
          {copy.maxLevelLabel}
        </div>
        <div data-testid="forge-max-level" className="text-[13px] font-bold tabular-nums">
          +{state.maxLevelEver}
        </div>
      </div>
      <div
        className="rounded-lg border px-2 py-1.5 text-center"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
          {copy.attemptsLabel}
        </div>
        <div className="text-[13px] font-bold tabular-nums">{state.attempts}</div>
      </div>
      <div
        className="rounded-lg border px-2 py-1.5 text-center"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
          {copy.successRateStatLabel}
        </div>
        <div className="text-[13px] font-bold tabular-nums">
          {state.successCount}/{state.failCount}
        </div>
      </div>
      <div
        className="rounded-lg border px-2 py-1.5 text-center"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
          {copy.shatterLabel}
        </div>
        <div
          className="text-[13px] font-bold tabular-nums"
          style={{ color: state.shatterCount > 0 ? 'var(--danger-fg)' : 'var(--ink)' }}
        >
          {state.shatterCount}
        </div>
      </div>
    </div>

    {/* Recent Logs */}
    <div
      className="rounded-xl border p-2.5 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
        {copy.logsTitle}
      </div>
      {state.logs.length === 0 ? (
        <div className="text-[11px] py-1" style={{ color: 'var(--muted)' }}>
          {copy.logsEmpty}
        </div>
      ) : (
        <ul data-testid="forge-log-list" className="space-y-1 max-h-36 overflow-y-auto radar-scroll">
          {state.logs.map((entry) => {
            const isGreatLog =
              !entry.isFodder && entry.outcome === 'success' && entry.successGrade === 'great';
            const badgeColor =
              entry.outcome === 'success'
                ? isGreatLog
                  ? '#b45309'
                  : 'var(--accent)'
                : entry.outcome === 'protected'
                  ? 'var(--warn-fg)'
                  : 'var(--danger-fg)';
            return (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 text-[11px] rounded px-1.5 py-0.5"
                style={{ background: isGreatLog ? '#fef3c7' : 'var(--bg)' }}
              >
                <span className="truncate font-medium flex items-center gap-1" style={{ color: badgeColor }}>
                  {isGreatLog && (
                    <span
                      className="shrink-0 rounded px-1 py-0 text-[9.5px] font-bold"
                      style={{ background: '#be123c', color: '#fffbeb' }}
                    >
                      {copy.logGreatTag}
                    </span>
                  )}
                  <span className="truncate">
                    {entry.isFodder
                      ? entry.outcome === 'success'
                        ? lang === 'zh'
                          ? '[垫子] 意外成功'
                          : '[Fodder] Success'
                        : lang === 'zh'
                          ? '[垫子] 破碎'
                          : '[Fodder] Broke'
                      : isGreatLog
                        ? copy.greatOutcome(entry.fromLevel, entry.toLevel, false)
                        : copy.outcomes[entry.outcome](entry.fromLevel, entry.toLevel)}
                  </span>
                </span>
                <span className="text-[10px] shrink-0 tabular-nums" style={{ color: 'var(--muted)' }}>
                  +{entry.fromLevel}→+{entry.toLevel}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  </>
);

export const ForgeHistoryBar = React.memo(
  ForgeHistoryBarInner,
  (prev, next) =>
    prev.lang === next.lang &&
    prev.copy === next.copy &&
    prev.state.attempts === next.state.attempts &&
    prev.state.successCount === next.state.successCount &&
    prev.state.failCount === next.state.failCount &&
    prev.state.protectedCount === next.state.protectedCount &&
    prev.state.shatterCount === next.state.shatterCount &&
    prev.state.logs === next.state.logs
);
