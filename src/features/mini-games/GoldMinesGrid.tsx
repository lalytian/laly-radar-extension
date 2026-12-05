import React from 'react';
import { Bomb, Check, Flag, Gem, Radar, Shield, Shuffle, Skull, Sparkles, Zap } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { EVENT_SHORT_TAG } from './goldMinesCopy';
import type { GoldMinesEventKind, GoldMinesState } from './types';

function renderEventIcon(kind: GoldMinesEventKind, compact: boolean) {
  const cls = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';
  switch (kind) {
    case 'inspect':
      return <Radar className={cls} style={{ color: '#0284c7' }} />;
    case 'remove_mine':
      return <Check className={cls} style={{ color: '#059669' }} />;
    case 'add_bonus':
      return <Shield className={cls} style={{ color: '#0d9488' }} />;
    case 'mutate_board':
      return <Shuffle className={cls} style={{ color: '#7c3aed' }} />;
    case 'super_lucky':
      return <Sparkles className={cls} style={{ color: '#e11d48' }} />;
    case 'super_unlucky':
      return <Skull className={cls} style={{ color: '#991b1b' }} />;
  }
}

interface GoldMinesGridProps {
  lang: Lang;
  state: GoldMinesState;
  displayGrid: number;
  totalTiles: number;
  onTileClick: (tileIndex: number) => void;
}

type TileVisualState =
  | 'mine-hit'
  | 'flagged'
  | 'defused'
  | 'event-lucky'
  | 'event-unlucky'
  | 'event-util'
  | 'safe'
  | 'mine-penalty-reveal'
  | 'mine-reveal'
  | 'safe-reveal'
  | 'hidden';

interface GoldMinesTileCellProps {
  idx: number;
  lang: Lang;
  tileState: TileVisualState;
  canClick: boolean;
  isPlaying: boolean;
  compactTile: boolean;
  showEventTag: boolean;
  eventKind: GoldMinesEventKind | null;
  onTileClick: (tileIndex: number) => void;
}

const GoldMinesTileCell: React.FC<GoldMinesTileCellProps> = React.memo(
  ({
    idx,
    lang,
    tileState,
    canClick,
    isPlaying,
    compactTile,
    showEventTag,
    eventKind,
    onTileClick,
  }) => {
    const isHitMine = tileState === 'mine-hit';
    const isFlagged = tileState === 'flagged';
    const isDefused = tileState === 'defused';
    const isTriggeredEvent =
      tileState === 'event-lucky' || tileState === 'event-unlucky' || tileState === 'event-util';
    const isRevealed = tileState === 'safe' || isTriggeredEvent;
    const isPenalty = tileState === 'mine-penalty-reveal';
    const showGhostMine = tileState === 'mine-reveal' || tileState === 'mine-penalty-reveal';
    const showGhostSafe = tileState === 'safe-reveal';

    return (
      <button
        type="button"
        data-testid={`mines-tile-${idx}`}
        data-tile-state={tileState}
        disabled={!canClick}
        onClick={() => onTileClick(idx)}
        aria-label={`Tile ${idx + 1}`}
        className={`aspect-square relative flex flex-col items-center justify-center rounded-md border transition-all ${
          canClick
            ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#d97706] active:scale-95'
            : 'cursor-default'
        } ${isRevealed ? 'laly-mine-flip' : isHitMine ? 'laly-mine-boom' : ''}`}
        style={{
          background: isHitMine
            ? isPenalty
              ? '#fee2e2'
              : 'var(--danger-bg)'
            : isFlagged
              ? '#ffedd5'
              : isDefused
                ? '#d1fae5'
                : isTriggeredEvent
                  ? tileState === 'event-lucky'
                    ? 'linear-gradient(135deg, #ffe4e6 0%, #fef08a 100%)'
                    : tileState === 'event-unlucky'
                      ? '#f3e8ff'
                      : '#e0f2fe'
                  : isRevealed
                    ? 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)'
                    : showGhostMine
                      ? isPenalty
                        ? 'rgba(185, 28, 28, 0.16)'
                        : 'rgba(239, 68, 68, 0.1)'
                      : showGhostSafe
                        ? 'rgba(16, 185, 129, 0.08)'
                        : 'var(--bg)',
          borderColor: isHitMine
            ? 'var(--danger-fg)'
            : isFlagged
              ? '#ea580c'
              : isDefused
                ? '#059669'
                : isTriggeredEvent
                  ? tileState === 'event-lucky'
                    ? '#e11d48'
                    : tileState === 'event-unlucky'
                      ? '#7e22ce'
                      : '#0284c7'
                  : isRevealed
                    ? '#d97706'
                    : showGhostMine
                      ? 'rgba(220, 38, 38, 0.35)'
                      : 'var(--line)',
          opacity: showGhostMine || showGhostSafe ? 0.65 : 1,
        }}
      >
        {isHitMine || showGhostMine ? (
          <>
            <Bomb
              className={compactTile ? 'h-3 w-3' : 'h-4 w-4'}
              style={{ color: isPenalty ? '#991b1b' : 'var(--danger-fg)' }}
            />
            {isPenalty && (
              <span
                className="absolute top-0.5 right-0.5 inline-flex items-center justify-center rounded-full p-0.5"
                style={{ background: '#991b1b', color: '#fde047' }}
              >
                <Zap className="h-2 w-2" />
              </span>
            )}
          </>
        ) : isFlagged ? (
          <Flag className={compactTile ? 'h-3 w-3' : 'h-4 w-4'} style={{ color: '#ea580c' }} />
        ) : isDefused ? (
          <Check className={compactTile ? 'h-3 w-3' : 'h-4 w-4'} style={{ color: '#059669' }} />
        ) : isTriggeredEvent && eventKind ? (
          <span className="flex flex-col items-center leading-none">
            {renderEventIcon(eventKind, compactTile)}
            {showEventTag && (
              <span className="text-[8px] font-extrabold mt-0.5">{EVENT_SHORT_TAG[lang][eventKind]}</span>
            )}
          </span>
        ) : isRevealed ? (
          <Gem className={compactTile ? 'h-3 w-3' : 'h-4 w-4'} style={{ color: '#b45309' }} />
        ) : showGhostSafe && eventKind ? (
          renderEventIcon(eventKind, true)
        ) : showGhostSafe ? (
          <Sparkles
            className={compactTile ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'}
            style={{ color: 'var(--accent)' }}
          />
        ) : (
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: isPlaying ? '#d97706' : 'var(--line)', opacity: 0.6 }}
          />
        )}
      </button>
    );
  }
);

