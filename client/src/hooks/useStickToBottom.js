import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Sticks a scroll container to the bottom while streaming tokens, releasing
 * cleanly as soon as the user scrolls upward or touches the scroll area.
 */
export function useStickToBottom(scrollRef, contentRef) {
  const stickRef = useRef(true);
  const [isAway, setIsAway] = useState(false);

  useEffect(() => {
    const el = scrollRef?.current;
    const content = contentRef?.current;
    if (!el) return undefined;

    let lastScrollTop = el.scrollTop;
    let touching = false;

    const follow = () => {
      if (stickRef.current && !touching) {
        el.scrollTop = el.scrollHeight;
      }
    };

    const onScroll = () => {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (el.scrollTop < lastScrollTop && gap > 4) {
        stickRef.current = false;
      } else if (gap < 48) {
        stickRef.current = true;
      }
      lastScrollTop = el.scrollTop;
      const nextAway = gap >= 48;
      setIsAway((prev) => (prev !== nextAway ? nextAway : prev));
    };

    const onTouchStart = () => {
      touching = true;
    };
    const onTouchEnd = () => {
      touching = false;
      follow();
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(follow) : null;
    if (ro) {
      if (content) ro.observe(content);
      ro.observe(el);
    }

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      ro?.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [scrollRef, contentRef]);

  const jumpToBottom = useCallback(() => {
    stickRef.current = true;
    const el = scrollRef?.current;
    if (!el) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [scrollRef]);

  const pinToBottom = useCallback(() => {
    stickRef.current = true;
    const el = scrollRef?.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [scrollRef]);

  return { isAway, jumpToBottom, pinToBottom, stickRef };
}
