'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Tracks the natural (unconstrained) height of the element behind `ref` and
 * returns the largest value seen since the last real viewport-height change,
 * as a `minHeight` floor to apply back onto the element.
 *
 * This stops a flex sibling that grows later (e.g. PageFooter's delayed CTA
 * row) from shrinking this element via flexbox — the floor holds at whatever
 * height it already had — while still letting it shrink freely when the
 * viewport itself gets shorter (tracked via `window.innerHeight`, since that's
 * the one legitimate reason this element's natural height should ever drop).
 */
export function useMinHeightFloor<T extends HTMLElement>(
  ref: RefObject<T | null>,
): number | undefined {
  const [minHeight, setMinHeight] = useState<number | undefined>(undefined);
  const maxSeenRef = useRef(0);
  const viewportHeightRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const vh = window.innerHeight;
      if (vh !== viewportHeightRef.current) {
        // Real viewport resize — drop the floor and remeasure next frame,
        // once the browser has applied the now-cleared min-height.
        viewportHeightRef.current = vh;
        maxSeenRef.current = 0;
        setMinHeight(undefined);
        requestAnimationFrame(() => {
          const height = el.getBoundingClientRect().height;
          maxSeenRef.current = height;
          setMinHeight(height);
        });
        return;
      }

      const height = el.getBoundingClientRect().height;
      if (height > maxSeenRef.current) {
        maxSeenRef.current = height;
        setMinHeight(height);
      }
    };

    measure();
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    return () => ro?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  return minHeight;
}
