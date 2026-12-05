import React from 'react';
import type { GoBoardResult } from '../adapters/goNav';
import type { NavResult } from '../adapters/navBootstrap';
import type { ResetRadarResult } from '../adapters/resetRadar';
import type { QuickActionTarget } from '../components/CardQuickActionModal';
import { InfiniteCardList } from '../components/InfiniteCardList';
import { NavTreeView } from '../components/NavTreeView';
import { ResetEnhanceStrip } from '../components/ResetEnhanceStrip';
import { ResetSourcesView } from '../components/ResetSourcesView';
import type { ResetPlatformStatus, ResetVoteEntry } from '../lib/resetEnhancements';
import type { ClaimBadgeItem, Lang, MainTabId, RadarCard } from '../types/radar';
import type { AsyncSlot } from './types';

export interface ResetAndNavTabViewProps {
  lang: Lang;
  activeTab: Extract<MainTabId, 'reset' | 'nav'>;
  subTab: string;
  quickFilter: string;
  resetData: AsyncSlot<ResetRadarResult>;
  resetPlatforms: ResetPlatformStatus[];
  resetProduct: string;
  onSelectResetProduct: (product: string) => void;
  resetSubscribedKeys: Set<string>;
  onToggleResetSubscribe: (productKey: string) => void;
  resetVoteHint: string | null;
  onDismissResetVoteHint: () => void;
  resetVoteMap: Record<string, ResetVoteEntry>;
  onResetVote: (eventId: string, vote: 'yes' | 'no') => void;
  navData: AsyncSlot<NavResult>;
  navTag: string;
  goBoard: AsyncSlot<GoBoardResult>;
  goBoardQuerySig: string;
  goLoadingMore: boolean;
  onLoadMoreGoBoard: () => void;
  navAddFolderOpen: boolean;
  onSetNavAddFolderOpen: (open: boolean) => void;
  navAddFolderDraft: string;
  onSetNavAddFolderDraft: (draft: string) => void;
  onAddFavFolder: (name: string) => void;
  onSetNavFavFolder: (folder: string) => void;
  filteredCards: RadarCard[];
  listResetKey: string;
  favoritedKeys: Set<string>;
  todayClaimedKeys: Set<string>;
  claimBadgesMap: Map<string, ClaimBadgeItem>;
  navIconByHost: Map<string, string>;
  onToggleFavorite: (card: RadarCard) => void;
  onAutoStampCard: (card: RadarCard) => void;
  onToggleTodayStamp: (card: RadarCard) => void;
  onTogglePermanentBadge: (card: RadarCard) => void;
  onQuickRemind: (target: QuickActionTarget) => void;
  onQuickReport: (target: QuickActionTarget) => void;
}

