'use client';

import { useEffect, useState, type RefObject, type DependencyList } from 'react';

export interface ScrollThumbState {
  /** false when content doesn't overflow — don't render a thumb at all. */
  visible: boolean;
  /** px offset within the track. */
  top: number;
  /** px thumb height. */
  height: number;
}

const MIN_THUMB_PX = 24;

/**
 * Tracks scrollTop/scrollHeight/clientHeight of the element behind `ref` and
 * returns geometry for a custom scrollbar thumb. Render the thumb as an
 * absolutely-positioned sibling of the scrollable element (not a descendant),
 * so it doesn't get scrolled/clipped along with the content.
 *
 * Native ::-webkit-scrollbar/scrollbar-color styling can't reliably control
 * when a browser's overlay scrollbar shows itself — that's decided by the
 * browser's own auto-hide animation regardless of CSS. A plain positioned
 * div with group-hover opacity sidesteps that entirely.
 *
 * `deps` forces re-measurement when content that can change scrollHeight
 * swaps in without the element's own box size changing (e.g. a different
 * scene, a different feature list) — ResizeObserver alone only reliably
 * catches box-size changes on `ref.current` itself.
 */
export function useScrollThumb<T extends HTMLElement>(
  ref: RefObject<T | null>,
  deps: DependencyList = [],
): ScrollThumbState {
  const [state, setState] = useState<ScrollThumbState>({ visible: false, top: 0, height: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      if (scrollHeight <= clientHeight + 1) {
        setState((s) => (s.visible ? { visible: false, top: 0, height: 0 } : s));
        return;
      }
      const height = Math.max((clientHeight / scrollHeight) * clientHeight, MIN_THUMB_PX);
      const maxTop = clientHeight - height;
      const scrollable = scrollHeight - clientHeight;
      setState({ visible: true, top: scrollable > 0 ? (scrollTop / scrollable) * maxTop : 0, height });
    };

    update();
    el.addEventListener('scroll', update, { passive: true });

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, ...deps]);

  return state;
}
