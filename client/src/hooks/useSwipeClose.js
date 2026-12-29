import { useRef } from 'react';

/**
 * Pointer-based swipe-to-close gesture handler for bottom sheets and left drawers.
 * Captures pointer only after exceeding the directional threshold so taps keep working.
 */
export function useSwipeClose(ref, side, onClose) {
  const gestureRef = useRef(null);
  const isLeft = side === 'left';

  const reset = () => {
    gestureRef.current = null;
    ref.current?.style.removeProperty('--drag');
    ref.current?.style.removeProperty('transition');
  };

  return {
    onPointerDown(e) {
      if (e.pointerType === 'mouse' || !e.currentTarget.contains(e.target)) return;
      gestureRef.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, d: 0, active: false };
    },
    onPointerMove(e) {
      const state = gestureRef.current;
      if (!state) return;

      const dx = e.clientX - state.x;
      const dy = e.clientY - state.y;
      const main = isLeft ? -dx : dy;
      const cross = isLeft ? dy : dx;

      if (!state.active) {
        if (Math.abs(cross) > 8 && Math.abs(cross) > Math.abs(main)) {
          gestureRef.current = null;
          return;
        }
        if (main < 10) return;
        state.active = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore environments without pointer capture support
        }
        if (ref.current) {
          ref.current.style.transition = 'none';
        }
      }

      state.d = Math.max(0, main);
      ref.current?.style.setProperty('--drag', `${isLeft ? -state.d : state.d}px`);
    },
    onPointerUp(e) {
      const state = gestureRef.current;
      const elapsed = Math.max(1, e.timeStamp - (state?.t || 0));
      if (state?.active && (state.d > 80 || state.d / elapsed > 0.5)) {
        onClose?.();
      }
      reset();
    },
    onPointerCancel: reset,
  };
}