export const ResetAndNavTabView: React.FC<ResetAndNavTabViewProps> = ({
  lang,
  activeTab,
  subTab,
  quickFilter,
  resetData,
  resetPlatforms,
  resetProduct,
  onSelectResetProduct,
  resetSubscribedKeys,
  onToggleResetSubscribe,
  resetVoteHint,
  onDismissResetVoteHint,
  resetVoteMap,
  onResetVote,
  navData,
  navTag,
  goBoard,
  goBoardQuerySig,
  goLoadingMore,
  onLoadMoreGoBoard,
  navAddFolderOpen,
  onSetNavAddFolderOpen,
  navAddFolderDraft,
  onSetNavAddFolderDraft,
  onAddFavFolder,
  onSetNavFavFolder,
  filteredCards,
  listResetKey,
  favoritedKeys,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onToggleFavorite,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
  onQuickRemind,
  onQuickReport,
}) => {
  if (activeTab === 'reset' && subTab === 'sources' && resetData.data) {
    return (
      <ResetSourcesView
        lang={lang}
        sources={resetData.data.sources}
        sourcesLive={resetData.data.sourcesLive}
        sourcesTotal={resetData.data.sourcesTotal}
        generatedCst={resetData.data.generatedCst}
        quickFilter={quickFilter}
      />
    );
  }

  if (activeTab === 'nav' && (subTab === 'tree' || subTab === 'all') && navData.data) {
    return (
      <NavTreeView
        lang={lang}
        groups={navData.data.treeGroups}
        activeTag={navTag}
        quickFilter={quickFilter}
        favoritedKeys={favoritedKeys}
        onToggleFavorite={onToggleFavorite}
        onQuickRemind={onQuickRemind}
        onQuickReport={onQuickReport}
      />
    );
  }

  const isNavGo = activeTab === 'nav' && subTab === 'go';
  const isNavGoSynced = isNavGo && goBoard.data?.querySignature === goBoardQuerySig;

  return (
    <>
      {activeTab === 'reset' && subTab !== 'sources' && (
        <>
          <ResetEnhanceStrip
            lang={lang}
            platforms={resetPlatforms}
            fallbackChips={resetData.data?.productChips ?? []}
            activeProduct={resetProduct}
            onSelectProduct={onSelectResetProduct}
            subscribedKeys={resetSubscribedKeys}
            onToggleSubscribe={onToggleResetSubscribe}
          />
          {resetVoteHint && (
            <div
              className="mx-3 mt-1.5 flex items-center justify-between rounded border px-2 py-1 text-[10.5px]"
              style={{
                background: 'var(--warn-bg)',
                borderColor: 'var(--line)',
                color: 'var(--warn-fg)',
              }}
            >
              <span>{resetVoteHint}</span>
              <button
                type="button"
                onClick={onDismissResetVoteHint}
                className="text-[10px] underline cursor-pointer"
              >
                {lang === 'zh' ? '关闭' : 'Close'}
              </button>
            </div>
          )}
        </>
      )}
      {activeTab === 'nav' && subTab === 'favs' && (
        <div
          data-testid="nav-fav-folder-bar"
          className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)' }}
        >
          <span style={{ color: 'var(--muted)' }}>
            {lang === 'zh'
              ? '可在「收藏」频道或下拉框调整站点文件夹分类'
              : 'Organize saved sites by folder'}
          </span>
          {!navAddFolderOpen ? (
            <button
              type="button"
              data-testid="nav-add-folder-btn"
              onClick={() => onSetNavAddFolderOpen(true)}
              className="rounded border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--accent)',
              }}
            >
              {lang === 'zh' ? '+ 新建文件夹' : '+ New Folder'}
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <input
                type="text"
                data-testid="nav-add-folder-input"
                value={navAddFolderDraft}
                onChange={(e) => onSetNavAddFolderDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && navAddFolderDraft.trim()) {
                    const clean = navAddFolderDraft.trim();
                    onAddFavFolder(clean);
                    onSetNavFavFolder(clean);
                    onSetNavAddFolderDraft('');
                    onSetNavAddFolderOpen(false);
                  }
                }}
                placeholder={lang === 'zh' ? '文件夹名称…' : 'Folder name…'}
                className="h-6 w-28 rounded border px-1.5 text-[10.5px] outline-none"
                style={{
                  background: 'var(--paper)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
              <button
                type="button"
                data-testid="nav-add-folder-confirm"
                onClick={() => {
                  const clean = navAddFolderDraft.trim();
                  if (!clean) return;
                  onAddFavFolder(clean);
                  onSetNavFavFolder(clean);
                  onSetNavAddFolderDraft('');
                  onSetNavAddFolderOpen(false);
                }}
                className="rounded px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {lang === 'zh' ? '确定' : 'Add'}
              </button>
            </div>
          )}
        </div>
      )}
      <InfiniteCardList
        lang={lang}
        cards={filteredCards}
        resetKey={listResetKey}
        serverHasMore={isNavGoSynced ? Boolean(goBoard.data?.hasMore) : false}
        loadingMore={isNavGo ? goLoadingMore || goBoard.loading : false}
        serverTotalCount={isNavGoSynced ? goBoard.data?.total : undefined}
        onLoadMore={isNavGoSynced ? onLoadMoreGoBoard : undefined}
        favoritedKeys={favoritedKeys}
        onToggleFavorite={onToggleFavorite}
        todayClaimedKeys={todayClaimedKeys}
        claimBadgesMap={claimBadgesMap}
        navIconByHost={navIconByHost}
        onAutoStampCard={onAutoStampCard}
        onToggleTodayStamp={onToggleTodayStamp}
        onTogglePermanentBadge={onTogglePermanentBadge}
        onQuickRemind={(card) =>
          onQuickRemind({ id: card.id, title: card.title, url: card.url, sourceModule: activeTab })
        }
        onQuickReport={(card) =>
          onQuickReport({
            id: card.id,
            title: card.title,
            url: card.url,
            sourceModule: activeTab,
            targetType: card.id.startsWith('reset:') ? 'reset' : 'deal',
          })
        }
        resetVoteMap={activeTab === 'reset' ? resetVoteMap : undefined}
        onResetVote={activeTab === 'reset' ? onResetVote : undefined}
      />
    </>
  );
};
