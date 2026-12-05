import React from 'react';
import { ExternalLink, MessageSquarePlus, RotateCw } from 'lucide-react';
import { SEARCH_MARK_TYPES } from '../../adapters/deepSearch';
import { formatRelativeTime, openExternalUrl } from '../../lib/format';
import { MARK_TYPE_LABELS, t } from '../../lib/i18n';
import type { Lang, PoolHitRow, SearchHitMark, SearchMarkType } from '../../types/radar';

export function markBadgeStyle(type: SearchMarkType, active: boolean): React.CSSProperties {
  if (!active) {
    return {
      background: 'var(--bg)',
      borderColor: 'var(--line)',
      color: 'var(--muted)',
    };
  }
  switch (type) {
    case 'useful':
      return {
        background: 'var(--soft)',
        borderColor: 'var(--accent)',
        color: 'var(--accent)',
      };
    case 'false_lead':
      return {
        background: 'var(--danger-bg)',
        borderColor: 'var(--danger-fg)',
        color: 'var(--danger-fg)',
      };
    case 'follow_up':
      return {
        background: 'var(--warn-bg)',
        borderColor: 'var(--warn-fg)',
        color: 'var(--warn-fg)',
      };
    case 'pinned':
      return {
        background: 'var(--purple-bg)',
        borderColor: 'var(--purple-fg)',
        color: 'var(--purple-fg)',
      };
    case 'reviewed':
    default:
      return {
        background: 'var(--blue-bg)',
        borderColor: 'var(--blue-fg)',
        color: 'var(--blue-fg)',
      };
  }
}

interface DeepSearchLayerCardProps {
  lang: Lang;
  row: PoolHitRow;
  canWriteMarks: boolean;
  noteOpen: boolean;
  noteDraft: string;
  busyKey: string | null;
  markError?: string;
  onToggleMark: (row: PoolHitRow, markType: SearchMarkType) => void;
  onToggleNoteOpen: (signalId: number) => void;
  onChangeNoteDraft: (signalId: number, value: string) => void;
}

export const DeepSearchLayerCard: React.FC<DeepSearchLayerCardProps> = ({
  lang,
  row,
  canWriteMarks,
  noteOpen,
  noteDraft,
  busyKey,
  markError,
  onToggleMark,
  onToggleNoteOpen,
  onChangeNoteDraft,
}) => {
  const markLabels = MARK_TYPE_LABELS[lang];
  const relTime = formatRelativeTime(row.created_at, lang);
  const activeMarks = new Map<SearchMarkType, SearchHitMark>();
  row.marks.forEach((m) => activeMarks.set(m.mark_type, m));
  const notesList = row.marks.filter((m) => Boolean(m.note && m.note.trim()));

  return (
    <article
      className="rounded-xl border p-3 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {row.url ? (
            <a
              href={row.url}
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl(row.url);
              }}
              className="group inline-flex items-start gap-1 text-[13px] font-semibold leading-snug hover:underline"
              style={{ color: 'var(--ink)' }}
            >
              <span className="break-words">{row.title || `#${row.signal_id}`}</span>
              <ExternalLink
                className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                style={{ color: 'var(--accent)' }}
              />
            </a>
          ) : (
            <h3 className="text-[13px] font-semibold leading-snug break-words">
              {row.title || `#${row.signal_id}`}
            </h3>
          )}
        </div>

        <span
          className="shrink-0 text-[10.5px] font-mono tabular-nums"
          style={{ color: 'var(--muted)' }}
          title="signal_id"
        >
          #{row.signal_id}
        </span>
      </div>

      {/* 元数据标签 */}
      <div className="min-w-0 flex flex-wrap items-center gap-1">
        {relTime && <span className="laly-badge laly-badge-muted tabular-nums">{relTime}</span>}
        {row.source_key && (
          <span className="laly-badge laly-badge-blue" title={row.source_key}>
            <span className="min-w-0 truncate">{row.source_key}</span>
          </span>
        )}
        {row.l0_l1_stage && (
          <span className="laly-badge laly-badge-muted" title={row.l0_l1_stage}>
            <span className="min-w-0 truncate">{row.l0_l1_stage}</span>
          </span>
        )}
        {row.filter_status && (
          <span className="laly-badge laly-badge-accent" title={row.filter_status}>
            <span className="min-w-0 truncate">{row.filter_status}</span>
          </span>
        )}
        {row.primary_track && (
          <span className="laly-badge laly-badge-accent" title={row.primary_track}>
            <span className="min-w-0 truncate">{row.primary_track}</span>
          </span>
        )}
        {row.legacy_ref && (
          <span className="laly-badge laly-badge-muted" title={row.legacy_ref}>
            <span className="min-w-0 truncate">{row.legacy_ref}</span>
          </span>
        )}
      </div>

      {/* 原始内容摘录 */}
      {row.body_excerpt && (
        <p
          className="text-[12px] leading-relaxed break-words"
          style={{ color: 'var(--muted)' }}
        >
          {row.body_excerpt}
        </p>
      )}

      {/* 已有标记备注展示 */}
      {notesList.length > 0 && (
        <div
          className="rounded-lg border px-2.5 py-1.5 space-y-1 text-[11px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          {notesList.map((m) => (
            <div key={m.mark_type} className="break-words">
              <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                [{markLabels[m.mark_type]}]
              </span>{' '}
              <span>{m.note}</span>
              {m.marked_by && (
                <span className="ml-1.5 opacity-70" style={{ color: 'var(--muted)' }}>
                  · {m.marked_by}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 5 标记交互按钮栏（admin 可读写，非 admin 只读展示已有标记） */}
      {canWriteMarks ? (
        <>
          <div
            className="pt-1.5 border-t flex flex-wrap items-center gap-1"
            style={{ borderColor: 'var(--line)' }}
          >
            {SEARCH_MARK_TYPES.map((mType) => {
              const isActive = activeMarks.has(mType);
              const isBusy = busyKey === `${row.signal_id}:${mType}`;
              return (
                <button
                  key={mType}
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => onToggleMark(row, mType)}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  style={markBadgeStyle(mType, isActive)}
                >
                  {isBusy && <RotateCw className="h-2.5 w-2.5 animate-spin" />}
                  <span>{markLabels[mType]}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onToggleNoteOpen(row.signal_id)}
              className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] cursor-pointer"
              style={{
                background: noteOpen ? 'var(--soft)' : 'var(--bg)',
                borderColor: noteOpen ? 'var(--accent)' : 'var(--line)',
                color: noteOpen ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              <MessageSquarePlus className="h-3 w-3" />
              <span>{t(lang, 'penetrateAddNote')}</span>
            </button>
          </div>

          {noteOpen && (
            <div className="pt-0.5">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => onChangeNoteDraft(row.signal_id, e.target.value)}
                placeholder={t(lang, 'penetrateNotePlaceholder')}
                className="h-6.5 w-full rounded-md border px-2 text-[11.5px] outline-none"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>
          )}
        </>
      ) : (
        <div
          className="pt-1.5 border-t flex flex-wrap items-center justify-between gap-1"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {row.marks.map((m) => (
              <span
                key={m.mark_type}
                className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold"
                style={markBadgeStyle(m.mark_type, true)}
              >
                {markLabels[m.mark_type]}
              </span>
            ))}
          </div>
          <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
            {t(lang, 'penetrateAdminOnlyMark')}
          </span>
        </div>
      )}

      {markError && (
        <p className="text-[11px]" style={{ color: 'var(--danger-fg)' }}>
          {markError}
        </p>
      )}
    </article>
  );
};
