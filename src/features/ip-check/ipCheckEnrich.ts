import { formatAsn } from './ipCheckClient';
import type { IpCheckData, IpCheckGeo, IpCheckNetwork, SplitRouteProbeResult } from './types';

function numOrUndef(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const n = Number(val.trim());
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function strOrUndef(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

/** Extract structured geo/ASN metadata from known built-in CORS IP probe payloads. */
export function extractProbeGeoAndNetwork(
  probeId: string,
  json: unknown
): { geo?: Partial<IpCheckGeo>; network?: Partial<IpCheckNetwork> } {
  if (!json || typeof json !== 'object') return {};
  const d = json as Record<string, unknown>;
  if (probeId === 'ipwho') {
    const conn = (d.connection && typeof d.connection === 'object' ? d.connection : {}) as Record<string, unknown>;
    const tz = (d.timezone && typeof d.timezone === 'object' ? d.timezone : {}) as Record<string, unknown>;
    return {
      geo: {
        country: strOrUndef(d.country),
        country_code: strOrUndef(d.country_code),
        continent: strOrUndef(d.continent),
        region: strOrUndef(d.region),
        city: strOrUndef(d.city),
        postal: strOrUndef(d.postal),
        timezone: strOrUndef(tz.id),
        latitude: numOrUndef(d.latitude),
        longitude: numOrUndef(d.longitude),
      },
      network: {
        asn: formatAsn(conn.asn) || undefined,
        org: strOrUndef(conn.org),
        isp: strOrUndef(conn.isp),
        domain: strOrUndef(conn.domain),
      },
    };
  }
  if (probeId === 'ipsb') {
    return {
      geo: {
        country: strOrUndef(d.country),
        country_code: strOrUndef(d.country_code),
        region: strOrUndef(d.region),
        city: strOrUndef(d.city),
        postal: strOrUndef(d.postal_code),
        timezone: strOrUndef(d.timezone),
        latitude: numOrUndef(d.latitude),
        longitude: numOrUndef(d.longitude),
      },
      network: {
        asn: formatAsn(d.asn) || undefined,
        org: strOrUndef(d.asn_organization) || strOrUndef(d.organization),
        isp: strOrUndef(d.isp),
      },
    };
  }
  if (probeId === 'ipinfo') {
    const locParts = typeof d.loc === 'string' ? d.loc.split(',').map((s) => Number(s.trim())) : [];
    const lat = locParts.length === 2 && Number.isFinite(locParts[0]) ? locParts[0] : undefined;
    const lon = locParts.length === 2 && Number.isFinite(locParts[1]) ? locParts[1] : undefined;
    const rawOrg = strOrUndef(d.org) || '';
    const match = rawOrg.match(/^(AS\d+)\s+(.+)$/i);
    const asn = match ? match[1].toUpperCase() : undefined;
    const orgName = match ? match[2].trim() : rawOrg || undefined;
    return {
      geo: {
        country_code: strOrUndef(d.country),
        region: strOrUndef(d.region),
        city: strOrUndef(d.city),
        postal: strOrUndef(d.postal),
        timezone: strOrUndef(d.timezone),
        latitude: lat,
        longitude: lon,
      },
      network: { asn, org: orgName, isp: orgName },
    };
  }
  if (probeId === 'geojs') {
    return {
      geo: {
        country: strOrUndef(d.country),
        country_code: strOrUndef(d.country_code),
        region: strOrUndef(d.region),
        city: strOrUndef(d.city),
        timezone: strOrUndef(d.timezone),
        latitude: numOrUndef(d.latitude),
        longitude: numOrUndef(d.longitude),
      },
      network: {
        asn: formatAsn(d.asn) || undefined,
        org: strOrUndef(d.organization_name),
        isp: strOrUndef(d.organization_name),
      },
    };
  }
  if (probeId === 'ipip-cn') {
    const dataRec = d.data && typeof d.data === 'object' ? (d.data as Record<string, unknown>) : {};
    const loc = Array.isArray(dataRec.location) ? dataRec.location.map((x) => String(x || '').trim()) : [];
    const country = loc[0] || undefined;
    const countryCode = country === '中国' ? 'CN' : undefined;
    const isp = loc[4] || undefined;
    return {
      geo: {
        country,
        country_code: countryCode,
        region: loc[1] || undefined,
        city: loc[2] || undefined,
      },
      network: { org: isp, isp },
    };
  }
  return {};
}

function pickStr(primary: string | undefined, fallback: string | undefined): { value: string; changed: boolean } {
  if (primary && primary.trim()) return { value: primary, changed: false };
  if (fallback && fallback.trim()) return { value: fallback.trim(), changed: true };
  return { value: '', changed: false };
}

function pickOptStr(
  primary: string | undefined,
  fallback: string | undefined
): { value: string | undefined; changed: boolean } {
  if (primary && primary.trim()) return { value: primary, changed: false };
  if (fallback && fallback.trim()) return { value: fallback.trim(), changed: true };
  return { value: undefined, changed: false };
}

function pickCoord(
  primary: number | null | undefined,
  fallback: number | null | undefined
): { value: number | null | undefined; changed: boolean } {
  if (typeof primary === 'number' && Number.isFinite(primary)) return { value: primary, changed: false };
  if (typeof fallback === 'number' && Number.isFinite(fallback)) return { value: fallback, changed: true };
  return { value: primary ?? null, changed: false };
}

/**
 * Enrich blank geo/ASN fields for the current self-exit IP using already-completed CORS probes.
 */
export function enrichIpCheckData(
  data: IpCheckData | null,
  splitRoutes: SplitRouteProbeResult[]
): { data: IpCheckData | null; enrichedBy: string | null } {
  if (!data || !data.is_self) {
    return { data, enrichedBy: null };
  }

  const candidates = splitRoutes.filter(
    (r) => r.status === 'ok' && r.ip === data.ip && (r.geo || r.network)
  );
  if (candidates.length === 0) {
    return { data, enrichedBy: null };
  }

  const preferred =
    candidates.find((r) => Boolean(r.geo?.city && r.network?.asn)) ??
    candidates.find((r) => Boolean(r.geo?.city || r.network?.asn)) ??
    candidates[0];

  const pg = preferred.geo ?? {};
  const pn = preferred.network ?? {};

  const cc = pickStr(data.geo.country_code, pg.country_code ?? preferred.countryCode);
  const country = pickStr(data.geo.country, pg.country);
  const continent = pickOptStr(data.geo.continent, pg.continent);
  const region = pickStr(data.geo.region, pg.region);
  const city = pickStr(data.geo.city, pg.city);
  const postal = pickOptStr(data.geo.postal, pg.postal);
  const timezone = pickStr(data.geo.timezone, pg.timezone);
  const lat = pickCoord(data.geo.latitude, pg.latitude);
  const lon = pickCoord(data.geo.longitude, pg.longitude);

  const asn = pickStr(data.network.asn, pn.asn);
  const org = pickStr(data.network.org, pn.org ?? preferred.ispOrOrg);
  const isp = pickStr(data.network.isp, pn.isp ?? preferred.ispOrOrg);
  const domain = pickOptStr(data.network.domain, pn.domain);

  const filledAny =
    cc.changed ||
    country.changed ||
    continent.changed ||
    region.changed ||
    city.changed ||
    postal.changed ||
    timezone.changed ||
    lat.changed ||
    lon.changed ||
    asn.changed ||
    org.changed ||
    isp.changed ||
    domain.changed;

  if (!filledAny) {
    return { data, enrichedBy: null };
  }

  const nextGeo: IpCheckGeo = {
    country_code: cc.value,
    country: country.value,
    continent: continent.value,
    region: region.value,
    city: city.value,
    postal: postal.value,
    timezone: timezone.value,
    latitude: lat.value,
    longitude: lon.value,
  };

  const nextNet: IpCheckNetwork = {
    ...data.network,
    asn: asn.value,
    org: org.value,
    isp: isp.value,
    domain: domain.value,
  };

  return {
    data: { ...data, geo: nextGeo, network: nextNet },
    enrichedBy: preferred.label,
  };
}
