import type React from 'react';
import { LALY_MAIN_TAB_MIME } from '../features/browser-tools/tabDropProtocol';
import type { MainTabId } from '../types/radar';

/**
 * Populate drag transfer payload for top-bar / drawer tab reordering.
 * Including LALY_MAIN_TAB_MIME prevents GlobalTabDropShell from treating
 * bare text/plain tab drags as external URLs.
 */
export function writeNavTabDrag(e: React.DragEvent, tabId: MainTabId): void {
  e.dataTransfer.effectAllowed = 'move';
  try {
    e.dataTransfer.setData(LALY_MAIN_TAB_MIME, tabId);
    e.dataTransfer.setData('text/plain', tabId);
  } catch {
    // Ignore environments disallowing setData
  }
}

/** Resolve source tab ID from active drag ref or LALY_MAIN_TAB_MIME transfer data. */
export function readNavTabDrag(
  e: React.DragEvent,
  activeRefId: MainTabId | null,
  validator?: (id: MainTabId) => boolean
): MainTabId | null {
  if (activeRefId) return activeRefId;
  try {
    const raw = e.dataTransfer.getData(LALY_MAIN_TAB_MIME) as MainTabId;
    if (!raw) return null;
    if (validator && !validator(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

/** Ignore dragleave events bubbling from child nodes inside the drop target. */
export function isLeavingDragTarget(e: React.DragEvent): boolean {
  const related = e.relatedTarget as Node | null;
  return !(related && e.currentTarget.contains(related));
}
