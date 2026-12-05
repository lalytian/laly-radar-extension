import React from 'react';
import {
  Activity,
  CalendarCheck2,
  ExternalLink,
  Flag,
  Lock,
  Star,
} from 'lucide-react';
import { openExternalUrl } from '../../lib/format';
import type { Lang } from '../../types/radar';
import { getBucketBadge, type RelayDirectoryItem } from './relayParser';

interface RelayItemCardProps {
  item: RelayDirectoryItem;
  lang: Lang;
  isFav: boolean;
  isReporting: boolean;
  reportNote: string;
  onToggleReport: (id: string) => void;
  onChangeReportNote: (value: string) => void;
  onCancelReport: () => void;
  onSubmitReport: (item: RelayDirectoryItem) => void;
  onToggleFavorite: (item: { title: string; url: string }) => void;
}

export const RelayItemCard: React.FC<RelayItemCardProps> = ({
  item: it,
  lang,
  isFav,
  isReporting,
  reportNote,
  onToggleReport,
  onChangeReportNote,
  onCancelReport,
  onSubmitReport,
  onToggleFavorite,
}) => {
  const bucketBadge = getBucketBadge(it.statusBucket, lang);

  return (
    <article
      data-testid={`relay-item-${it.id}`}
      className="rounded-lg border p-2.5 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1">
            <span className="truncate text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
              {it.name}
            </span>
            <span
              className="shrink-0 rounded px-1.5 py-0 text-[9.5px] font-bold"
              style={{ background: bucketBadge.bg, color: bucketBadge.fg }}
            >
              {bucketBadge.label}
            </span>
            {it.framework && (
              <span
                className="shrink-0 rounded border px-1 py-0 text-[9px] font-medium"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                {it.framework}
              </span>
            )}
          </div>
          <div className="truncate font-mono text-[10px]" style={{ color: 'var(--muted)' }}>
            {it.domain}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid={`relay-report-${it.id}`}
            onClick={() => onToggleReport(it.id)}
            title={lang === 'zh' ? '报失效 / 反馈异常' : 'Report invalid'}
            aria-label="Report invalid"
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <Flag className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite({ title: it.name, url: it.url })}
            aria-label={isFav ? 'Remove favorite' : 'Favorite'}
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer"
            style={{
              background: isFav ? 'var(--soft)' : 'var(--bg)',
              borderColor: isFav ? 'var(--accent)' : 'var(--line)',
              color: isFav ? 'var(--accent)' : 'var(--muted)',
            }}
          >
            <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => openExternalUrl(it.url)}
            className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10.5px] font-semibold cursor-pointer"
            style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
          >
            <ExternalLink className="h-3 w-3" />
            <span>{lang === 'zh' ? '访问' : 'Open'}</span>
          </button>
        </div>
      </div>

      {/* Honest Metrics Row */}
      <div className="flex flex-wrap items-center gap-1 text-[9.5px]" style={{ color: 'var(--muted)' }}>
        {typeof it.pingMs === 'number' && (
          <span
            title="HTTP Ping (≠ TTFT)"
            className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0 tabular-nums"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            <Activity className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
            {it.pingMs}ms
          </span>
        )}
        {typeof it.avail24h === 'number' && (
          <span
            className="rounded border px-1.5 py-0 tabular-nums"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
          >
            24h {Math.round(it.avail24h)}%
          </span>
        )}
        {it.checkinEnabled === true && (
          <span
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0 font-semibold"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            <CalendarCheck2 className="h-2.5 w-2.5" />
            {lang === 'zh' ? '签到' : 'Check-in'}
          </span>
        )}
        {it.requiresLogin && (
          <span
            className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0 font-medium"
            style={{ background: 'var(--warn-bg)', borderColor: 'var(--line)', color: 'var(--warn-fg)' }}
          >
            <Lock className="h-2.5 w-2.5" />
            {lang === 'zh' ? '需登录后查看' : 'Login required'}
          </span>
        )}
        {it.mentionCount > 0 && (
          <span className="tabular-nums opacity-85">
            {lang === 'zh' ? `提及 ${it.mentionCount}` : `${it.mentionCount} mentions`}
          </span>
        )}
      </div>

      {it.modelsPreview.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {it.modelsPreview.slice(0, 3).map((m) => (
            <span
              key={m}
              className="rounded border px-1.5 py-0 font-mono text-[9px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {m}
            </span>
          ))}
        </div>
      )}

      {isReporting && (
        <div
          className="rounded border p-2 space-y-1.5"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <input
            type="text"
            value={reportNote}
            onChange={(e) => onChangeReportNote(e.target.value)}
            placeholder={lang === 'zh' ? '简述异常原因（需登录提交）…' : 'Reason (sign-in required)…'}
            className="w-full rounded border px-2 py-1 text-[10.5px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={onCancelReport}
              className="rounded border px-2 py-0.5 text-[10px] cursor-pointer"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              {lang === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => onSubmitReport(it)}
              className="rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
              style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
            >
              {lang === 'zh' ? '提交报失效' : 'Submit Report'}
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
