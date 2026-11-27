import { safeUrl } from '../lib/format';
import type {
  DeepSearchPublicSummary,
  DeepSearchResponse,
  PoolHitRow,
  PoolLayerKey,
  PoolLayerResult,
  SearchHitMark,
  SearchMarkType,
} from '../types/radar';

export const RADAR_API_BASE = 'https://lalyvip.com/radar-api';

export const SEARCH_MARK_TYPES: SearchMarkType[] = [
  'reviewed',
  'useful',
  'false_lead',
  'follow_up',
  'pinned',
];

export class RadarAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RadarAuthError';
  }
}

interface RawLayerPayload {
  count_hint?: number;
  rows?: Array<Record<string, unknown>>;
  error?: string;
}

interface RawSearchPoolsPayload {
  query?: string;
  mode?: string;
  user?: string;
  public_summary?: DeepSearchPublicSummary;
  total?: number;
  marked_total?: number;
  layers?: Partial<Record<PoolLayerKey, RawLayerPayload>>;
  error?: string;
}

function normalizePoolRow(raw: Record<string, unknown>): PoolHitRow {
  const id = Number(raw.id ?? 0);
  const signalId = Number(raw.raw_signal_id ?? raw.signal_id ?? raw.id ?? 0);
  const rawUrl = (raw.url_normalized ?? raw.canonical_url ?? raw.url ?? '') as string;
  const rawMarks = Array.isArray(raw.marks) ? (raw.marks as SearchHitMark[]) : [];

  return {
    id,
    signal_id: signalId,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : undefined,
    body_excerpt:
      typeof raw.body_excerpt === 'string' && raw.body_excerpt.trim()
        ? raw.body_excerpt.trim()
        : undefined,
    source_key: typeof raw.source_key === 'string' ? raw.source_key : undefined,
    legacy_ref: typeof raw.legacy_ref === 'string' ? raw.legacy_ref : undefined,
    l0_l1_stage: typeof raw.l0_l1_stage === 'string' ? raw.l0_l1_stage : undefined,
    filter_status: typeof raw.filter_status === 'string' ? raw.filter_status : undefined,
    drop_reason: typeof raw.drop_reason === 'string' ? raw.drop_reason : undefined,
    primary_track: typeof raw.primary_track === 'string' ? raw.primary_track : undefined,
    region: typeof raw.region === 'string' ? raw.region : undefined,
    event_type: typeof raw.event_type === 'string' ? raw.event_type : undefined,
    evidence_level: typeof raw.evidence_level === 'string' ? raw.evidence_level : undefined,
    url: safeUrl(rawUrl) || undefined,
    created_at:
      typeof raw.created_at === 'string'
        ? raw.created_at
        : typeof raw.updated_at === 'string'
          ? raw.updated_at
          : undefined,
    marks: rawMarks,
  };
}

function normalizeLayer(raw?: RawLayerPayload): PoolLayerResult {
  if (!raw) {
    return { rows: [] };
  }
  const rows = Array.isArray(raw.rows) ? raw.rows.map(normalizePoolRow) : [];
  return {
    count_hint: raw.count_hint,
    rows,
    error: typeof raw.error === 'string' && raw.error ? raw.error : undefined,
  };
}

export async function searchRawPools(
  query: string,
  token: string = '',
  opts: { limit?: number; accessToken?: string } = {}
): Promise<DeepSearchResponse> {
  const q = query.trim();
  if (!q) {
    throw new Error('请输入穿透搜索关键词');
  }
  const cleanToken = token.trim();
  const limit = opts.limit ?? 25;
  const url = `${RADAR_API_BASE}/api/v3/search-pools?q=${encodeURIComponent(q)}&limit=${limit}`;

  const headers: Record<string, string> = {};
  if (cleanToken) {
    headers['X-Radar-Token'] = cleanToken;
  }
  if (opts.accessToken) {
    headers.Authorization = `Bearer ${opts.accessToken}`;
  }

  const res = await fetch(url, {
    headers,
    credentials: 'include',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 401 || res.status === 403) {
    throw new RadarAuthError(`Token 校验失败（HTTP ${res.status}）`);
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `穿透搜索接口返回 HTTP ${res.status}`);
  }

  const data = (await res.json()) as RawSearchPoolsPayload;
  const layers: Record<PoolLayerKey, PoolLayerResult> = {
    raw_signals: normalizeLayer(data.layers?.raw_signals),
    primary_filtered_pool: normalizeLayer(data.layers?.primary_filtered_pool),
    classified_pool: normalizeLayer(data.layers?.classified_pool),
  };

  return {
    query: data.query ?? q,
    mode: data.mode === 'public' ? 'public' : 'penetrated',
    user: typeof data.user === 'string' && data.user.trim() ? data.user.trim() : undefined,
    public_summary: data.public_summary,
    total: typeof data.total === 'number' ? data.total : 0,
    marked_total: typeof data.marked_total === 'number' ? data.marked_total : 0,
    layers,
  };
}

export interface MarkSearchHitParams {
  signalId: number;
  markType: SearchMarkType;
  action: 'add' | 'remove';
  note?: string;
  markedBy?: string;
}

export interface MarkSearchHitResult {
  ok: boolean;
  action?: 'add' | 'remove';
  mark_id?: number;
  signal_id?: number;
  mark_type?: SearchMarkType;
  reason?: string;
}

export async function markSearchHit(
  params: MarkSearchHitParams,
  token: string = '',
  accessToken?: string
): Promise<MarkSearchHitResult> {
  const cleanToken = token.trim();

  const body: Record<string, unknown> = {
    signal_id: params.signalId,
    mark_type: params.markType,
    action: params.action,
  };
  if (params.action === 'add') {
    const cleanNote = (params.note ?? '').trim();
    if (cleanNote) body.note = cleanNote;
    const op = (params.markedBy ?? '').trim();
    if (op) body.marked_by = op;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cleanToken) {
    headers['X-Radar-Token'] = cleanToken;
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${RADAR_API_BASE}/api/v3/search-pools/mark`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  if (res.status === 401 || res.status === 403) {
    throw new RadarAuthError(`Token 校验失败（HTTP ${res.status}）`);
  }

  const data = (await res.json().catch(() => ({}))) as MarkSearchHitResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `标记接口返回 HTTP ${res.status}`);
  }
  return data;
}
