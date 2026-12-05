import React from 'react';
import { Activity, CheckCircle2, Globe, Radio, ShieldAlert, XCircle } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import { localizeWebRtcStatus } from './ipCheckLocalize';
import { BUILTIN_SPLIT_PROBES } from './ipCheckProbes';
import type {
  AiEnvAuditReport,
  AiSitePingResult,
  SplitRouteProbeResult,
  WebRtcLeakResult,
} from './types';

const BUILTIN_LABEL_BY_ID = new Map(BUILTIN_SPLIT_PROBES.map((b) => [b.id, b.label]));

interface IpCheckProbesSectionProps {
  lang: Lang;
  copy: IpCheckCopy;
  audit: AiEnvAuditReport;
  webrtc: WebRtcLeakResult | null;
  aiPings: AiSitePingResult[];
  splitRoutes: SplitRouteProbeResult[];
  loadingProbes: boolean;
}

function statusColor(status: 'pass' | 'warn' | 'fail') {
  if (status === 'pass') return '#059669';
  if (status === 'warn') return '#d97706';
  return '#dc2626';
}

export const IpCheckProbesSection: React.FC<IpCheckProbesSectionProps> = ({
  lang,
  copy,
  audit,
  webrtc,
  aiPings,
  splitRoutes,
  loadingProbes,
}) => {
  const overallColor =
    audit.overall === 'good' ? '#059669' : audit.overall === 'warn' ? '#d97706' : '#dc2626';

  return (
    <div className="space-y-2">
      {/* AI Anti-Risk Environment Audit */}
      <section
        data-testid="ip-check-ai-audit"
        className="rounded-xl border p-2.5 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            <Activity className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{copy.aiAuditTitle}</span>
          </span>
          <span
            data-testid="ip-check-ai-audit-overall"
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ background: 'var(--soft)', color: overallColor }}
          >
            {copy.aiAuditOverall[audit.overall]}
          </span>
        </div>

        <div className="space-y-1">
          {audit.items.map((item) => (
            <div
              key={item.id}
              data-audit-id={item.id}
              data-audit-status={item.status}
              className="flex items-start justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <span className="inline-flex items-center gap-1 font-semibold shrink-0" style={{ color: statusColor(item.status) }}>
                {item.status === 'pass' ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                ) : item.status === 'warn' ? (
                  <ShieldAlert className="h-3 w-3 shrink-0" />
                ) : (
                  <XCircle className="h-3 w-3 shrink-0" />
                )}
                <span>{item.label[lang]}</span>
              </span>
              <span className="text-right truncate" style={{ color: 'var(--muted)' }} title={item.detail[lang]}>
                {item.detail[lang]}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Split-Route Multi-Source Probes + WebRTC */}
      <section
        data-testid="ip-check-split-routes"
        className="rounded-xl border p-2.5 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            <Globe className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{copy.splitRoutesTitle}</span>
          </span>
          {webrtc && (
            <span
              data-testid="ip-check-webrtc-badge"
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{
                background: 'var(--soft)',
                color: webrtc.status === 'leak' ? '#dc2626' : '#059669',
              }}
            >
              WebRTC: {localizeWebRtcStatus(webrtc.status, lang)}
              {webrtc.mdnsHosts && webrtc.mdnsHosts.length > 0 ? ' · mDNS' : ''}
            </span>
          )}
        </div>

        {webrtc && (webrtc.publicIps.length > 0 || (webrtc.mdnsHosts?.length ?? 0) > 0) && (
          <div className="flex flex-wrap gap-1 text-[9.5px]" style={{ color: 'var(--muted)' }}>
            {webrtc.publicIps.map((ip) => (
              <span key={ip} className="rounded border px-1.5 py-0.5 font-mono" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                RTC v4: {ip}
              </span>
            ))}
            {(webrtc.mdnsHosts ?? []).map((host) => (
              <span key={host} className="rounded border px-1.5 py-0.5 font-mono truncate max-w-[180px]" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }} title={host}>
                mDNS: {host}
              </span>
            ))}
          </div>
        )}

        <div className="space-y-1">
          {splitRoutes.map((r) => {
            const label = BUILTIN_LABEL_BY_ID.get(r.id)?.[lang] || r.label;
            return (
              <div
                key={r.id}
                data-split-id={r.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10.5px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <span className="font-medium truncate" style={{ color: 'var(--ink)' }}>{label}</span>
                <span className="shrink-0 tabular-nums text-[10px]" style={{ color: r.status === 'ok' ? 'var(--accent)' : 'var(--muted)' }}>
                  {r.status === 'ok'
                    ? `${r.ip}${r.countryCode ? ` (${r.countryCode})` : ''}${r.latencyMs ? ` · ${r.latencyMs}ms` : ''}`
                    : r.errorText || (loadingProbes ? '...' : copy.statusLabels[r.status === 'timeout' ? 'timeout' : 'error'])}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* AI Sites RTT Latency */}
      <section
        data-testid="ip-check-ai-pings"
        className="rounded-xl border p-2.5 space-y-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
          <Radio className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          <span>{copy.aiPingsTitle}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {aiPings.map((site) => (
            <div
              key={site.id}
              className="rounded-lg border px-2 py-1 text-center"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="text-[10px] font-semibold truncate" style={{ color: 'var(--ink)' }}>{site.label}</div>
              <div
                className="text-[10.5px] font-bold tabular-nums"
                style={{ color: site.status === 'ok' ? '#059669' : '#dc2626' }}
              >
                {site.status === 'ok' && site.latencyMs !== null
                  ? `${site.latencyMs}ms`
                  : copy.statusLabels[site.status === 'timeout' ? 'timeout' : 'error']}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
