import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import {
  formatConfidencePct,
  formatProviderSummary,
  localizeRiskFlag,
} from './ipCheckLocalize';
import type { IpCheckData, IpCheckMeta, IpProviderStatus, IpRiskGrade } from './types';

interface IpCheckRiskSectionProps {
  lang: Lang;
  signedIn: boolean;
  copy: IpCheckCopy;
  data: IpCheckData;
  meta: IpCheckMeta | null;
  loadingDeep?: boolean;
  onRunDeep?: () => void;
}

const GRADE_STYLE: Record<IpRiskGrade, { bg: string; border: string; text: string }> = {
  clean: { bg: 'rgba(5, 150, 105, 0.12)', border: '#10b981', text: '#047857' },
  low: { bg: 'rgba(14, 165, 233, 0.12)', border: '#0ea5e9', text: '#0369a1' },
  medium: { bg: 'rgba(217, 119, 6, 0.14)', border: '#f59e0b', text: '#b45309' },
  high: { bg: 'rgba(220, 38, 38, 0.12)', border: '#ef4444', text: '#b91c1c' },
  unknown: { bg: 'var(--soft)', border: 'var(--line)', text: 'var(--muted)' },
};

function providerBadgeStyle(status: IpProviderStatus) {
  if (status === 'ok') return { bg: 'rgba(5, 150, 105, 0.12)', color: '#047857' };
  if (status === 'budget_capped' || status === 'skipped' || status === 'unconfigured') {
    return { bg: 'var(--soft)', color: 'var(--muted)' };
  }
  if (status === 'timeout' || status === 'rate_limited') {
    return { bg: 'rgba(217, 119, 6, 0.14)', color: '#b45309' };
  }
  return { bg: 'rgba(220, 38, 38, 0.12)', color: '#b91c1c' };
}

