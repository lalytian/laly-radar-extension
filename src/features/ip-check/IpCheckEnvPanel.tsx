import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import type { EnvCrossCheckStatus, EnvFingerprintReport, EnvSeverity } from './types';

interface IpCheckEnvPanelProps {
  lang: Lang;
  copy: IpCheckCopy;
  report: EnvFingerprintReport | null;
  loading: boolean;
  onRecheck: () => void;
}

const SEV_STYLE: Record<EnvSeverity, { bg: string; border: string; text: string }> = {
  critical: { bg: 'rgba(220, 38, 38, 0.12)', border: '#ef4444', text: '#b91c1c' },
  high: { bg: 'rgba(234, 88, 12, 0.12)', border: '#f97316', text: '#c2410c' },
  medium: { bg: 'rgba(217, 119, 6, 0.12)', border: '#f59e0b', text: '#b45309' },
  info: { bg: 'var(--soft)', border: 'var(--line)', text: 'var(--muted)' },
};

function checkColor(status: EnvCrossCheckStatus) {
  if (status === 'pass') return '#059669';
  if (status === 'warn' || status === 'pending') return '#d97706';
  return '#dc2626';
}

export const IpCheckEnvPanel: React.FC<IpCheckEnvPanelProps> = ({
  lang,
  copy,
  report,
  loading,
  onRecheck,
}) => {
  const [matrixOpen, setMatrixOpen] = useState(true);
  const [hwOpen, setHwOpen] = useState(false);

  const scoreColor =
    !report ? 'var(--muted)' : report.score >= 85 ? '#059669' : report.score >= 65 ? '#0284c7' : report.score >= 35 ? '#d97706' : '#dc2626';

  return (
    <div data-testid="ip-env-panel" className="space-y-2.5">
      {/* Score Hero */}
      <section
        data-testid="ip-env-score-card"
        className="rounded-xl border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-[18px] font-extrabold tabular-nums"
              style={{ borderColor: scoreColor, color: scoreColor, background: 'var(--bg)' }}
            >
              {report ? report.score : '--'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                  {copy.envScoreTitle}
                </span>
                {report && (
                  <span
                    data-testid="ip-env-grade-badge"
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-bold shrink-0"
                    style={{ background: 'var(--soft)', color: scoreColor }}
                  >
                    {copy.envGradeLabels[report.grade]}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
                {report
                  ? copy.envSummaryStats(report.anomalies.length, report.checkedCount)
                  : copy.envScanningHint}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="ip-env-recheck-btn"
            disabled={loading}
            onClick={onRecheck}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{copy.envRecheckBtn}</span>
          </button>
        </div>
      </section>

      {/* Anomalies */}
      {report && (
        <section
          data-testid="ip-env-anomalies"
          className="rounded-xl border p-2.5 space-y-1.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            {report.anomalies.length === 0 ? (
              <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-[#d97706]" />
            )}
            <span>{copy.envAnomaliesTitle(report.anomalies.length)}</span>
          </div>

          {report.anomalies.length === 0 ? (
            <div className="text-[11px] rounded-lg border px-2 py-1.5" style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: '#047857' }}>
              {copy.envNoAnomaliesHint}
            </div>
          ) : (
            <div className="space-y-1.5">
              {report.anomalies.map((item) => {
                const st = SEV_STYLE[item.severity];
                return (
                  <div
                    key={item.id}
                    data-anomaly-id={item.id}
                    className="rounded-lg border p-2 space-y-1 text-[10.5px]"
                    style={{ background: 'var(--bg)', borderColor: st.border }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold" style={{ color: 'var(--ink)' }}>
                        {item.title[lang]}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[9.5px] font-bold shrink-0"
                        style={{ background: st.bg, color: st.text }}
                      >
                        {copy.envSeverityLabels[item.severity]}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono break-all" style={{ color: 'var(--muted)' }}>
                      {item.measured}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--ink)' }}>
                      {item.advice[lang]}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Cross-Validation Matrix */}
      {report && (
        <section
          className="rounded-xl border p-2.5 space-y-1.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <button
            type="button"
            onClick={() => setMatrixOpen((v) => !v)}
            className="w-full flex items-center justify-between text-[11.5px] font-bold cursor-pointer"
            style={{ color: 'var(--ink)' }}
          >
            <span>{copy.envCrossChecksTitle} ({report.crossChecks.length})</span>
            {matrixOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {matrixOpen && (
            <div className="space-y-1">
              {report.crossChecks.map((chk) => (
                <div
                  key={chk.id}
                  data-crosscheck-id={chk.id}
                  data-crosscheck-status={chk.status}
                  className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px]"
                  style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                >
                  <span className="font-semibold shrink-0" style={{ color: checkColor(chk.status) }}>
                    {chk.label[lang]}
                  </span>
                  <span className="text-right truncate font-mono text-[10px]" style={{ color: 'var(--muted)' }} title={chk.detail}>
                    {chk.detail}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Hardware, Voices, Fonts & HTTP Headers Details */}
      {report && (
        <section
          className="rounded-xl border p-2.5 space-y-1.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <button
            type="button"
            onClick={() => setHwOpen((v) => !v)}
            className="w-full flex items-center justify-between text-[11.5px] font-bold cursor-pointer"
            style={{ color: 'var(--ink)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <span>{copy.envHardwareDetailsTitle}</span>
            </span>
            {hwOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {hwOpen && (
            <div className="space-y-1.5 text-[10px]">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-lg border px-2 py-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                  <div style={{ color: 'var(--muted)' }}>{copy.envDetailLabels.localeTz}</div>
                  <div className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                    {report.snapshot.intlLocale} · {report.snapshot.timeZone}
                  </div>
                </div>
                <div className="rounded-lg border px-2 py-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                  <div style={{ color: 'var(--muted)' }}>{copy.envDetailLabels.voicesFonts}</div>
                  <div className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                    {report.snapshot.voiceTop ?? '--'} ({report.snapshot.voiceCount}) · {report.snapshot.cnFontsDetected.length}
                  </div>
                </div>
                <div className="rounded-lg border px-2 py-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                  <div style={{ color: 'var(--muted)' }}>{copy.envDetailLabels.screenCpuRam}</div>
                  <div className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                    {report.snapshot.screenText} · {report.snapshot.cores ?? '?'}C / {report.snapshot.memoryGb ?? '?'}GB
                  </div>
                </div>
                <div className="rounded-lg border px-2 py-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                  <div style={{ color: 'var(--muted)' }}>{copy.envDetailLabels.canvasApiRaf}</div>
                  <div className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                    {report.snapshot.canvasHashes[0] || '--'} · {report.snapshot.apiSupportedCount}/{report.snapshot.apiTotalCount} · {report.snapshot.rafIntervalMs ?? '--'}ms
                  </div>
                </div>
              </div>
              <div className="rounded-lg border px-2 py-1 truncate font-mono" style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }} title={report.snapshot.webglRenderer}>
                WebGL: {report.snapshot.webglRenderer || '--'}
              </div>
              {report.echoHeaders && (
                <div className="rounded-lg border px-2 py-1 truncate font-mono" style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}>
                  {copy.envDetailLabels.echoUa}: {report.echoHeaders.user_agent || '--'} · {copy.envDetailLabels.echoLang}: {report.echoHeaders.accept_language || '--'}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
