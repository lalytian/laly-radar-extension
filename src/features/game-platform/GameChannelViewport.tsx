import React from 'react';
import type { Lang, MainTabId } from '../../types/radar';
import { GAME_MALL_META, isPlayableGameTab } from './gameMeta';
import { GAME_MANIFESTS, LazyGameMallView } from './gameRegistry';
import type { GameTabId } from './types';

export interface GameChannelViewportProps {
  activeTab: GameTabId;
  lang: Lang;
  onOpenMall: () => void;
  onSelectTab: (tab: MainTabId) => void;
}

/**
 * Unmounts the active mini-game whenever the user navigates away, preserving zero idle DOM/RAF/audio overhead
 * while keeping compact state cached inside useGameStore for instant remounts.
 */
export const GameChannelViewport: React.FC<GameChannelViewportProps> = ({
  activeTab,
  lang,
  onOpenMall,
  onSelectTab,
}) => {
  if (activeTab === 'game-mall') {
    return (
      <React.Suspense
        fallback={
          <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
            {GAME_MALL_META.loadingLabel[lang]}
          </div>
        }
      >
        <div className="h-full overflow-y-auto radar-scroll">
          <LazyGameMallView lang={lang} onNavigateGame={onSelectTab} />
        </div>
      </React.Suspense>
    );
  }

  if (!isPlayableGameTab(activeTab)) {
    return null;
  }

  const manifest = GAME_MANIFESTS[activeTab];
  const GameComponent = manifest.Component;

  return (
    <React.Suspense
      fallback={
        <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
          {manifest.loadingLabel[lang]}
        </div>
      }
    >
      <div className="h-full overflow-y-auto radar-scroll">
        <GameComponent lang={lang} onOpenMall={onOpenMall} />
      </div>
    </React.Suspense>
  );
};
