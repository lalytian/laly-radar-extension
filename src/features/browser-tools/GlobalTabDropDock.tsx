import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, FolderArchive, Snowflake } from 'lucide-react';
import type { Lang, MainTabId } from '../../types/radar';
import {
  checkBookmarkPermissions,
  fetchBookmarksTree,
} from '../browser-bookmarks/bookmarksApi';
import {
  createBookmarksFromDrop,
  pickDefaultBookmarkFolderId,
} from '../browser-bookmarks/bookmarksDropOps';
import { executeFreezerDrop } from '../tab-freezer/freezerDropOps';
import { queryFreezerSnapshot } from '../tab-freezer/freezerApi';
import { stashDroppedItems } from '../tab-stash/stashApi';
import { loadTabStashPrefs, saveTabStashPrefs } from '../tab-stash/storage';
import type { StashActionMode } from '../tab-stash/types';
import { useAppStore } from '../../store/useAppStore';
import { hasTabsPermission } from './permissions';
import { loadTabFreezerPrefs } from './protection';
import {
  clearActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
} from './tabDropProtocol';

type DropSlotId = 'tab-stash' | 'tab-freezer' | 'bookmarks';

const DROP_SLOT_ORDER: DropSlotId[] = ['tab-stash', 'tab-freezer', 'bookmarks'];

interface DockCopy {
  stash: string;
  freezer: string;
  bookmarks: string;
  hibernateShort: string;
  closeShort: string;
  stashDone: (added: number, dup: number, hibernated: number) => string;
  freezerDone: (frozen: number, protectedCount: number, unmatched: number) => string;
  bookmarksDone: (created: number) => string;
  needTabsPerm: string;
  needBookmarksPerm: string;
  dropEmpty: string;
  dropFailed: string;
}

const DOCK_COPY: Record<Lang, DockCopy> = {
  zh: {
    stash: '标签收纳',
    freezer: '内存冻结',
    bookmarks: '浏览器书签',
    hibernateShort: '❄️ 保态休眠: 开',
    closeShort: '保态休眠: 关',
    stashDone: (added, dup, hibernated) => {
      if (added === 0 && dup > 0) return `收纳跳过 ${dup} 个重复链接`;
      return hibernated > 0
        ? `已保态休眠收纳 ${added} 个标签（组已折叠并释放内存）`
        : `已收纳 ${added} 个标签到新分组`;
    },
    freezerDone: (frozen, protectedCount, unmatched) => {
      if (frozen > 0) return `已冻结 ${frozen} 个标签页`;
      if (protectedCount > 0) return `跳过 ${protectedCount} 个受保护或已冻结标签`;
      return unmatched > 0 ? '未在打开标签中匹配到可冻结页面' : '暂无可冻结标签';
    },
    bookmarksDone: (created) => `已保存 ${created} 个网页到 Chrome 书签`,
    needTabsPerm: '请先在标签模块中授予“标签页”权限',
    needBookmarksPerm: '请先在书签模块中授予“书签”权限',
    dropEmpty: '未识别到可处理的 http(s) 网页链接',
    dropFailed: '拖放处理失败，请重试',
  },
  en: {
    stash: 'Tab Stash',
    freezer: 'Tab Freezer',
    bookmarks: 'Bookmarks',
    hibernateShort: '❄️ Keep: On',
    closeShort: 'Keep: Off',
    stashDone: (added, dup, hibernated) => {
      if (added === 0 && dup > 0) return `Skipped ${dup} duplicate URL(s)`;
      return hibernated > 0
        ? `Hibernated & stashed ${added} tab(s)`
        : `Stashed ${added} tab(s) into a new group`;
    },
    freezerDone: (frozen, protectedCount, unmatched) => {
      if (frozen > 0) return `Froze ${frozen} tab(s)`;
      if (protectedCount > 0) return `Skipped ${protectedCount} protected/frozen tab(s)`;
      return unmatched > 0 ? 'No open tab matched dropped link' : 'No freezable tab matched';
    },
    bookmarksDone: (created) => `Saved ${created} bookmark${created === 1 ? '' : 's'}`,
    needTabsPerm: 'Grant tabs permission first in Tab Freezer / Stash.',
    needBookmarksPerm: 'Grant bookmarks permission first in Bookmarks.',
    dropEmpty: 'No valid http(s) links found in drop.',
    dropFailed: 'Drop action failed. Please retry.',
  },
};

export interface GlobalTabDropShellProps {
  lang: Lang;
  enabledTabs: MainTabId[];
  activeTab: MainTabId;
  activeDynamicTabId?: string | null;
  onSelectTab: (tab: MainTabId) => void;
  children: React.ReactNode;
}

