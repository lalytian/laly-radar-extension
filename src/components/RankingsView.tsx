import React, { useState } from 'react';
import { ExternalLink, Trophy } from 'lucide-react';
import type {
  ExternalLeaderboardItem,
  RankingsCategory,
  RankingsResult,
} from '../adapters/rankings';
import { normalizeSearch, openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import type { Lang } from '../types/radar';
import { VendorMedal } from './VendorMedal';

interface RankingsViewProps {
  lang: Lang;
  categoryFilter: RankingsCategory;
  data: RankingsResult;
  quickFilter: string;
  navIconByHost?: Map<string, string>;
}

export const RankingsView: React.FC<RankingsViewProps> = ({
  lang,
  categoryFilter,
  data,
  quickFilter,
  navIconByHost,
}) => {
  const [previewFailed, setPreviewFailed] = useState(false);
  const q = normalizeSearch(quickFilter);
  const mc = data.modelsCard;

  const showAaCard =
    Boolean(mc) &&
    (categoryFilter === 'all' || categoryFilter === 'general') &&
    (!q ||
      normalizeSearch(
        `artificial analysis ${mc?.subtitle ?? ''} ${mc?.attribution ?? ''} ${mc?.note ?? ''}`
      ).includes(q));

  const filteredBoards: ExternalLeaderboardItem[] = data.externalBoards.filter((b) => {
    if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
    if (!q) return true;
    return normalizeSearch(`${b.name} ${b.nameEn} ${b.provider} ${b.tag} ${b.summary}`).includes(q);
  });

  if (!showAaCard && filteredBoards.length === 0) {
    return (
      <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
        {t(lang, 'emptyDefault')}
      </div>
    );
  }

  return (
    <div className="p-3 space-y-3">
      {showAaCard && mc && (
        <section
          className="rounded-xl border p-3 space-y-2.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 flex items-center gap-2">
              <VendorMedal
                vendor={mc.key === 'value' ? 'Laly' : 'Artificial Analysis'}
                title={mc.key === 'value' ? 'Laly Value' : 'Artificial Analysis'}
                url={mc.links.trends || mc.links.models}
                navIconByHost={navIconByHost}
                variant="stamp"
                size="sm"
              />
              <div className="min-w-0">
                <h3 className="text-[13px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                  {mc.key === 'value'
                    ? lang === 'zh'
                      ? 'Laly · 综合价值榜'
                      : 'Laly · Value Rankings'
                    : `Artificial Analysis · ${lang === 'zh' ? '智能指数' : 'Intelligence Index'}`}
                </h3>
                {mc.attribution && (
                  <p className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
                    {mc.attribution}
                  </p>
                )}
              </div>
            </div>
            <span className="laly-badge laly-badge-warn shrink-0">
              {t(lang, 'rankDisclaimerBadge')}
            </span>
          </div>

          {mc.items.length > 0 ? (
            <div
              className="overflow-x-auto rounded-lg border"
              style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
            >
              <table className="w-full border-collapse text-[11px]">
                <tbody>
                  {mc.items.slice(0, 15).map((item, idx) => (
                    <tr
                      key={`${item.rank ?? idx}-${item.name ?? ''}`}
                      onClick={item.url ? () => openExternalUrl(item.url) : undefined}
                      className={item.url ? 'cursor-pointer hover:bg-[var(--soft)]' : undefined}
                      style={{
                        borderBottom: idx < mc.items.length - 1 ? '1px solid var(--line)' : 'none',
                      }}
                    >
                      <td className="px-2 py-1 font-bold tabular-nums w-8" style={{ color: 'var(--accent)' }}>
                        #{item.rank ?? idx + 1}
                      </td>
                      <td className="px-2 py-1 font-semibold" style={{ color: 'var(--ink)' }}>
                        {item.name}
                      </td>
                      <td className="px-2 py-1 text-right font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                        {item.score ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : mc.previewImageUrl && !previewFailed ? (
            <button
              type="button"
              onClick={() =>
                openExternalUrl(mc.links.trends || mc.links.models || 'https://artificialanalysis.ai/')
              }
              className="block w-full overflow-hidden rounded-lg border text-left cursor-pointer group hover:border-[var(--accent)]"
              style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
            >
              <img
                src={mc.previewImageUrl}
                alt={mc.previewLabel || 'Artificial Analysis Preview'}
                loading="lazy"
                onError={() => setPreviewFailed(true)}
                className="block w-full h-auto"
              />
              <div
                className="flex items-center justify-between gap-2 border-t px-2.5 py-1.5 text-[10.5px]"
                style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                <span className="truncate">
                  {mc.previewUpdatedAt
                    ? `${t(lang, 'rankPreviewUpdated')} ${mc.previewUpdatedAt.slice(0, 10)}`
                    : mc.previewLabel || 'Artificial Analysis'}
                </span>
                <ExternalLink
                  className="h-3 w-3 shrink-0 opacity-70 group-hover:opacity-100"
                  style={{ color: 'var(--accent)' }}
                />
              </div>
            </button>
          ) : null}

          {mc.note && (
            <p
              className="rounded-lg border border-dashed px-2.5 py-1.5 text-[10.5px] leading-relaxed"
              style={{ borderColor: 'var(--line)', background: 'var(--bg)', color: 'var(--muted)' }}
            >
              {mc.note}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {(mc.links.trends || mc.links.models) && (
              <button
                type="button"
                onClick={() => openExternalUrl(mc.links.trends || mc.links.models)}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                <span>{mc.ctaLabel}</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
            {mc.links.models && (
              <button
                type="button"
                onClick={() => openExternalUrl(mc.links.models)}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <span>{t(lang, 'rankModelsTotal')}</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
            )}
            {mc.links.methodology && (
              <button
                type="button"
                onClick={() => openExternalUrl(mc.links.methodology)}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                <span>{t(lang, 'rankMethodology')}</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        </section>
      )}

      {filteredBoards.length > 0 && (
        <>
          <div className="flex items-center justify-between px-0.5">
            <span className="inline-flex items-center gap-1 text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
              <Trophy className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <span>{t(lang, 'rankExternalTitle')}</span>
            </span>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--muted)' }}>
              {filteredBoards.length}
            </span>
          </div>

          <div className="space-y-2">
            {filteredBoards.map((board) => (
              <article
                key={board.id}
                className="rounded-xl border p-2.5 space-y-1.5 transition-colors hover:border-[var(--accent)]"
                style={{
                  background: 'var(--paper)',
                  borderColor: board.featured ? 'var(--accent)' : 'var(--line)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 flex items-center gap-2">
                    <VendorMedal
                      vendor={board.provider}
                      title={board.name}
                      url={board.url}
                      navIconByHost={navIconByHost}
                      variant={board.featured ? 'permanent' : 'plain'}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openExternalUrl(board.url)}
                        className="group inline-flex items-center gap-1 text-left text-[12.5px] font-bold hover:underline cursor-pointer"
                        style={{ color: 'var(--ink)' }}
                      >
                        <span className="truncate">{lang === 'zh' ? board.name : board.nameEn}</span>
                        <ExternalLink
                          className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                          style={{ color: 'var(--accent)' }}
                        />
                      </button>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        <span className="laly-badge laly-badge-muted">{board.provider}</span>
                        <span
                          className={`laly-badge ${
                            board.featured ? 'laly-badge-accent' : 'laly-badge-blue'
                          }`}
                        >
                          {lang === 'zh' ? board.tag : board.tagEn}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openExternalUrl(board.url)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      background: 'var(--soft)',
                      borderColor: 'var(--line)',
                      color: 'var(--accent)',
                    }}
                  >
                    <span>{t(lang, 'rankOpenOfficial')}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </button>
                </div>

                <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {lang === 'zh' ? board.summary : board.summaryEn}
                </p>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
