import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookmarkCheck, ShieldCheck } from 'lucide-react';
import { markSearchHit } from '../adapters/deepSearch';
import { POOL_LAYER_LABELS, t } from '../lib/i18n';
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
import { DeepSearchLayerCard } from './deep-search/DeepSearchLayerCard';
import { DeepSearchPublicSection } from './deep-search/DeepSearchPublicSection';

const LAYER_ORDER: PoolLayerKey[] = [
  'raw_signals',
  'primary_filtered_pool',
  'classified_pool',
];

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

  // Per-signal inline note input & busy state
  const [noteOpen, setNoteOpen] = useState<Record<number, boolean>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [markErrors, setMarkErrors] = useState<Record<number, string>>({});

  const layersBarRef = useRef<HTMLDivElement | null>(null);
  useHorizontalWheel(layersBarRef, true);
  void onSaveToken;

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
      <ErrorCard
        lang={lang}
        sourceName={`${t(lang, 'penetrateBannerPrefix')} "${query}"`}
        message={
          error ||
          (lang === 'zh'
            ? '请先登录 Laly 账号以使用穿透搜索'
            : 'Please sign in to your Laly account to use Deep Search')
        }
        onRetry={onRetry}
      />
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
    return (
      <DeepSearchPublicSection
        lang={lang}
        query={query}
        data={data}
        authBusy={authBusy}
        loginError={loginError}
        onLogin={onLogin}
        publicRawCards={publicRawCards}
        publicRawTotal={publicRawTotal}
        publicRawError={publicRawError}
        onOpenRawPoolTab={onOpenRawPoolTab}
      />
    );
  }

  const layerLabels = POOL_LAYER_LABELS[lang];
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
          visibleRows.map((row) => (
            <DeepSearchLayerCard
              key={`${activeLayer}:${row.id}:${row.signal_id}`}
              lang={lang}
              row={row}
              canWriteMarks={canWriteMarks}
              noteOpen={Boolean(noteOpen[row.signal_id])}
              noteDraft={noteDrafts[row.signal_id] ?? ''}
              busyKey={busyKey}
              markError={markErrors[row.signal_id]}
              onToggleMark={(r, mType) => void handleToggleMark(r, mType)}
              onToggleNoteOpen={(sid) =>
                setNoteOpen((prev) => ({ ...prev, [sid]: !prev[sid] }))
              }
              onChangeNoteDraft={(sid, val) =>
                setNoteDrafts((prev) => ({ ...prev, [sid]: val }))
              }
            />
          ))
        )}
      </div>
    </div>
  );
};
