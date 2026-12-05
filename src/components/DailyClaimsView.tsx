import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  Clock,
  ExternalLink,
  Flag,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  computeDualTimezoneCountdowns,
  DEAL_DAILY_CLAIMS_API,
  fetchDailyClaimsCatalog,
  type DailyClaimCatalogItem,
} from '../adapters/dailyClaims';
import { deriveClaimKey } from '../lib/claims';
import { openExternalUrl } from '../lib/format';
import type { ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import type { QuickActionTarget } from './CardQuickActionModal';
import { VendorMedal } from './VendorMedal';

type DailyFilter = 'all' | 'auto_api' | 'checkin' | 'cn_direct' | 'todo';

interface DailyClaimsViewProps {
  lang: Lang;
  fallbackCards: RadarCard[];
  todayClaimedKeys: Set<string>;
  claimBadgesMap: Map<string, ClaimBadgeItem>;
  navIconByHost?: Map<string, string>;
  onToggleStampCard: (card: RadarCard) => void;
  onTogglePermanentCard: (card: RadarCard) => void;
  onQuickRemind?: (target: QuickActionTarget) => void;
  onQuickReport?: (target: QuickActionTarget) => void;
}

export const DailyClaimsView: React.FC<DailyClaimsViewProps> = ({
  lang,
  fallbackCards,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onToggleStampCard,
  onTogglePermanentCard,
  onQuickRemind,
  onQuickReport,
}) => {
  const [catalog, setCatalog] = useState<DailyClaimCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingApi, setPendingApi] = useState(false);
  const [filter, setFilter] = useState<DailyFilter>('all');
  const [countdowns, setCountdowns] = useState(() => computeDualTimezoneCountdowns());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdowns(computeDualTimezoneCountdowns());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadCatalog = useCallback(async (force = false) => {
    setLoading(true);
    const res = await fetchDailyClaimsCatalog({ force });
    setCatalog(res.items);
    setPendingApi(res.pending);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  const normalizedItems = useMemo(() => {
    if (catalog.length > 0) {
      return catalog.map((it) => {
        const normalizedClaimKey = /^(ai|cloud|deal):/.test(it.claimKey)
          ? it.claimKey
          : `ai:daily:${it.claimKey.replace(/[^a-zA-Z0-9:._/-]/g, '-')}`;
        const card: RadarCard = {
          id: `daily:${it.claimKey}`,
          claimSourceTab: it.cnDirect ? 'ai-cn' : 'ai-global',
          claimKey: normalizedClaimKey,
          title: `${it.shortName} · ${it.title}`,
          summary: it.note,
          vendor: it.vendor,
          url: it.url,
          badges: [{ text: it.quotaVal, tone: 'accent' }],
          filterKeys: { daily: true },
          favKey: `site:${it.claimKey}`,
          searchText: `${it.shortName} ${it.vendor} ${it.title} ${it.note ?? ''}`.toLowerCase(),
        };
        return {
          key: it.claimKey,
          claimKey: normalizedClaimKey,
          vendor: it.vendor,
          shortName: it.shortName,
          title: it.title,
          quotaVal: it.quotaVal,
          note: it.note,
          url: it.url,
          kind: it.kind,
          cnDirect: it.cnDirect,
          resetRule: it.resetRule,
          card,
        };
      });
    }

    return fallbackCards.map((c) => {
      const ck = deriveClaimKey(c) || c.id;
      const isCn = c.claimSourceTab === 'ai-cn';
      const isCheckin = /签到|sign|check-in/i.test(`${c.title} ${c.summary ?? ''}`);
      return {
        key: c.id,
        claimKey: ck,
        vendor: c.vendor || c.title,
        shortName: c.vendor || c.title,
        title: c.title,
        quotaVal: c.badges[0]?.text || (lang === 'zh' ? '每日免费' : 'Daily Free'),
        note: c.summary,
        url: c.url,
        kind: (isCheckin ? 'checkin' : 'auto_api') as 'auto_api' | 'checkin',
        cnDirect: isCn,
        resetRule: undefined,
        card: c,
      };
    });
  }, [catalog, fallbackCards, lang]);

  const doneCount = useMemo(
    () => normalizedItems.filter((it) => todayClaimedKeys.has(it.claimKey)).length,
    [normalizedItems, todayClaimedKeys]
  );

  const filteredItems = useMemo(() => {
    return normalizedItems.filter((it) => {
      if (filter === 'auto_api' && it.kind !== 'auto_api') return false;
      if (filter === 'checkin' && it.kind !== 'checkin') return false;
      if (filter === 'cn_direct' && !it.cnDirect) return false;
      if (filter === 'todo' && todayClaimedKeys.has(it.claimKey)) return false;
      return true;
    });
  }, [normalizedItems, filter, todayClaimedKeys]);

  const filterChips: Array<{ id: DailyFilter; zh: string; en: string }> = [
    { id: 'all', zh: '全部', en: 'All' },
    { id: 'auto_api', zh: '自动 API', en: 'Auto API' },
    { id: 'checkin', zh: '手动签到', en: 'Check-in' },
    { id: 'cn_direct', zh: '国内直连', en: 'CN Direct' },
    { id: 'todo', zh: '未打卡', en: 'Todo' },
  ];

  const pct =
    normalizedItems.length > 0
      ? Math.round((doneCount / normalizedItems.length) * 100)
      : 0;

  return (
    <div data-testid="daily-claims-view" className="p-3 space-y-2.5">
      <div
        className="rounded-lg border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[12.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? 'AI 每日免费领 · 双时区打卡' : 'Daily Free AI Quotas'}
            </h2>
            <p className="text-[10.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
              {lang === 'zh'
                ? `今日已打卡 ${doneCount} / ${normalizedItems.length} (${pct}%)`
                : `Claimed ${doneCount} / ${normalizedItems.length} (${pct}%)`}
            </p>
          </div>
          <button
            type="button"
            data-testid="daily-claims-refresh-btn"
            onClick={() => void loadCatalog(true)}
            disabled={loading}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border px-2 text-[10.5px] font-medium cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'zh' ? '刷新' : 'Refresh'}</span>
          </button>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg)' }}>
          <div
            className="h-full transition-all"
            style={{ width: `${pct}%`, background: '#285a40' }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]" style={{ color: 'var(--muted)' }}>
          <span
            data-testid="daily-countdown-cst"
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 tabular-nums"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Clock className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
            <span>{lang === 'zh' ? '北京 00:00：' : 'CST 00:00: '}</span>
            <strong className="font-mono">{countdowns.cstRemaining}</strong>
          </span>
          <span
            data-testid="daily-countdown-utc"
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 tabular-nums"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Clock className="h-2.5 w-2.5" style={{ color: 'var(--muted)' }} />
            <span>UTC 00:00：</span>
            <strong className="font-mono">{countdowns.utcRemaining}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className="rounded-md border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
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
      </div>

      {pendingApi && catalog.length === 0 && normalizedItems.length > 0 && (
        <div
          className="rounded border px-2.5 py-1.5 text-[10.5px]"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
        >
          {lang === 'zh'
            ? '当前由本地 AI 指南每日权益兜底渲染；待 /deal/api/daily-claims 上线后自动切换动态目录。'
            : 'Using local daily AI benefits fallback until /deal/api/daily-claims goes live.'}
        </div>
      )}

      {loading && normalizedItems.length === 0 ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '正在同步每日免费领目录…' : 'Loading daily claims…'}
        </div>
      ) : normalizedItems.length === 0 ? (
        <div
          data-testid="daily-claims-pending-state"
          className="rounded-lg border p-3.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <div className="text-[11.5px] space-y-1">
              <div className="font-bold" style={{ color: 'var(--ink)' }}>
                {lang === 'zh' ? 'Unit 5 每日免费领接口接入中' : 'Daily Claims API pending'}
              </div>
              <div className="font-mono text-[10px]" style={{ color: 'var(--muted)' }}>
                GET {DEAL_DAILY_CLAIMS_API}
              </div>
            </div>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div
          className="rounded-lg border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '当前筛选下暂无条目' : 'No matching items'}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((it) => {
            const stamped = todayClaimedKeys.has(it.claimKey);
            const isPermanent = claimBadgesMap.get(it.claimKey)?.badge_mode === 'permanent';

            return (
              <article
                key={it.key}
                data-testid={`daily-claim-item-${it.key}`}
                className="rounded-lg border p-2.5 space-y-1.5"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <VendorMedal
                      vendor={it.vendor}
                      title={it.title}
                      url={it.url}
                      navIconByHost={navIconByHost}
                      variant={stamped ? 'stamp' : isPermanent ? 'permanent' : 'plain'}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="truncate text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
                          {it.shortName}
                        </span>
                        <span
                          className="rounded px-1.5 py-0 text-[9.5px] font-semibold"
                          style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                        >
                          {it.quotaVal}
                        </span>
                        {it.cnDirect && (
                          <span
                            className="rounded border px-1 py-0 text-[9px]"
                            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                          >
                            {lang === 'zh' ? '直连' : 'CN'}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-[11px] leading-snug ${stamped ? 'line-through opacity-60' : ''}`}
                        style={{ color: 'var(--muted)' }}
                      >
                        {it.title}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`daily-stamp-${it.key}`}
                    onClick={() => onToggleStampCard(it.card)}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded border px-2 text-[10px] font-semibold cursor-pointer"
                    style={
                      stamped
                        ? { background: '#dcfce7', borderColor: '#86efac', color: '#166534' }
                        : { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
                    }
                  >
                    {stamped && <Check className="h-2.5 w-2.5" />}
                    <span>{stamped ? (lang === 'zh' ? '已打卡' : 'Claimed') : lang === 'zh' ? '打卡' : 'Claim'}</span>
                  </button>
                </div>

                {it.note && (
                  <p className="text-[10.5px] leading-snug" style={{ color: 'var(--muted)' }}>
                    {it.note}
                  </p>
                )}

                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => onTogglePermanentCard(it.card)}
                    title={lang === 'zh' ? '切换永久常驻勋章' : 'Toggle permanent badge'}
                    className="inline-flex h-5 items-center gap-0.5 rounded border px-1.5 text-[9.5px] cursor-pointer"
                    style={{
                      background: isPermanent ? '#fef3c7' : 'var(--bg)',
                      borderColor: isPermanent ? '#f59e0b' : 'var(--line)',
                      color: isPermanent ? '#b45309' : 'var(--muted)',
                    }}
                  >
                    <Award className="h-2.5 w-2.5" />
                    <span>{lang === 'zh' ? '永久' : 'Perm'}</span>
                  </button>
                  {onQuickRemind && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickRemind({
                          id: it.claimKey,
                          title: `${it.shortName} 每日领`,
                          url: it.url,
                          sourceModule: 'ai_daily',
                        })
                      }
                      title={lang === 'zh' ? '设每日提醒' : 'Set reminder'}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                    >
                      <Bell className="h-2.5 w-2.5" />
                    </button>
                  )}
                  {onQuickReport && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickReport({
                          id: it.claimKey,
                          title: `${it.shortName} ${it.title}`,
                          url: it.url,
                          sourceModule: 'ai_daily',
                          targetType: 'ai_vendor',
                        })
                      }
                      title={lang === 'zh' ? '报失效' : 'Report'}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
                    >
                      <Flag className="h-2.5 w-2.5" />
                    </button>
                  )}
                  {it.url && (
                    <button
                      type="button"
                      onClick={() => openExternalUrl(it.url)}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border cursor-pointer"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
