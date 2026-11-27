import React from 'react';
import { ExternalLink, Radio } from 'lucide-react';
import type { ResetSourceInfo } from '../adapters/resetRadar';
import { normalizeSearch, openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import type { Lang } from '../types/radar';

interface ResetSourcesViewProps {
  lang: Lang;
  sources: ResetSourceInfo[];
  sourcesLive: number;
  sourcesTotal: number;
  generatedCst: string;
  quickFilter: string;
}

export const ResetSourcesView: React.FC<ResetSourcesViewProps> = ({
  lang,
  sources,
  sourcesLive,
  sourcesTotal,
  generatedCst,
  quickFilter,
}) => {
  const q = normalizeSearch(quickFilter);
  const filtered = sources.filter((s) => {
    if (!q) return true;
    const hay = normalizeSearch(
      `${s.name} ${s.tierLabel ?? ''} ${s.note ?? ''} ${s.products.join(' ')}`
    );
    return hay.includes(q);
  });

  return (
    <div className="p-3 space-y-2.5">
      <div
        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
        style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
      >
        <div className="min-w-0 text-[11px]" style={{ color: 'var(--accent)' }}>
          <span className="inline-flex items-center gap-1 font-bold">
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>
              {sourcesLive} / {sourcesTotal}
            </span>
          </span>
          {generatedCst && (
            <span className="ml-2 opacity-80 tabular-nums">{generatedCst}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => openExternalUrl('https://lalyvip.com/reset/')}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <span>{t(lang, 'resetOpenSite')}</span>
          <ExternalLink className="h-3 w-3" />
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
          {t(lang, 'resetEmptySources')}
        </div>
      ) : (
        filtered.map((src) => {
          const isOk = src.status === 'ok';
          return (
            <article
              key={src.id}
              className="rounded-xl border p-2.5 space-y-1.5"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {src.url ? (
                    <button
                      type="button"
                      onClick={() => openExternalUrl(src.url)}
                      className="group inline-flex items-start gap-1 text-left text-[12.5px] font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--ink)' }}
                    >
                      <span className="break-words">{src.name}</span>
                      <ExternalLink
                        className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                        style={{ color: 'var(--accent)' }}
                      />
                    </button>
                  ) : (
                    <div className="text-[12.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                      {src.name}
                    </div>
                  )}
                </div>

                <span
                  className={`laly-badge shrink-0 tabular-nums ${
                    isOk ? 'laly-badge-accent' : 'laly-badge-warn'
                  }`}
                >
                  {src.count} {t(lang, 'resetSourceCountUnit')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {src.tierLabel && (
                  <span className="laly-badge laly-badge-blue">{src.tierLabel}</span>
                )}
                {src.statusLabel && (
                  <span className="laly-badge laly-badge-muted">{src.statusLabel}</span>
                )}
                {typeof src.elapsedMs === 'number' && src.elapsedMs > 0 && (
                  <span className="laly-badge laly-badge-muted tabular-nums">
                    {src.elapsedMs}ms
                  </span>
                )}
                {src.products.slice(0, 5).map((p) => (
                  <span key={p} className="laly-badge laly-badge-muted">
                    {p}
                  </span>
                ))}
              </div>

              {src.note && (
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {src.note}
                </p>
              )}
            </article>
          );
        })
      )}
    </div>
  );
};
