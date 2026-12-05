import React from 'react';
import { Award, Circle, ExternalLink } from 'lucide-react';
import { openExternalUrl } from '../../lib/format';
import { t } from '../../lib/i18n';
import type { ResetVoteEntry } from '../../lib/resetEnhancements';
import type { BadgeTone, Lang, RadarCard } from '../../types/radar';
import { VendorMedal } from '../VendorMedal';

export function badgeClass(tone?: BadgeTone): string {
  switch (tone) {
    case 'accent':
      return 'laly-badge laly-badge-accent';
    case 'warn':
      return 'laly-badge laly-badge-warn';
    case 'danger':
      return 'laly-badge laly-badge-danger';
    case 'blue':
      return 'laly-badge laly-badge-blue';
    case 'purple':
      return 'laly-badge laly-badge-purple';
    default:
      return 'laly-badge laly-badge-muted';
  }
}

/** Hide the vendor pill when upstream data duplicates the full card title verbatim into vendor. */
export function shouldDisplayVendorBadge(vendor: string | undefined, title: string): boolean {
  const v = (vendor ?? '').trim();
  if (!v) return false;
  const normVendor = v.replace(/\s+/g, '').toLowerCase();
  const normTitle = title.trim().replace(/\s+/g, '').toLowerCase();
  return normVendor !== normTitle;
}

interface RadarCardClaimControlsProps {
  lang: Lang;
  card: RadarCard;
  compact?: boolean;
  isClaimable: boolean;
  isClaimedToday: boolean;
  isPermanent: boolean;
  isDailyBenefit: boolean;
  isCloudForever: boolean;
  hasUrl: boolean;
  navIconByHost?: Map<string, string>;
  onToggleTodayStamp?: (card: RadarCard) => void;
  onTogglePermanentBadge?: (card: RadarCard) => void;
}

export const RadarCardClaimControls: React.FC<RadarCardClaimControlsProps> = ({
  lang,
  card,
  compact = false,
  isClaimable,
  isClaimedToday,
  isPermanent,
  isDailyBenefit,
  isCloudForever,
  hasUrl,
  navIconByHost,
  onToggleTodayStamp,
  onTogglePermanentBadge,
}) => {
  if (!isClaimable) return null;

  return (
    <>
      {onToggleTodayStamp && (!compact || isClaimedToday || isDailyBenefit) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isClaimedToday && isDailyBenefit && hasUrl) {
              openExternalUrl(card.url);
            }
            onToggleTodayStamp(card);
          }}
          title={
            isClaimedToday
              ? t(lang, 'stampUndoTitle')
              : isDailyBenefit && hasUrl
                ? t(lang, 'stampGoClaimTitle')
                : t(lang, 'stampManualTitle')
          }
          className="laly-badge cursor-pointer transition-colors"
          style={{
            background: isClaimedToday ? '#dcfce7' : isDailyBenefit ? '#eff6ff' : 'var(--bg)',
            border: `1px solid ${
              isClaimedToday ? '#86efac' : isDailyBenefit ? '#93c5fd' : 'var(--line)'
            }`,
            color: isClaimedToday ? '#166534' : isDailyBenefit ? '#1d4ed8' : 'var(--muted)',
          }}
        >
          {isClaimedToday ? (
            <VendorMedal
              vendor={card.vendor}
              title={card.title}
              url={card.url}
              navIconByHost={navIconByHost}
              variant="stamp"
              size="xs"
            />
          ) : isDailyBenefit && hasUrl ? (
            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          ) : (
            <Circle className="h-2.5 w-2.5 shrink-0" />
          )}
          <span>
            {isClaimedToday
              ? t(lang, 'stampClaimedToday')
              : isDailyBenefit
                ? t(lang, 'stampUnclaimedToday')
                : t(lang, 'stampMarkManual')}
          </span>
        </button>
      )}
      {onTogglePermanentBadge && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePermanentBadge(card);
          }}
          title={
            isPermanent
              ? t(lang, 'badgeUnsetPermanentTitle')
              : t(lang, 'badgeSetPermanentTitle')
          }
          aria-label={t(lang, 'badgeSetPermanent')}
          className="laly-badge cursor-pointer transition-colors"
          style={{
            background: isPermanent ? '#fef3c7' : isCloudForever ? '#fffbeb' : 'var(--bg)',
            border: `1px solid ${
              isPermanent ? '#f59e0b' : isCloudForever ? '#fcd34d' : 'var(--line)'
            }`,
            color: isPermanent ? '#b45309' : isCloudForever ? '#b45309' : 'var(--muted)',
          }}
        >
          {isPermanent ? (
            <VendorMedal
              vendor={card.vendor}
              title={card.title}
              url={card.url}
              navIconByHost={navIconByHost}
              variant="permanent"
              size="xs"
            />
          ) : (
            <Award className="h-2.5 w-2.5 shrink-0" />
          )}
          {(isPermanent || !compact || isCloudForever) && (
            <span>{isPermanent ? t(lang, 'badgePermanent') : t(lang, 'badgeSetPermanent')}</span>
          )}
        </button>
      )}
    </>
  );
};

interface RadarCardFooterProps {
  lang: Lang;
  resetEventId: string;
  resetVoteState?: ResetVoteEntry;
  onResetVote?: (eventId: string, vote: 'yes' | 'no') => void;
}

export const RadarCardFooter: React.FC<RadarCardFooterProps> = ({
  lang,
  resetEventId,
  resetVoteState,
  onResetVote,
}) => {
  if (!resetEventId || !onResetVote) return null;

  return (
    <div
      className="mt-2 flex items-center gap-1.5 border-t pt-1.5 text-[10.5px]"
      style={{ borderColor: 'var(--line)' }}
    >
      <button
        type="button"
        data-testid={`reset-vote-yes-${resetEventId}`}
        onClick={() => onResetVote(resetEventId, 'yes')}
        className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium cursor-pointer"
        style={
          resetVoteState?.myVote === 'yes'
            ? { background: '#dcfce7', borderColor: '#86efac', color: '#166534' }
            : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }
        }
      >
        <span>✅ {lang === 'zh' ? '已到账' : 'Landed'}</span>
        {typeof resetVoteState?.yesCount === 'number' && (
          <span className="tabular-nums opacity-80">({resetVoteState.yesCount})</span>
        )}
      </button>
      <button
        type="button"
        data-testid={`reset-vote-no-${resetEventId}`}
        onClick={() => onResetVote(resetEventId, 'no')}
        className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium cursor-pointer"
        style={
          resetVoteState?.myVote === 'no'
            ? { background: 'var(--danger-bg)', borderColor: 'var(--danger-fg)', color: 'var(--danger-fg)' }
            : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
        }
      >
        <span>❌ {lang === 'zh' ? '没变' : 'Unchanged'}</span>
        {typeof resetVoteState?.noCount === 'number' && (
          <span className="tabular-nums opacity-80">({resetVoteState.noCount})</span>
        )}
      </button>
    </div>
  );
};