export const IpCheckRiskSection: React.FC<IpCheckRiskSectionProps> = ({
  lang,
  signedIn,
  copy,
  data,
  meta,
  loadingDeep,
  onRunDeep,
}) => {
  const allUnconfigured =
    data.providers.length > 0 &&
    data.providers.every((p) => p.status === 'unconfigured' || p.status === 'skipped');
  const shouldAutoExpand = allUnconfigured || data.mode === 'deep';
  const [providersOpen, setProvidersOpen] = useState(shouldAutoExpand);

  useEffect(() => {
    if (shouldAutoExpand) setProvidersOpen(true);
  }, [shouldAutoExpand]);

  const risk = data.risk;
  const style = GRADE_STYLE[risk?.grade ?? 'unknown'];
  const confidenceText = risk ? formatConfidencePct(risk.confidence) : null;

  return (
    <section
      data-testid="ip-check-risk-card"
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
          {risk?.grade === 'high' ? (
            <ShieldAlert className="h-3.5 w-3.5 text-[#dc2626]" />
          ) : risk?.grade === 'clean' || risk?.grade === 'low' ? (
            <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
          ) : (
            <ShieldQuestion className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} />
          )}
          <span>{copy.purityTitle}</span>
        </span>

        {meta?.quota && (
          <span
            data-testid="ip-check-quota-pill"
            className="rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {copy.quotaLabel(
              meta.quota.remaining,
              meta.quota.limit,
              meta.quota.window,
              meta.quota.tier,
              data.mode,
              signedIn
            )}
          </span>
        )}
      </div>

      {allUnconfigured && (
        <div
          data-testid="ip-check-backend-unconfigured"
          className="rounded-lg border px-2 py-1.5 text-[10.5px] leading-snug"
          style={{
            background: 'rgba(217, 119, 6, 0.12)',
            borderColor: '#f59e0b',
            color: '#92400e',
          }}
        >
          {copy.backendUnconfiguredBanner}
        </div>
      )}

      {risk ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg border px-2 py-1.5 text-center" style={{ background: style.bg, borderColor: style.border }}>
              <div className="text-[10px]" style={{ color: 'var(--muted)' }}>{copy.purityScoreLabel}</div>
              <div data-testid="ip-check-purity-score" className="text-[16px] font-extrabold tabular-nums leading-tight" style={{ color: style.text }}>
                {risk.purity_score ?? '--'}
              </div>
            </div>
            <div className="rounded-lg border px-2 py-1.5 text-center" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
              <div className="text-[10px]" style={{ color: 'var(--muted)' }}>{copy.riskScoreLabel}</div>
              <div className="text-[16px] font-bold tabular-nums leading-tight" style={{ color: 'var(--ink)' }}>
                {risk.score ?? '--'}
              </div>
            </div>
            <div className="rounded-lg border px-2 py-1.5 text-center" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
              <div className="text-[10px]" style={{ color: 'var(--muted)' }}>{copy.abuseReportsLabel}</div>
              <div className="text-[16px] font-bold tabular-nums leading-tight" style={{ color: 'var(--ink)' }}>
                {risk.abuse_reports ?? 0}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            <span
              data-testid="ip-check-grade-badge"
              className="rounded-md border px-1.5 py-0.5 font-bold"
              style={{ background: style.bg, borderColor: style.border, color: style.text }}
            >
              {copy.gradeLabels[risk.grade]}
            </span>
            {confidenceText && (
              <span className="rounded-md px-1.5 py-0.5" style={{ background: 'var(--soft)', color: 'var(--muted)' }}>
                {copy.confidenceLabel}: {confidenceText}
              </span>
            )}
            {typeof risk.sources_used === 'number' && risk.sources_used > 0 && (
              <span className="rounded-md px-1.5 py-0.5" style={{ background: 'var(--soft)', color: 'var(--accent)' }}>
                {copy.sourcesWeightedLabel(risk.sources_used)}
              </span>
            )}
            {risk.flags.map((flag) => (
              <span
                key={flag}
                className="rounded-md border px-1.5 py-0.5 font-medium"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {localizeRiskFlag(flag, lang)}
              </span>
            ))}
          </div>

          {risk.ai_risk_hints.length > 0 && (
            <ul className="space-y-1 text-[10.5px] pl-3.5 list-disc" style={{ color: 'var(--muted)' }}>
              {risk.ai_risk_hints.map((hint, idx) => (
                <li key={idx}>{hint}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--muted)' }}>
          <span className="min-w-0 leading-snug">{copy.deepPromptHint}</span>
          {onRunDeep && (
            <button
              type="button"
              data-testid="ip-check-inline-run-deep"
              disabled={loadingDeep}
              onClick={onRunDeep}
              className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {loadingDeep ? copy.runningDeepBtn : copy.runDeepBtn}
            </button>
          )}
        </div>
      )}

      {data.providers.length > 0 && (
        <div className="pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
          <button
            type="button"
            data-testid="ip-check-providers-toggle"
            aria-expanded={providersOpen}
            onClick={() => setProvidersOpen((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-semibold cursor-pointer py-0.5"
            style={{ color: 'var(--accent)' }}
          >
            <span>
              {copy.providersToggle(
                meta?.providers_ok ?? data.providers.filter((p) => p.status === 'ok').length,
                meta?.providers_total ?? data.providers.length
              )}
            </span>
            {providersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {providersOpen && (
            <div data-testid="ip-check-providers-list" className="mt-1.5 space-y-1">
              {data.providers.map((p) => {
                const pill = providerBadgeStyle(p.status);
                const summaryText = formatProviderSummary(p.summary, lang);
                const detailLine = summaryText || p.detail;
                const weight = risk?.weights_applied?.[p.id];
                const weightPct = typeof weight === 'number' ? Math.round(weight * 100) : null;
                return (
                  <div
                    key={p.id}
                    data-provider-id={p.id}
                    data-provider-status={p.status}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px]"
                    style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                          {p.name || p.id}
                        </span>
                        {weightPct !== null && (
                          <span className="rounded px-1 text-[9px]" style={{ background: 'var(--soft)', color: 'var(--muted)' }}>
                            {copy.weightLabel(weightPct)}
                          </span>
                        )}
                      </div>
                      {detailLine && (
                        <div className="text-[9.5px] truncate" style={{ color: 'var(--muted)' }} title={detailLine}>
                          {detailLine}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5 tabular-nums">
                      {typeof p.score === 'number' && (
                        <span className="font-bold text-[10px]" style={{ color: 'var(--ink)' }}>
                          {copy.scoreShortLabel(p.score)}
                        </span>
                      )}
                      {typeof p.latency_ms === 'number' && p.latency_ms > 0 && (
                        <span className="text-[9.5px]" style={{ color: 'var(--muted)' }}>{p.latency_ms}ms</span>
                      )}
                      <span
                        className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold"
                        style={{ background: pill.bg, color: pill.color }}
                      >
                        {copy.statusLabels[p.status]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
