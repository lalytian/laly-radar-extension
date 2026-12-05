import React from 'react';
import type { Lang } from '../../types/radar';
import type { IpCheckCopy } from './ipCheckCopy';
import { localizeContinent, localizeCountry, localizeNetworkType } from './ipCheckLocalize';
import type { IpCheckData } from './types';

interface IpCheckSummaryCardProps {
  lang: Lang;
  copy: IpCheckCopy;
  data: IpCheckData;
  enrichedBy: string | null;
}

export const IpCheckSummaryCard: React.FC<IpCheckSummaryCardProps> = ({
  lang,
  copy,
  data,
  enrichedBy,
}) => {
  const countryLabel = localizeCountry(data.geo.country_code, data.geo.country, lang);
  const continentLabel = localizeContinent(data.geo.continent, lang);
  const locPrimary = [data.geo.country_code, data.geo.city || countryLabel]
    .filter(Boolean)
    .join(' · ');
  const locSecondaryParts = [
    data.geo.region && data.geo.region !== data.geo.city ? data.geo.region : '',
    countryLabel && data.geo.city ? countryLabel : continentLabel,
    data.geo.timezone,
  ].filter(Boolean);
  const coordsText =
    typeof data.geo.latitude === 'number' && typeof data.geo.longitude === 'number'
      ? `${data.geo.latitude.toFixed(2)}, ${data.geo.longitude.toFixed(2)}`
      : '';

  const asnPrimary = [data.network.asn, data.network.org || data.network.isp]
    .filter(Boolean)
    .join(' ');
  const typeLabel = localizeNetworkType(data.network.type, lang);
  const usageLabel =
    data.network.usage_type &&
    data.network.usage_type.toLowerCase() !== (data.network.type || '').toLowerCase()
      ? localizeNetworkType(data.network.usage_type, lang)
      : '';
  const ispExtra =
    data.network.isp && data.network.isp !== data.network.org
      ? data.network.isp
      : data.network.domain || '';

  return (
    <section
      data-testid="ip-check-summary-card"
      className="rounded-xl border p-2.5 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
            {copy.ipLabel}
          </span>
          <span
            className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold"
            style={{ background: 'var(--bg)', color: 'var(--muted)', border: '1px solid var(--line)' }}
          >
            IPv{data.ip_version}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {enrichedBy && (
            <span
              data-testid="ip-check-enriched-pill"
              className="rounded-full px-2 py-0.5 text-[9.5px] font-semibold"
              style={{ background: 'rgba(14, 165, 233, 0.12)', color: '#0369a1' }}
            >
              {copy.enrichedByLabel(enrichedBy)}
            </span>
          )}
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {data.cache?.hit ? copy.cacheHit(data.cache.ttl_sec) : copy.cacheFresh}
          </span>
        </div>
      </div>

      <div
        data-testid="ip-check-current-ip"
        className="text-[16px] font-extrabold tabular-nums tracking-tight"
        style={{ color: 'var(--ink)' }}
      >
        {data.ip}
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
        <div className="rounded-lg border px-2 py-1 min-w-0" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
          <div className="text-[9.5px]" style={{ color: 'var(--muted)' }}>{copy.locationLabel}</div>
          <div className="font-semibold truncate" style={{ color: 'var(--ink)' }} title={locPrimary || '--'}>
            {locPrimary || '--'}
          </div>
          <div className="text-[9.5px] truncate" style={{ color: 'var(--muted)' }} title={locSecondaryParts.join(' · ') || '--'}>
            {locSecondaryParts.join(' · ') || '--'}
          </div>
          {(data.geo.postal || coordsText) && (
            <div className="text-[9px] truncate tabular-nums" style={{ color: 'var(--muted)' }}>
              {[data.geo.postal ? `${copy.zipLabel} ${data.geo.postal}` : '', coordsText ? `${copy.coordsLabel}: ${coordsText}` : '']
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>

        <div className="rounded-lg border px-2 py-1 min-w-0" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
          <div className="text-[9.5px]" style={{ color: 'var(--muted)' }}>{copy.asnLabel}</div>
          <div className="font-semibold truncate" style={{ color: 'var(--ink)' }} title={asnPrimary || '--'}>
            {asnPrimary || '--'}
          </div>
          <div className="text-[9.5px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.networkTypeLabel}: {typeLabel}
            {usageLabel ? ` · ${usageLabel}` : ''}
            {ispExtra ? ` · ${ispExtra}` : ''}
          </div>
          {data.rdns && (
            <div className="text-[9px] truncate" style={{ color: 'var(--muted)' }} title={data.rdns}>
              {copy.rdnsLabel}: {data.rdns}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
