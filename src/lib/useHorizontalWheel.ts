import { useEffect, type RefObject } from 'react';

/**
 * Translates vertical mouse-wheel deltas into horizontal scroll when a strip
 * overflows horizontally, using a non-passive native listener so preventDefault works.
 */
export function useHorizontalWheel(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean = true
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta === 0) return;
      e.preventDefault();
      el.scrollLeft += delta;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [ref, enabled]);
}