export const GlobalTabDropShell: React.FC<GlobalTabDropShellProps> = ({
  lang,
  enabledTabs,
  onSelectTab,
  children,
}) => {
  const copy = DOCK_COPY[lang];
  const visibleSlots = useMemo(
    () => DROP_SLOT_ORDER.filter((slot) => enabledTabs.includes(slot)),
    [enabledTabs]
  );

  const [dockVisible, setDockVisible] = useState(false);
  const [hoveredSlot, setHoveredSlot] = useState<DropSlotId | null>(null);
  const [stashMode, setStashMode] = useState<StashActionMode>('hibernate');
  const toast = useAppStore((s) => s.globalToast);
  const setGlobalToast = useAppStore((s) => s.setGlobalToast);

  const dockVisibleRef = useRef(false);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dropCleanupTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string) => {
      setGlobalToast(message);
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        toastTimerRef.current = null;
        setGlobalToast('');
      }, 3200);
    },
    [setGlobalToast]
  );

  const hideDock = useCallback(() => {
    if (dropCleanupTimerRef.current !== null) {
      window.clearTimeout(dropCleanupTimerRef.current);
      dropCleanupTimerRef.current = null;
    }
    dockVisibleRef.current = false;
    setDockVisible(false);
    setHoveredSlot(null);
  }, []);

  useEffect(() => {
    dockVisibleRef.current = dockVisible;
    if (!dockVisible) return;
    void loadTabStashPrefs()
      .then((p) => setStashMode(p.stashMode))
      .catch(() => {});
  }, [dockVisible]);

  useEffect(() => {
    const finishDrag = () => {
      hideDock();
      clearActiveInternalDrag();
    };
    const onWindowDropCapture = () => {
      if (dropCleanupTimerRef.current !== null) {
        window.clearTimeout(dropCleanupTimerRef.current);
      }
      // Run after synchronous child onDrop handlers read readTabDropPayload(e)
      dropCleanupTimerRef.current = window.setTimeout(() => {
        dropCleanupTimerRef.current = null;
        finishDrag();
      }, 0);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dockVisibleRef.current) finishDrag();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dockVisibleRef.current || e.buttons !== 0) return;
      const target = e.target as Node | null;
      if (dockRef.current && target && dockRef.current.contains(target)) return;
      finishDrag();
    };

    window.addEventListener('drop', onWindowDropCapture, true);
    window.addEventListener('dragend', finishDrag, true);
    window.addEventListener('blur', finishDrag);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove, true);
    return () => {
      window.removeEventListener('drop', onWindowDropCapture, true);
      window.removeEventListener('dragend', finishDrag, true);
      window.removeEventListener('blur', finishDrag);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointermove', onPointerMove, true);
      if (dropCleanupTimerRef.current !== null) window.clearTimeout(dropCleanupTimerRef.current);
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, [hideDock]);

  const handleToggleDockStashMode = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next: StashActionMode = stashMode === 'hibernate' ? 'close' : 'hibernate';
    setStashMode(next);
    try {
      await saveTabStashPrefs({ stashMode: next });
    } catch {
      // Best-effort preference persistence
    }
  };

  const handleDropToSlot = async (slot: DropSlotId, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    hideDock();

    const payload = readTabDropPayload(e);
    clearActiveInternalDrag();
    if (!payload || payload.items.length === 0) {
      showToast(copy.dropEmpty);
      return;
    }

    try {
      if (slot === 'tab-stash') {
        const latestPrefs = await loadTabStashPrefs();
        const res = await stashDroppedItems(payload.items, { stashMode: latestPrefs.stashMode });
        showToast(
          res.ok || res.skippedDuplicateCount > 0
            ? copy.stashDone(res.addedCount, res.skippedDuplicateCount, res.hibernatedCount)
            : copy.dropEmpty
        );
        return;
      }

      if (slot === 'tab-freezer') {
        const granted = await hasTabsPermission();
        if (!granted) {
          onSelectTab('tab-freezer');
          showToast(copy.needTabsPerm);
          return;
        }
        const prefs = await loadTabFreezerPrefs();
        const snapshot = await queryFreezerSnapshot(prefs, undefined, 'current');
        const res = await executeFreezerDrop(payload, snapshot, prefs);
        showToast(copy.freezerDone(res.frozen, res.skippedProtected, res.unmatched));
        return;
      }

      const bmPerm = await checkBookmarkPermissions();
      if (!bmPerm.bookmarks) {
        onSelectTab('bookmarks');
        showToast(copy.needBookmarksPerm);
        return;
      }
      const tree = await fetchBookmarksTree();
      const targetFolderId = pickDefaultBookmarkFolderId(tree, null) ?? '1';
      const res = await createBookmarksFromDrop(payload, { parentId: targetFolderId });
      showToast(res.created > 0 ? copy.bookmarksDone(res.created) : copy.dropFailed);
    } catch {
      showToast(copy.dropFailed);
    }
  };

  const handleShellDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (visibleSlots.length === 0 || !hasTabOrUrlDragTypes(e)) return;
    if (!dockVisibleRef.current) {
      dockVisibleRef.current = true;
      setDockVisible(true);
    }
  };

  const handleShellDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (visibleSlots.length === 0 || !hasTabOrUrlDragTypes(e)) return;
    if (!dockVisibleRef.current) {
      dockVisibleRef.current = true;
      setDockVisible(true);
    }
  };

  const handleShellDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    const related = e.relatedTarget as Node | null;
    if (related === null || !e.currentTarget.contains(related)) {
      hideDock();
    }
  };

  const slotIcons: Record<DropSlotId, React.ReactNode> = {
    'tab-stash': <FolderArchive className="h-3.5 w-3.5 shrink-0" />,
    'tab-freezer': <Snowflake className="h-3.5 w-3.5 shrink-0" />,
    bookmarks: <Bookmark className="h-3.5 w-3.5 shrink-0" />,
  };

  const slotLabels: Record<DropSlotId, string> = {
    'tab-stash': copy.stash,
    'tab-freezer': copy.freezer,
    bookmarks: copy.bookmarks,
  };

  return (
    <div
      data-testid="global-drop-shell"
      onDragEnter={handleShellDragEnter}
      onDragOver={handleShellDragOver}
      onDragLeave={handleShellDragLeave}
      onDrop={hideDock}
      className="relative flex flex-1 min-h-0 flex-col overflow-hidden"
    >
      {children}

      {dockVisible && visibleSlots.length > 0 && (
        <div
          ref={dockRef}
          data-testid="global-drop-dock"
          className="pointer-events-none absolute inset-x-2 bottom-2 z-50 flex justify-center"
        >
          <div
            className="pointer-events-auto flex w-full max-w-[440px] items-stretch gap-1.5 rounded-xl border p-1.5 shadow-lg backdrop-blur"
            style={{ background: 'var(--paper)', borderColor: 'var(--accent)' }}
          >
            {visibleSlots.map((slot) => {
              const isOver = hoveredSlot === slot;
              return (
                <div
                  key={slot}
                  data-testid={`global-drop-slot-${slot}`}
                  onDragOver={(e) => {
                    if (!hasTabOrUrlDragTypes(e)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                    if (hoveredSlot !== slot) setHoveredSlot(slot);
                  }}
                  onDragLeave={(e) => {
                    const related = e.relatedTarget as Node | null;
                    if (related && e.currentTarget.contains(related)) return;
                    if (hoveredSlot === slot) setHoveredSlot(null);
                  }}
                  onDrop={(e) => void handleDropToSlot(slot, e)}
                  className={`flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed px-2 py-1.5 text-center transition-colors ${
                    isOver ? 'ring-2 ring-[var(--accent)]' : ''
                  }`}
                  style={{
                    background: isOver ? 'var(--soft)' : 'var(--bg)',
                    borderColor: isOver ? 'var(--accent)' : 'var(--line)',
                    color: isOver ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold truncate max-w-full">
                    {slotIcons[slot]}
                    <span className="truncate">{slotLabels[slot]}</span>
                  </div>
                  {slot === 'tab-stash' && (
                    <button
                      type="button"
                      data-testid="global-drop-stash-mode-toggle"
                      onClick={(e) => void handleToggleDockStashMode(e)}
                      className="rounded px-1.5 py-0.2 text-[9.5px] font-semibold cursor-pointer border"
                      style={{
                        background: stashMode === 'hibernate' ? 'var(--accent)' : 'var(--paper)',
                        borderColor: stashMode === 'hibernate' ? 'var(--accent)' : 'var(--line)',
                        color: stashMode === 'hibernate' ? '#fffefa' : 'var(--muted)',
                      }}
                    >
                      {stashMode === 'hibernate' ? copy.hibernateShort : copy.closeShort}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {toast && !dockVisible && (
        <div
          data-testid="global-drop-toast"
          className="pointer-events-none absolute inset-x-3 bottom-2 z-50 flex justify-center"
        >
          <div
            className="pointer-events-auto rounded-lg border px-3 py-1.5 text-[11px] font-semibold shadow-md"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            {toast}
          </div>
        </div>
      )}
    </div>
  );
};
