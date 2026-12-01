import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Clock,
  Star,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Award,
  Bookmark,
  Circle,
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
import type { BadgeTone, ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import { VendorMedal } from './VendorMedal';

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
}

function badgeClass(tone?: BadgeTone): string {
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

export const RadarCardItem: React.FC<RadarCardItemProps> = ({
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
}) => {
  const isCollapsibleDeal = card.id.startsWith('deal:');
  const [expanded, setExpanded] = useState(false);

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

  const renderClaimControls = (compact = false) => {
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

  if (isCollapsibleDeal) {
    return (
      <article
        className={`min-w-0 overflow-hidden rounded-xl border p-2.5 transition-colors ${card.expired ? 'opacity-65' : ''}`}
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex flex-1 min-w-0 items-start gap-1 text-left cursor-pointer group"
          >
            {expanded ? (
              <ChevronDown
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--accent)' }}
              />
            ) : (
              <ChevronRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--muted)' }}
              />
            )}
            <span
              className="text-[13px] font-semibold leading-snug break-words group-hover:underline"
              style={{ color: 'var(--ink)' }}
            >
              {card.title}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {typeof card.score === 'number' && card.score > 0 && (
              <span
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums"
                style={{ color: 'var(--accent)' }}
              >
                <Star className="h-3 w-3 fill-current" />
                {Number.isInteger(card.score) ? card.score : card.score.toFixed(1)}
              </span>
            )}
            {hasUrl && (
              <a
                href={card.url}
                onClick={handleOpen}
                title={t(lang, 'openLinkNewTab')}
                aria-label={t(lang, 'openLinkNewTab')}
                className="inline-flex h-5 w-5 items-center justify-center rounded border opacity-75 hover:opacity-100"
                style={{
                  borderColor: 'var(--line)',
                  background: 'var(--bg)',
                  color: 'var(--accent)',
                }}
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {onToggleFavorite && card.favKey && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(card);
                }}
                title={favorited ? t(lang, 'bookmarkRemove') : t(lang, 'bookmarkAdd')}
                aria-label={favorited ? t(lang, 'bookmarkRemove') : t(lang, 'bookmarkAdd')}
                className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
                style={{
                  borderColor: favorited ? '#d97706' : 'var(--line)',
                  background: favorited ? 'var(--warn-bg)' : 'var(--bg)',
                  color: favorited ? '#d97706' : 'var(--muted)',
                }}
              >
                <Bookmark className={`h-3 w-3 ${favorited ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        </div>

        <div className="mt-1.5 pl-4.5 min-w-0 flex flex-wrap items-center gap-1">
          {relTime && (
            <span className="laly-badge laly-badge-muted tabular-nums">{relTime}</span>
          )}
          {showVendorBadge && card.vendor && (
            <span
              className="laly-badge font-semibold"
              title={card.vendor}
              style={{
                background: 'var(--bg)',
                color: 'var(--ink)',
                border: '1px solid var(--line)',
              }}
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
          {isPermanent && (
            <span
              className="laly-badge"
              style={{
                background: '#fef3c7',
                border: '1px solid #f59e0b',
                color: '#b45309',
              }}
            >
              <VendorMedal
                vendor={card.vendor}
                title={card.title}
                url={card.url}
                navIconByHost={navIconByHost}
                variant="permanent"
                size="xs"
              />
              {t(lang, 'badgePermanent')}
            </span>
          )}
          {isClaimedToday && (
            <span
              className="laly-badge"
              style={{
                background: '#dcfce7',
                border: '1px solid #86efac',
                color: '#166534',
              }}
            >
              <VendorMedal
                vendor={card.vendor}
                title={card.title}
                url={card.url}
                navIconByHost={navIconByHost}
                variant="stamp"
                size="xs"
              />
              {t(lang, 'stampClaimedToday')}
            </span>
          )}
        </div>

        {expanded && (
          <div
            className="mt-2 ml-4.5 rounded-lg border p-2.5 space-y-2"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            {card.metaLine && (
              <p
                className="text-[11.5px] font-semibold tabular-nums break-words"
                style={{ color: 'var(--accent)' }}
              >
                {card.metaLine}
              </p>
            )}

            {card.summary ? (
              <p
                className="text-[12px] leading-relaxed break-words"
                style={{ color: 'var(--ink)' }}
              >
                {card.summary}
              </p>
            ) : (
              !card.detailBlocks?.length &&
              !card.warningText && (
                <p className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                  {t(lang, 'noDealSummary')}
                </p>
              )
            )}

            {card.warningText && (
              <div
                className="flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[11px] leading-relaxed"
                style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="break-words">{card.warningText}</span>
              </div>
            )}

            {card.detailBlocks && card.detailBlocks.length > 0 && (
              <div className="space-y-1 text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                {card.detailBlocks.map((block, idx) => (
                  <div key={idx} className="break-words">
                    <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                      {block.label}:{' '}
                    </span>
                    <span>{block.text}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {hasUrl && (
                  <button
                    type="button"
                    onClick={handleOpen}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{ background: '#285a40', color: '#fffefa' }}
                  >
                    {t(lang, 'openLink')}
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
                {renderClaimControls(false)}
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="text-[11px] font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--muted)' }}
              >
                {t(lang, 'collapse')}
              </button>
            </div>
          </div>
        )}
      </article>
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

      {card.warningText && (
        <div
          className="mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] leading-relaxed"
          style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="break-words">{card.warningText}</span>
        </div>
      )}

      {card.pricingTable && card.pricingTable.rows.length > 0 && (
        <div
          className="mt-2 overflow-x-auto rounded-lg border"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
        >
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--muted)' }}>
                {card.pricingTable.headers.map((h) => (
                  <th key={h} className="px-2 py-1 text-left font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {card.pricingTable.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  style={{
                    borderBottom:
                      rIdx < card.pricingTable!.rows.length - 1 ? '1px solid var(--line)' : 'none',
                  }}
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-2 py-1 align-top ${cIdx === 0 ? 'font-semibold whitespace-nowrap' : ''}`}
                      style={{ color: cIdx === 1 ? 'var(--accent)' : 'var(--ink)' }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {card.detailBlocks && card.detailBlocks.length > 0 && (
        <details className="mt-2 group">
          <summary
            className="cursor-pointer select-none text-[11px] font-semibold hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            {t(lang, 'expandDetails')} ({card.detailBlocks.length})
          </summary>
          <div
            className="mt-1.5 space-y-1 rounded-lg p-2 text-[11px] leading-relaxed"
            style={{ background: 'var(--bg)', color: 'var(--muted)' }}
          >
            {card.detailBlocks.map((block, idx) => (
              <div key={idx} className="break-words">
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                  {block.label}:{' '}
                </span>
                <span>{block.text}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
};
