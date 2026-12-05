import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Clock,
  Star,
  AlertCircle,
  Bookmark,
  Bell,
  Flag,
} from 'lucide-react';
import { deriveClaimKey } from '../lib/claims';
import {
  formatCountdown,
  formatLocalDateTime,
  formatRelativeTime,
  formatVendorInitial,
  openExternalUrl,
} from '../lib/format';
import { t } from '../lib/i18n';
import type { ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import type { ResetVoteEntry } from '../lib/resetEnhancements';
import {
  badgeClass,
  shouldDisplayVendorBadge,
  RadarCardClaimControls,
  RadarCardFooter,
} from './card/RadarCardFooter';
import { RadarCardPricing, RadarCollapsibleDealCard } from './card/RadarCardPricing';
import {
  CardTranslateButton,
  CardTranslateOutput,
  CardTranslatedTitle,
  useCardTranslate,
} from '../features/translate/CardTranslateControl';

export { shouldDisplayVendorBadge };

interface RadarCardItemProps {
  lang: Lang;
  card: RadarCard;
  favorited?: boolean;
  onToggleFavorite?: (card: RadarCard) => void;
  todayClaimedKeys?: Set<string>;
  claimBadgesMap?: Map<string, ClaimBadgeItem>;
  navIconByHost?: Map<string, string>;
  onAutoStampCard?: (card: RadarCard) => void;
  onToggleTodayStamp?: (card: RadarCard) => void;
  onTogglePermanentBadge?: (card: RadarCard) => void;
  onQuickRemind?: (card: RadarCard) => void;
  onQuickReport?: (card: RadarCard) => void;
  resetVoteState?: ResetVoteEntry;
  onResetVote?: (eventId: string, vote: 'yes' | 'no') => void;
}

const CardSiteIcon: React.FC<{ title: string; iconUrl: string }> = ({ title, iconUrl }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);

  if (failed) {
    return (
      <span
        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold"
        style={{ background: 'var(--soft)', color: 'var(--accent)' }}
      >
        {formatVendorInitial(title)}
      </span>
    );
  }

  return (
    <img
      src={iconUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="mt-0.5 h-5 w-5 shrink-0 rounded border object-cover"
      style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
    />
  );
};

export const RadarCardItem = React.memo<RadarCardItemProps>(({
  lang,
  card,
  favorited = false,
  onToggleFavorite,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
  onQuickRemind,
  onQuickReport,
  resetVoteState,
  onResetVote,
}) => {
  const isCollapsibleDeal = card.id.startsWith('deal:');
  const resetEventId = card.id.startsWith('reset:') ? card.id.slice('reset:'.length) : '';
  const [expanded, setExpanded] = useState(false);
  const tr = useCardTranslate(
    [
      { id: 'title', text: card.title },
      { id: 'summary', text: card.summary },
    ],
    lang
  );

  const countdown = formatCountdown(card.expiresAt, lang);
  const relTime = formatRelativeTime(card.createdAt, lang);
  const localTime = formatLocalDateTime(card.createdAt);
  const fullTimeTitle = formatLocalDateTime(card.createdAt, { withYear: true });
  const isRawCard = card.id.startsWith('raw:');
  const hasUrl = Boolean(card.url);

  const claimKey = deriveClaimKey(card);
  const isClaimable = Boolean(claimKey);
  const isClaimedToday = Boolean(claimKey && todayClaimedKeys?.has(claimKey));
  const isPermanent = Boolean(
    claimKey && claimBadgesMap?.get(claimKey)?.badge_mode === 'permanent'
  );
  const isDailyBenefit = Boolean(card.filterKeys.daily);
  const isCloudForever = card.id.startsWith('cloud:') && card.filterKeys.kind === 'forever';
  const isContentFav = Boolean(
    card.favKey && !card.favKey.startsWith('site:') && !card.favKey.startsWith('repo:')
  );
  const showVendorBadge = shouldDisplayVendorBadge(card.vendor, card.title);

  const handleOpen = (e: React.MouseEvent) => {
    if (!hasUrl) return;
    e.preventDefault();
    openExternalUrl(card.url);
    if (isClaimable) {
      onAutoStampCard?.(card);
    }
  };

  const renderClaimControls = (compact = false) => (
    <RadarCardClaimControls
      lang={lang}
      card={card}
      compact={compact}
      isClaimable={isClaimable}
      isClaimedToday={isClaimedToday}
      isPermanent={isPermanent}
      isDailyBenefit={isDailyBenefit}
      isCloudForever={isCloudForever}
      hasUrl={hasUrl}
      navIconByHost={navIconByHost}
      onToggleTodayStamp={onToggleTodayStamp}
      onTogglePermanentBadge={onTogglePermanentBadge}
    />
  );

  if (isCollapsibleDeal) {
    return (
      <RadarCollapsibleDealCard
        lang={lang}
        card={card}
        expanded={expanded}
        onToggleExpand={() => setExpanded((v) => !v)}
        onCollapse={() => setExpanded(false)}
        hasUrl={hasUrl}
        favorited={favorited}
        isPermanent={isPermanent}
        isClaimedToday={isClaimedToday}
        navIconByHost={navIconByHost}
        onOpen={handleOpen}
        onToggleFavorite={onToggleFavorite}
        onQuickRemind={onQuickRemind}
        onQuickReport={onQuickReport}
        renderClaimControls={renderClaimControls}
      />
    );
  }

  return (
    <article
      className={`min-w-0 overflow-hidden rounded-xl border p-3 transition-colors ${card.expired ? 'opacity-65' : ''}`}
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          {card.iconUrl && <CardSiteIcon title={card.title} iconUrl={card.iconUrl} />}
          <div className="min-w-0 flex-1">
            {hasUrl ? (
              <a
                href={card.url}
                onClick={handleOpen}
                className="group inline-flex items-start gap-1 text-[13px] font-semibold leading-snug hover:underline"
                style={{ color: 'var(--ink)' }}
              >
                <span className="break-words">{card.title}</span>
                <ExternalLink
                  className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                  style={{ color: 'var(--accent)' }}
                />
              </a>
            ) : (
              <h3 className="text-[13px] font-semibold leading-snug break-words">{card.title}</h3>
            )}
            <CardTranslatedTitle text={tr.translated.title} active={tr.active} />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {typeof card.score === 'number' && card.score > 0 && (
            <span
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--accent)' }}
            >
              <Star className="h-3 w-3 fill-current" />
              {Number.isInteger(card.score) ? card.score : card.score.toFixed(1)}
            </span>
          )}
          {onToggleFavorite && card.favKey && (
            <button
              type="button"
              onClick={() => onToggleFavorite(card)}
              title={
                isContentFav
                  ? favorited
                    ? t(lang, 'bookmarkRemove')
                    : t(lang, 'bookmarkAdd')
                  : favorited
                    ? t(lang, 'favoriteRemove')
                    : t(lang, 'favoriteAdd')
              }
              aria-label={
                isContentFav
                  ? favorited
                    ? t(lang, 'bookmarkRemove')
                    : t(lang, 'bookmarkAdd')
                  : favorited
                    ? t(lang, 'favoriteRemove')
                    : t(lang, 'favoriteAdd')
              }
              className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
              style={{
                borderColor: favorited ? '#d97706' : 'var(--line)',
                background: favorited ? 'var(--warn-bg)' : 'var(--bg)',
                color: favorited ? '#d97706' : 'var(--muted)',
              }}
            >
              {isContentFav ? (
                <Bookmark className={`h-3 w-3 ${favorited ? 'fill-current' : ''}`} />
              ) : (
                <Star className={`h-3 w-3 ${favorited ? 'fill-current' : ''}`} />
              )}
            </button>
          )}
          {onQuickRemind && (
            <button
              type="button"
              data-testid="card-reminder-btn"
              onClick={() => onQuickRemind(card)}
              title={lang === 'zh' ? '设提醒' : 'Remind'}
              aria-label={lang === 'zh' ? '设提醒' : 'Remind'}
              className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
              style={{
                borderColor: 'var(--line)',
                background: 'var(--bg)',
                color: 'var(--muted)',
              }}
            >
              <Bell className="h-3 w-3" />
            </button>
          )}
          {onQuickReport && (
            <button
              type="button"
              data-testid="card-report-btn"
              onClick={() => onQuickReport(card)}
              title={lang === 'zh' ? '报失效' : 'Report'}
              aria-label={lang === 'zh' ? '报失效' : 'Report'}
              className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer hover:border-[var(--warn-fg)]"
              style={{
                borderColor: 'var(--line)',
                background: 'var(--bg)',
                color: 'var(--muted)',
              }}
            >
              <Flag className="h-3 w-3" />
            </button>
          )}
          <CardTranslateButton
            lang={lang}
            active={tr.active}
            loading={tr.loading}
            onClick={() => void tr.toggle()}
          />
        </div>
      </div>

      <div className="mt-1.5 min-w-0 flex flex-wrap items-center gap-1">
        {(relTime || localTime) && (
          <span
            className="laly-badge laly-badge-muted tabular-nums"
            title={fullTimeTitle || undefined}
          >
            {isRawCard
              ? relTime && localTime && relTime !== localTime
                ? `${relTime} · ${localTime}`
                : localTime || relTime
              : relTime || localTime}
          </span>
        )}
        {showVendorBadge && card.vendor && (
          <span
            className="laly-badge font-semibold"
            title={card.vendor}
            style={{ background: 'var(--bg)', color: 'var(--ink)', border: '1px solid var(--line)' }}
          >
            <span className="min-w-0 truncate">{card.vendor}</span>
          </span>
        )}
        {card.badges.map((b, i) => (
          <span key={`${card.id}:b:${i}`} className={badgeClass(b.tone)} title={b.text}>
            <span className="min-w-0 truncate">{b.text}</span>
          </span>
        ))}
        {countdown && (
          <span
            className={`laly-badge tabular-nums ${
              countdown.expired
                ? 'laly-badge-muted'
                : countdown.urgent
                  ? 'laly-badge-danger'
                  : 'laly-badge-warn'
            }`}
          >
            <Clock className="h-2.5 w-2.5 shrink-0" />
            {countdown.text}
          </span>
        )}
        {renderClaimControls(true)}
      </div>

      {card.metaLine && (
        <p className="mt-1.5 text-[11.5px] font-semibold tabular-nums break-words" style={{ color: 'var(--accent)' }}>
          {card.metaLine}
        </p>
      )}

      {card.summary && (
        <p className="mt-1 text-[12px] leading-relaxed break-words" style={{ color: 'var(--muted)' }}>
          {card.summary}
        </p>
      )}

      <CardTranslateOutput
        lang={lang}
        active={tr.active}
        tgt={tr.tgt}
        lines={[{ text: tr.translated.summary }]}
        errorMessage={tr.errorMessage}
      />

      {card.warningText && (
        <div
          className="mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] leading-relaxed"
          style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="break-words">{card.warningText}</span>
        </div>
      )}

      <RadarCardPricing lang={lang} card={card} />
      <RadarCardFooter
        lang={lang}
        resetEventId={resetEventId}
        resetVoteState={resetVoteState}
        onResetVote={onResetVote}
      />
    </article>
  );
});

RadarCardItem.displayName = 'RadarCardItem';