export const GoldMinesGrid: React.FC<GoldMinesGridProps> = ({
  lang,
  state,
  displayGrid,
  totalTiles,
  onTileClick,
}) => {
  const isPlaying = state.phase === 'playing';
  const compactTile = displayGrid >= 8;
  const showEventTag = displayGrid <= 7;
  const revealedSet = new Set(state.revealedIndices);
  const mineSet = new Set(state.mineIndices);
  const penaltyMineSet = new Set(state.penaltyMineIndices);
  const flaggedSet = new Set(state.flaggedMineIndices);
  const defusedSet = new Set(state.defusedMineIndices);
  const eventMap = new Map(state.eventTiles.map((e) => [e.index, e]));
  const roundEnded =
    state.phase === 'cashed' || state.phase === 'busted' || state.phase === 'cleared';

  return (
    <div
      data-testid="mines-board"
      data-phase={state.phase}
      data-grid-size={displayGrid}
      className="grid"
      style={{
        gridTemplateColumns: `repeat(${displayGrid}, minmax(0, 1fr))`,
        gap: displayGrid >= 9 ? '3px' : displayGrid >= 6 ? '4px' : '6px',
      }}
    >
      {Array.from({ length: totalTiles }, (_, idx) => {
        const isRevealed = revealedSet.has(idx);
        const isMine = mineSet.has(idx);
        const isPenalty = penaltyMineSet.has(idx);
        const isFlagged = flaggedSet.has(idx);
        const isDefused = defusedSet.has(idx);
        const eventTile = eventMap.get(idx);
        const isHitMine = state.phase === 'busted' && state.hitMineIndex === idx;
        const showGhostMine = roundEnded && isMine && !isHitMine && !isFlagged;
        const showGhostSafe = roundEnded && !isMine && !isRevealed && !isDefused;

        const isTriggeredEvent = Boolean(isRevealed && eventTile?.triggered);
        const tileState: TileVisualState = isHitMine
          ? 'mine-hit'
          : isFlagged
            ? 'flagged'
            : isDefused
              ? 'defused'
              : isTriggeredEvent
                ? eventTile?.kind === 'super_lucky'
                  ? 'event-lucky'
                  : eventTile?.kind === 'super_unlucky'
                    ? 'event-unlucky'
                    : 'event-util'
                : isRevealed
                  ? 'safe'
                  : showGhostMine
                    ? isPenalty
                      ? 'mine-penalty-reveal'
                      : 'mine-reveal'
                    : showGhostSafe
                      ? 'safe-reveal'
                      : 'hidden';

        const canClick = isPlaying && !isRevealed && !isFlagged;

        return (
          <GoldMinesTileCell
            key={idx}
            idx={idx}
            lang={lang}
            tileState={tileState}
            canClick={canClick}
            isPlaying={isPlaying}
            compactTile={compactTile}
            showEventTag={showEventTag}
            eventKind={eventTile?.kind ?? null}
            onTileClick={onTileClick}
          />
        );
      })}
    </div>
  );
};
