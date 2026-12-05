import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { normalizeUrlForBookmarkMatch } from '../lib/favorites';
import { normalizeSearch, openExternalUrl } from '../lib/format';
import { submitInvalidReport } from '../lib/tickets';
import type { Lang } from '../types/radar';
import {
  RELAY_PLUGIN_API,
  RELAY_PORTAL_URL,
  parseRelayDirectoryItem,
  type RelayBucketFilter,
  type RelayDirectoryItem,
  type RelayStatusBucket,
} from './relays/relayParser';
import { RelayItemCard } from './relays/RelayItemCard';

export {
  RELAY_PLUGIN_API,
  RELAY_PORTAL_URL,
  parseRelayDirectoryItem,
  type RelayStatusBucket,
  type RelayBucketFilter,
  type RelayDirectoryItem,
};

interface RelaysViewProps {
  lang: Lang;
  signedIn?: boolean;
  getAccessToken?: () => Promise<string | undefined>;
  favoritedUrlSet: Set<string>;
  onToggleFavorite: (item: { title: string; url: string }) => void;
}

export const RelaysView: React.FC<RelaysViewProps> = ({
  lang,
  signedIn = false,
  getAccessToken,
  favoritedUrlSet,
  onToggleFavorite,
}) => {
  const [items, setItems] = useState<RelayDirectoryItem[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [endpointPending, setEndpointPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bucket, setBucket] = useState<RelayBucketFilter>('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportNote, setReportNote] = useState<string>('');
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const cacheRef = useRef<{
    etagByUrl: Map<string, string>;
    itemsByUrl: Map<string, { items: RelayDirectoryItem[]; totalCount: number | null }>;
  }>({
    etagByUrl: new Map(),
    itemsByUrl: new Map(),
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchRelays = useCallback(
    async (opts?: { force?: boolean; q?: string; bucket?: RelayBucketFilter }) => {
      const targetBucket = opts?.bucket ?? bucket;
      const targetQ = opts?.q ?? debouncedQuery;
      const params = new URLSearchParams();
      if (targetBucket !== 'all') params.set('bucket', targetBucket);
      if (targetQ) params.set('q', targetQ);
      const qs = params.toString();
      const requestUrl = qs ? `${RELAY_PLUGIN_API}?${qs}` : RELAY_PLUGIN_API;

      setLoading(true);
      setErrorMsg(null);
      setEndpointPending(false);

      try {
        const cachedEtag = opts?.force ? '' : cacheRef.current.etagByUrl.get(requestUrl) ?? '';
        const res = await fetch(requestUrl, {
          headers: {
            Accept: 'application/json',
            ...(cachedEtag ? { 'If-None-Match': cachedEtag } : {}),
          },
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });

        if (res.status === 304) {
          const cached = cacheRef.current.itemsByUrl.get(requestUrl);
          if (cached) {
            setItems(cached.items);
            setTotalCount(cached.totalCount);
            return;
          }
        }
        if (res.status === 404 || res.status === 501) {
          setItems([]);
          setEndpointPending(true);
          return;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const json = (await res.json()) as {
          totalCount?: number;
          total_count?: number;
          items?: unknown[];
          relays?: unknown[];
          data?: { items?: unknown[]; relays?: unknown[]; totalCount?: number; total_count?: number };
        };
        const payload = json.data && typeof json.data === 'object' ? json.data : json;
        const rawList = Array.isArray(payload.items)
          ? payload.items
          : Array.isArray(payload.relays)
            ? payload.relays
            : [];
        const parsed = rawList
          .map((row, idx) => parseRelayDirectoryItem(row, idx))
          .filter((x): x is RelayDirectoryItem => x !== null);
        const rawTotal = payload.totalCount ?? payload.total_count;
        const nextTotal =
          typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : parsed.length;

        const nextEtag = res.headers?.get?.('etag')?.trim();
        if (nextEtag) {
          cacheRef.current.etagByUrl.set(requestUrl, nextEtag);
        }
        cacheRef.current.itemsByUrl.set(requestUrl, {
          items: parsed,
          totalCount: nextTotal,
        });

        setItems(parsed);
        setTotalCount(nextTotal);
      } catch (err) {
        setItems([]);
        setErrorMsg(err instanceof Error ? err.message : 'Request failed');
      } finally {
        setLoading(false);
      }
    },
    [bucket, debouncedQuery]
  );

  useEffect(() => {
    void fetchRelays();
  }, [fetchRelays]);

  const filteredItems = useMemo(() => {
    const q = normalizeSearch(query);
    return items.filter((it) => {
      if (bucket === 'checkin' && it.checkinEnabled !== true) return false;
      if (
        bucket !== 'all' &&
        bucket !== 'checkin' &&
        it.statusBucket !== bucket
      ) {
        return false;
      }
      if (!q) return true;
      const hay = normalizeSearch(
        `${it.name} ${it.domain} ${it.url} ${it.framework ?? ''} ${it.modelsPreview.join(' ')}`
      );
      return hay.includes(q);
    });
  }, [items, bucket, query]);

  const bucketChips: Array<{ id: RelayBucketFilter; zh: string; en: string }> = [
    { id: 'all', zh: '全部', en: 'All' },
    { id: 'checkin', zh: '有签到', en: 'Check-in' },
    { id: 'declared_official', zh: '声明官转', en: 'Official' },
    { id: 'mixed_reverse', zh: '混合/逆向', en: 'Mixed/Rev' },
    { id: 'sub2api_paid', zh: 'Sub2API', en: 'Sub2API' },
  ];

  const handleSubmitReport = async (item: RelayDirectoryItem) => {
    if (!signedIn || !getAccessToken) {
      setReportNotice(
        lang === 'zh' ? '请先在右上角账号中心登录后提交报失效' : 'Please sign in before reporting'
      );
      return;
    }
    const token = await getAccessToken();
    const res = await submitInvalidReport(
      {
        kind: '报失效',
        title: `中转站异常反馈：${item.domain}`,
        description: reportNote.trim() || `域名 ${item.domain} 存在不可用/异常变动`,
        targetType: 'relay',
        targetId: item.domain || item.id,
        targetUrl: item.url,
      },
      token
    );
    if (res.ok) {
      setReportingId(null);
      setReportNote('');
      setReportNotice(
        lang === 'zh'
          ? `已提交反馈${res.ticketId ? ` (#${res.ticketId})` : ''}，感谢核实`
          : 'Report submitted'
      );
    } else if (res.reason === 'auth_required') {
      setReportNotice(lang === 'zh' ? '登录已过期，请重新登录' : 'Sign-in required');
    } else {
      setReportNotice(lang === 'zh' ? '提交失败，请稍后重试' : 'Submit failed');
    }
  };

  return (
    <div data-testid="relays-view" className="h-full overflow-y-auto radar-scroll p-3 space-y-2.5">
      <div
        className="rounded-lg border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[12.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                {lang === 'zh' ? 'API 中转站归档目录' : 'API Relay Directory'}
              </h2>
              {totalCount !== null && totalCount > 0 && (
                <span
                  className="rounded px-1.5 py-0 text-[9.5px] font-semibold tabular-nums shrink-0"
                  style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                >
                  {totalCount.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
              {lang === 'zh'
                ? '中立归档 · 诚实 Ping 延迟 (≠TTFT) · 支持域名全库穿透搜索'
                : 'Neutral directory · HTTP Ping (not TTFT) · Full domain lookup'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openExternalUrl(RELAY_PORTAL_URL)}
              title={lang === 'zh' ? '去门户看 4 站深度对比' : 'Compare 4 relays on portal'}
              className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <span>{lang === 'zh' ? '4站对比' : 'Compare'}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
            <button
              type="button"
              data-testid="relays-retry-btn"
              onClick={() => void fetchRelays({ force: true })}
              disabled={loading}
              className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>{lang === 'zh' ? '刷新' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {bucketChips.map((chip) => {
            const active = bucket === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                data-testid={`relays-bucket-${chip.id}`}
                onClick={() => setBucket(chip.id)}
                className="rounded-md border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
                style={
                  active
                    ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }
                }
              >
                {chip[lang]}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
          />
          <input
            type="text"
            data-testid="relays-filter-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'zh'
                ? '秒查域名（穿透 3,300+ 历史留档）/ 框架 / 模型…'
                : 'Search domain, framework, or model…'
            }
            className="w-full rounded-md border py-1 pr-2 pl-7 text-[11px] outline-none focus:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>

        {reportNotice && (
          <div
            className="flex items-center justify-between rounded border px-2 py-1 text-[10.5px]"
            style={{ background: 'var(--soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <span>{reportNotice}</span>
            <button
              type="button"
              onClick={() => setReportNotice(null)}
              className="text-[10px] underline cursor-pointer"
            >
              {lang === 'zh' ? '关闭' : 'Dismiss'}
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '正在同步中转站名录…' : 'Loading relay directory…'}
        </div>
      ) : endpointPending || errorMsg ? (
        <div
          data-testid="relays-pending-state"
          className="rounded-lg border p-3.5 space-y-2.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <div className="space-y-1 text-[11.5px]">
              <div className="font-bold" style={{ color: 'var(--ink)' }}>
                {lang === 'zh'
                  ? '中转站真实接口暂不可达'
                  : 'Relay directory API temporarily unavailable'}
              </div>
              <p className="leading-relaxed" style={{ color: 'var(--muted)' }}>
                {lang === 'zh'
                  ? '插件已按正式契约接入 /deal/api/plugin/relays，等待服务端响应或探活任务入库后将自动渲染名录。'
                  : 'Connected to /deal/api/plugin/relays. Data renders automatically once reachable.'}
              </p>
            </div>
          </div>

          <div
            className="rounded border px-2.5 py-2 font-mono text-[10.5px] break-all"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            GET {RELAY_PLUGIN_API}
          </div>

          {errorMsg && (
            <p className="text-[10.5px]" style={{ color: 'var(--warn-fg)' }}>
              {lang === 'zh' ? `当前响应：${errorMsg}` : `Response: ${errorMsg}`}
            </p>
          )}
        </div>
      ) : filteredItems.length === 0 ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '没有匹配当前筛选条件的中转站' : 'No matching relays'}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((it) => {
            const urlKey = normalizeUrlForBookmarkMatch(it.url);
            const isFav = Boolean(urlKey && favoritedUrlSet.has(urlKey));

            return (
              <RelayItemCard
                key={it.id}
                item={it}
                lang={lang}
                isFav={isFav}
                isReporting={reportingId === it.id}
                reportNote={reportNote}
                onToggleReport={(id) => setReportingId((cur) => (cur === id ? null : id))}
                onChangeReportNote={setReportNote}
                onCancelReport={() => {
                  setReportingId(null);
                  setReportNote('');
                }}
                onSubmitReport={(item) => void handleSubmitReport(item)}
                onToggleFavorite={onToggleFavorite}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
