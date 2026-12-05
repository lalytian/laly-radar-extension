import React from 'react';
import {
  AlertCircle,
  Bell,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Flag,
  Star,
} from 'lucide-react';
import { formatCountdown, formatRelativeTime } from '../../lib/format';
import { t } from '../../lib/i18n';
import type { Lang, RadarCard } from '../../types/radar';
import { VendorMedal } from '../VendorMedal';
import { badgeClass, shouldDisplayVendorBadge } from './RadarCardFooter';
import {
  CardTranslateButton,
  CardTranslateOutput,
  CardTranslatedTitle,
  useCardTranslate,
} from '../../features/translate/CardTranslateControl';

interface RadarCardPricingProps {
  lang: Lang;
  card: RadarCard;
}

export const RadarCardPricing: React.FC<RadarCardPricingProps> = ({ lang, card }) => {
  return (
    <>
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
    </>
  );
};

interface RadarCollapsibleDealCardProps {
  lang: Lang;
  card: RadarCard;
  expanded: boolean;
  onToggleExpand: () => void;
  onCollapse: () => void;
  hasUrl: boolean;
  favorited: boolean;
  isPermanent: boolean;
  isClaimedToday: boolean;
  navIconByHost?: Map<string, string>;
  onOpen: (e: React.MouseEvent) => void;
  onToggleFavorite?: (card: RadarCard) => void;
  onQuickRemind?: (card: RadarCard) => void;
  onQuickReport?: (card: RadarCard) => void;
  renderClaimControls: (compact?: boolean) => React.ReactNode;
}

export const RadarCollapsibleDealCard: React.FC<RadarCollapsibleDealCardProps> = ({
  lang,
  card,
  expanded,
  onToggleExpand,
  onCollapse,
  hasUrl,
  favorited,
  isPermanent,
  isClaimedToday,
  navIconByHost,
  onOpen,
  onToggleFavorite,
  onQuickRemind,
  onQuickReport,
  renderClaimControls,
}) => {
  const countdown = formatCountdown(card.expiresAt, lang);
  const relTime = formatRelativeTime(card.createdAt, lang);
  const showVendorBadge = shouldDisplayVendorBadge(card.vendor, card.title);
  const tr = useCardTranslate(
    [
      { id: 'title', text: card.title },
      { id: 'summary', text: card.summary },
    ],
    lang
  );

  return (
    <article
      className={`min-w-0 overflow-hidden rounded-xl border p-2.5 transition-colors ${card.expired ? 'opacity-65' : ''}`}
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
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
              onClick={onOpen}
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
          {onQuickRemind && (
            <button
              type="button"
              data-testid="card-reminder-btn"
              onClick={(e) => {
                e.stopPropagation();
                onQuickRemind(card);
              }}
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
              onClick={(e) => {
                e.stopPropagation();
                onQuickReport(card);
              }}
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
            onClick={(e) => {
              e.stopPropagation();
              void tr.toggle();
            }}
          />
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

      <div className="pl-4.5">
        <CardTranslatedTitle text={tr.translated.title} active={tr.active} />
        <CardTranslateOutput
          lang={lang}
          active={tr.active}
          tgt={tr.tgt}
          lines={[{ text: tr.translated.summary }]}
          errorMessage={tr.errorMessage}
        />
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
                  onClick={onOpen}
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
              onClick={onCollapse}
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
};
