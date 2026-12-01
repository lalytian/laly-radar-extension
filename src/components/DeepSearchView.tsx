import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  ExternalLink,
  GitBranch,
  KeyRound,
  Lock,
  MessageSquarePlus,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import { markSearchHit, SEARCH_MARK_TYPES } from '../adapters/deepSearch';
import { formatLocalDateTime, formatRelativeTime, openExternalUrl } from '../lib/format';
import { MARK_TYPE_LABELS, POOL_LAYER_LABELS, t } from '../lib/i18n';
import { useHorizontalWheel } from '../lib/useHorizontalWheel';
import type {
  AuthProvider,
  AuthUser,
  DeepSearchResponse,
  Lang,
  PoolHitRow,
  PoolLayerKey,
  RadarCard,
  SearchHitMark,
  SearchMarkType,
} from '../types/radar';
import { ErrorCard } from './ErrorCard';

const LAYER_ORDER: PoolLayerKey[] = [
  'raw_signals',
  'primary_filtered_pool',
  'classified_pool',
];

function markBadgeStyle(type: SearchMarkType, active: boolean): React.CSSProperties {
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

interface DeepSearchViewProps {
  lang: Lang;
  query: string;
  loading: boolean;
  error?: string;
  authError?: boolean;
  data?: DeepSearchResponse;
  radarToken: string;
  accessToken?: string;
  authUser?: AuthUser | null;
  authBusy?: boolean;
  loginError?: string | null;
  operatorName: string;
  onSaveToken: (token: string, operator: string) => void;
  onLogin?: (provider: AuthProvider) => void;
  onRefreshAccessToken?: () => Promise<string | null>;
  onRetry: () => void;
  onUpdateRowMarks: (signalId: number, marks: SearchHitMark[]) => void;
  publicRawCards?: RadarCard[];
  publicRawTotal?: number;
  publicRawError?: string;
  onOpenRawPoolTab?: (query: string) => void;
}

export const DeepSearchView: React.FC<DeepSearchViewProps> = ({
  lang,
  query,
  loading,
  error,
  authError,
  data,
  radarToken,
  accessToken,
  authUser,
  authBusy,
  loginError,
  operatorName,
  onSaveToken,
  onLogin,
  onRefreshAccessToken,
  onRetry,
  onUpdateRowMarks,
  publicRawCards,
  publicRawTotal,
  publicRawError,
  onOpenRawPoolTab,
}) => {
  const [activeLayer, setActiveLayer] = useState<PoolLayerKey>('raw_signals');
  const [markedOnly, setMarkedOnly] = useState(false);
  const [tokenInput, setTokenInput] = useState(radarToken);
  const [operatorInput, setOperatorInput] = useState(operatorName);

  // Per-signal inline note input & busy state
  const [noteOpen, setNoteOpen] = useState<Record<number, boolean>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [markErrors, setMarkErrors] = useState<Record<number, string>>({});

  const layersBarRef = useRef<HTMLDivElement | null>(null);
  useHorizontalWheel(layersBarRef, true);

  useEffect(() => {
    setTokenInput(radarToken);
    setOperatorInput(operatorName);
  }, [radarToken, operatorName]);

  useEffect(() => {
    if (!data || data.mode === 'public') return;
    if (
      data.layers[activeLayer]?.rows.length === 0 &&
      !data.layers[activeLayer]?.error
    ) {
      const nonEmpty = LAYER_ORDER.find((k) => (data.layers[k]?.rows.length ?? 0) > 0);
      if (nonEmpty) setActiveLayer(nonEmpty);
    }
  }, [data, activeLayer]);

  if (loading && !data) {
    return (
      <div className="p-3 space-y-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl border p-3"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
          />
        ))}
      </div>
    );
  }

  if (authError) {
    return (
      <div className="p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveToken(tokenInput, operatorInput);
          }}
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[13px] font-bold">{t(lang, 'penetrateAuthTitle')}</h3>
              {error && (
                <p className="text-[11px]" style={{ color: 'var(--warn-fg)' }}>
                  {error}
                </p>
              )}
            </div>
          </div>

          <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {t(lang, 'penetrateAuthDesc')}
          </p>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold">
              {t(lang, 'penetrateTokenLabel')}
            </label>
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={t(lang, 'penetrateTokenPlaceholder')}
              className="h-7.5 w-full rounded-md border px-2.5 text-[12px] outline-none"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold">
              {t(lang, 'penetrateOperatorLabel')}
            </label>
            <input
              type="text"
              value={operatorInput}
              onChange={(e) => setOperatorInput(e.target.value)}
              placeholder="operator"
              className="h-7.5 w-full rounded-md border px-2.5 text-[12px] outline-none"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <button
            type="submit"
            disabled={!tokenInput.trim()}
            className="h-7.5 w-full rounded-md text-[12px] font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            {t(lang, 'penetrateSaveRetry')}
          </button>
        </form>
      </div>
    );
  }

  if (error && !data) {
    return (
      <ErrorCard
        lang={lang}
        sourceName={`${t(lang, 'penetrateBannerPrefix')} "${query}"`}
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!data) return null;

  // Tiered L3 gate: unauthenticated responses return only public_summary counts + login prompt
  if (data.mode === 'public') {
    const pub = data.public_summary ?? {};
    return (
      <div className="p-3">
        <div
          className="rounded-xl border p-3.5 space-y-3"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[13px] font-bold">{t(lang, 'penetratePublicModeTitle')}</h3>
              <p className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                &ldquo;{data.query}&rdquo;
              </p>
            </div>
          </div>

          {pub.error ? (
            <p
              className="rounded-lg border px-2.5 py-1.5 text-[11px]"
              style={{
                background: 'var(--warn-bg)',
                borderColor: 'var(--line)',
                color: 'var(--warn-fg)',
              }}
            >
              {pub.error}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  {t(lang, 'penetrateOffersMatched')}
                </div>
                <div
                  className="mt-0.5 text-[17px] font-bold tabular-nums"
                  style={{ color: 'var(--accent)' }}
                >
                  {pub.offers_matched ?? 0}
                </div>
              </div>
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                  {t(lang, 'penetrateSpecsMatched')}
                </div>
                <div
                  className="mt-0.5 text-[17px] font-bold tabular-nums"
                  style={{ color: 'var(--accent)' }}
                >
                  {pub.specs_matched ?? 0}
                </div>
              </div>
            </div>
          )}

          <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {pub.hint || t(lang, 'penetrateLoginHint')}
          </p>

          {onLogin && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={Boolean(authBusy)}
                onClick={() => onLogin('google')}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50 hover:border-[var(--accent)]"
                style={{
                  background: 'var(--bg)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <span className="font-bold text-[#4285F4]">G</span>
                <span className="truncate">
                  {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGoogle')}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(authBusy)}
                onClick={() => onLogin('github')}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: '#285a40',
                  borderColor: '#285a40',
                  color: '#fffefa',
                }}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span className="truncate">
                  {authBusy ? t(lang, 'authSigningIn') : t(lang, 'authContinueGithub')}
                </span>
              </button>
            </div>
          )}

          {loginError && (
            <p className="text-[11px] leading-snug" style={{ color: 'var(--danger-fg)' }}>
              {loginError}
            </p>
          )}
        </div>

        {publicRawError && (
          <div
            className="mt-2.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
            style={{
              background: 'var(--warn-bg)',
              borderColor: 'var(--line)',
              color: 'var(--warn-fg)',
            }}
          >
            {publicRawError}
          </div>
        )}

        {publicRawCards && publicRawCards.length > 0 && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
                {t(lang, 'penetratePublicRawTitle')} ({publicRawTotal ?? publicRawCards.length})
              </span>
              {onOpenRawPoolTab && (
                <button
                  type="button"
                  onClick={() => onOpenRawPoolTab(query)}
                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  {t(lang, 'penetrateOpenRawTab')}
                </button>
              )}
            </div>

            {publicRawCards.slice(0, 15).map((card) => (
              <article
                key={card.id}
                className="rounded-xl border p-2.5 space-y-1.5"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  {card.url ? (
                    <a
                      href={card.url}
                      onClick={(e) => {
                        e.preventDefault();
                        openExternalUrl(card.url);
                      }}
                      className="group inline-flex min-w-0 flex-1 items-start gap-1 text-[12.5px] font-semibold leading-snug hover:underline"
                      style={{ color: 'var(--ink)' }}
                    >
                      <span className="break-words">{card.title}</span>
                      <ExternalLink
                        className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100"
                        style={{ color: 'var(--accent)' }}
                      />
                    </a>
                  ) : (
                    <h4 className="min-w-0 flex-1 text-[12.5px] font-semibold leading-snug break-words">
                      {card.title}
                    </h4>
                  )}
                  {card.createdAt && (() => {
                    const rel = formatRelativeTime(card.createdAt, lang);
                    const abs = formatLocalDateTime(card.createdAt);
                    const full = formatLocalDateTime(card.createdAt, { withYear: true });
                    const label = rel && abs && rel !== abs ? `${rel} · ${abs}` : abs || rel;
                    return (
                      <span
                        className="shrink-0 text-[10.5px] tabular-nums"
                        style={{ color: 'var(--muted)' }}
                        title={full || undefined}
                      >
                        {label}
                      </span>
                    );
                  })()}
                </div>

                {card.badges.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {card.badges.slice(0, 4).map((b, idx) => (
                      <span
                        key={`${card.id}:pb:${idx}`}
                        className={`laly-badge ${
                          b.tone === 'accent'
                            ? 'laly-badge-accent'
                            : b.tone === 'blue'
                              ? 'laly-badge-blue'
                              : b.tone === 'purple'
                                ? 'laly-badge-purple'
                                : b.tone === 'warn'
                                  ? 'laly-badge-warn'
                                  : 'laly-badge-muted'
                        }`}
                      >
                        {b.text}
                      </span>
                    ))}
                  </div>
                )}

                {card.summary && (
                  <p className="line-clamp-2 text-[11.5px] leading-relaxed break-words" style={{ color: 'var(--muted)' }}>
                    {card.summary}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  const layerLabels = POOL_LAYER_LABELS[lang];
  const markLabels = MARK_TYPE_LABELS[lang];
  const canWriteMarks = authUser?.role === 'admin';
  const currentLayer = data.layers[activeLayer] ?? { rows: [] };
  const visibleRows = markedOnly
    ? currentLayer.rows.filter((r) => r.marks.length > 0)
    : currentLayer.rows;

  const handleToggleMark = async (row: PoolHitRow, markType: SearchMarkType) => {
    const sid = row.signal_id;
    const key = `${sid}:${markType}`;
    if (busyKey || !canWriteMarks) return;

    const existing = row.marks.find((m) => m.mark_type === markType);
    const draftNote = (noteDrafts[sid] ?? '').trim();
    // If mark is already active AND user typed a non-empty note different from existing, upsert note; otherwise remove
    const isUpdateNote = Boolean(existing && draftNote && draftNote !== (existing.note ?? '').trim());
    const action: 'add' | 'remove' = existing && !isUpdateNote ? 'remove' : 'add';
    const actorLabel = authUser
      ? `${authUser.display_name}#${authUser.id}`
      : data.user || operatorName || 'operator';

    setBusyKey(key);
    setMarkErrors((prev) => {
      const next = { ...prev };
      delete next[sid];
      return next;
    });

    try {
      const freshJwt = (await onRefreshAccessToken?.()) ?? accessToken;
      const res = await markSearchHit(
        {
          signalId: sid,
          markType,
          action,
          note: action === 'add' ? draftNote : undefined,
          markedBy: actorLabel,
        },
        radarToken,
        freshJwt
      );
      if (!res.ok) {
        throw new Error(res.reason || 'Mark update failed');
      }

      let nextMarks: SearchHitMark[];
      if (action === 'remove') {
        nextMarks = row.marks.filter((m) => m.mark_type !== markType);
      } else {
        const newMark: SearchHitMark = {
          id: res.mark_id,
          signal_id: sid,
          mark_type: markType,
          note: draftNote || existing?.note || null,
          marked_by: actorLabel,
          created_at: new Date().toISOString(),
        };
        nextMarks = [newMark, ...row.marks.filter((m) => m.mark_type !== markType)];
      }
      onUpdateRowMarks(sid, nextMarks);
      if (action === 'add' && draftNote) {
        setNoteDrafts((prev) => ({ ...prev, [sid]: '' }));
        setNoteOpen((prev) => ({ ...prev, [sid]: false }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      setMarkErrors((prev) => ({ ...prev, [sid]: msg }));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col">
      {/* 三池切换栏 + 登录身份徽标 + 仅看已标 */}
      <div
        className="sticky top-0 z-10 flex items-center justify-between gap-1.5 border-b px-3 py-2"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
          ref={layersBarRef}
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5"
        >
          {LAYER_ORDER.map((layerKey) => {
            const layer = data.layers[layerKey];
            const active = activeLayer === layerKey;
            const hasErr = Boolean(layer?.error);
            return (
              <button
                key={layerKey}
                type="button"
                onClick={() => setActiveLayer(layerKey)}
                className={`laly-chip ${active ? 'active' : ''}`}
              >
                <span>{layerLabels[layerKey]}</span>
                <span className="tabular-nums opacity-75">
                  {hasErr ? '!' : (layer?.rows.length ?? 0)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {data.user && (
            <span
              className="laly-badge laly-badge-accent max-w-[78px] truncate"
              title={`${t(lang, 'penetrateModePenetrated')}: ${data.user}`}
            >
              <ShieldCheck className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{data.user}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setMarkedOnly((v) => !v)}
            className={`laly-chip ${markedOnly ? 'active' : ''}`}
            title={t(lang, 'penetrateMarkedOnly')}
          >
            <BookmarkCheck className="h-3 w-3" />
            <span>{t(lang, 'penetrateMarkedOnly')}</span>
            <span className="tabular-nums opacity-75">{data.marked_total}</span>
          </button>
        </div>
      </div>

      {/* 单池错误提示（fail-open 不阻断其它池） */}
      {currentLayer.error && (
        <div
          className="mx-3 mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px]"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'var(--line)',
            color: 'var(--warn-fg)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="break-words">
            {t(lang, 'penetrateLayerError')}
            {currentLayer.error}
          </span>
        </div>
      )}

      {/* 命中列表 */}
      <div className="p-3 space-y-2.5">
        {visibleRows.length === 0 ? (
          <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
            {t(lang, 'penetrateNoHits')}
          </div>
        ) : (
          visibleRows.map((row) => {
            const relTime = formatRelativeTime(row.created_at, lang);
            const activeMarks = new Map<SearchMarkType, SearchHitMark>();
            row.marks.forEach((m) => activeMarks.set(m.mark_type, m));
            const notesList = row.marks.filter((m) => Boolean(m.note && m.note.trim()));

            return (
              <article
                key={`${activeLayer}:${row.id}:${row.signal_id}`}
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
                        <span className="break-words">
                          {row.title || `#${row.signal_id}`}
                        </span>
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
                            onClick={() => void handleToggleMark(row, mType)}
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
                        onClick={() =>
                          setNoteOpen((prev) => ({
                            ...prev,
                            [row.signal_id]: !prev[row.signal_id],
                          }))
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] cursor-pointer"
                        style={{
                          background: noteOpen[row.signal_id] ? 'var(--soft)' : 'var(--bg)',
                          borderColor: noteOpen[row.signal_id] ? 'var(--accent)' : 'var(--line)',
                          color: noteOpen[row.signal_id] ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        <span>{t(lang, 'penetrateAddNote')}</span>
                      </button>
                    </div>

                    {noteOpen[row.signal_id] && (
                      <div className="pt-0.5">
                        <input
                          type="text"
                          value={noteDrafts[row.signal_id] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [row.signal_id]: e.target.value,
                            }))
                          }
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

                {markErrors[row.signal_id] && (
                  <p className="text-[11px]" style={{ color: 'var(--danger-fg)' }}>
                    {markErrors[row.signal_id]}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
