import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { DynamicChannelDef } from '../lib/channelMarket';
import { openExternalUrl } from '../lib/format';
import type { Lang } from '../types/radar';

interface DynamicChannelItem {
  id: string;
  title: string;
  summary?: string;
  url?: string;
  tag?: string;
  publishedAt?: string;
}

interface DynamicChannelViewProps {
  lang: Lang;
  channel: DynamicChannelDef;
}

export const DynamicChannelView: React.FC<DynamicChannelViewProps> = ({ lang, channel }) => {
  const [items, setItems] = useState<DynamicChannelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(channel.endpoint, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: {
          items?: Array<Record<string, unknown>>;
          deals?: Array<Record<string, unknown>>;
          links?: Array<Record<string, unknown>>;
        };
        items?: Array<Record<string, unknown>>;
        deals?: Array<Record<string, unknown>>;
        links?: Array<Record<string, unknown>>;
      };
      const container =
        json?.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;
      const rawList = Array.isArray(container.items)
        ? container.items
        : Array.isArray(container.links)
          ? container.links
          : Array.isArray(container.deals)
            ? container.deals
            : [];

      const parsed = rawList
        .map((row, idx): DynamicChannelItem | null => {
          const title = String(row.title ?? row.name ?? '').trim();
          if (!title) return null;
          return {
            id: String(row.id ?? row.key ?? idx),
            title,
            summary: typeof row.summary === 'string'
              ? row.summary
              : typeof row.description === 'string'
                ? row.description
                : undefined,
            url: typeof row.url === 'string' ? row.url : undefined,
            tag: typeof row.tag === 'string'
              ? row.tag
              : typeof row.category === 'string'
                ? row.category
                : undefined,
            publishedAt: typeof row.publishedAt === 'string'
              ? row.publishedAt
              : typeof row.created_at === 'string'
                ? row.created_at
                : undefined,
          };
        })
        .filter((x): x is DynamicChannelItem => x !== null);

      setItems(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [channel.endpoint]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div data-testid="dynamic-channel-view" className="p-3 space-y-2.5">
      <div
        className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[12.5px] font-bold" style={{ color: 'var(--ink)' }}>
              {channel.labels[lang]}
            </span>
            {channel.badge && (
              <span
                className="rounded px-1.5 py-0 text-[9.5px] font-bold"
                style={{ background: 'var(--soft)', color: 'var(--accent)' }}
              >
                {channel.badge}
              </span>
            )}
          </div>
          {channel.descriptions[lang] && (
            <p className="truncate text-[10.5px]" style={{ color: 'var(--muted)' }}>
              {channel.descriptions[lang]}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            title={lang === 'zh' ? '刷新' : 'Refresh'}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => openExternalUrl(channel.webUrl)}
            className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <ExternalLink className="h-3 w-3" />
            <span>{lang === 'zh' ? '网页版' : 'Web'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '正在加载云端频道内容…' : 'Loading dynamic channel…'}
        </div>
      ) : error ? (
        <div
          className="rounded-lg border p-3 text-[11.5px] space-y-2"
          style={{ background: 'var(--warn-bg)', borderColor: 'var(--line)', color: 'var(--warn-fg)' }}
        >
          <p>{lang === 'zh' ? `加载失败：${error}` : `Load failed: ${error}`}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            {lang === 'zh' ? '重试' : 'Retry'}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '该频道暂无公开内容' : 'No items yet'}
        </div>
      ) : (
        <div className={channel.template === 'links' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
          {items.map((it) => (
            <article
              key={it.id}
              data-testid={`dyn-item-${it.id}`}
              className="rounded-lg border p-2.5 space-y-1 transition-colors hover:border-[var(--accent)]"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[12px] font-semibold leading-snug" style={{ color: 'var(--ink)' }}>
                  {it.title}
                </h3>
                {it.tag && (
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-medium"
                    style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                  >
                    {it.tag}
                  </span>
                )}
              </div>
              {it.summary && (
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {it.summary}
                </p>
              )}
              {it.url && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(it.url!)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>{lang === 'zh' ? '查看详情' : 'Open'}</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
