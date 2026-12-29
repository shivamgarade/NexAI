import { useEffect } from 'react';

/**
 * Tracks window.visualViewport for older iOS Safari versions that ignore
 * `interactive-widget=resizes-content`. Does nothing when the browser already
 * resizes the layout viewport, avoiding double offsets.
 */
export function useVisualViewport() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return undefined;

    const vv = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;

    const apply = () => {
      frame = 0;
      if (vv.scale > 1.01) return;
      const hidden = root.clientHeight - vv.height;
      if (hidden > 120) {
        root.style.setProperty('--app-height', `${Math.round(vv.height)}px`);
        root.style.setProperty('--app-top', `${Math.round(vv.offsetTop)}px`);
      } else {
        root.style.removeProperty('--app-height');
        root.style.removeProperty('--app-top');
      }
    };

    const schedule = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(apply);
      }
    };

    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      root.style.removeProperty('--app-height');
      root.style.removeProperty('--app-top');
    };
  }, []);
}
