import { useLayoutEffect } from 'react';

/**
 * Observes composer dock height and writes `--composer-height` onto the host
 * element so thread padding and floating controls clear the live dock height.
 */
export function useComposerHeight(dockRef, hostRef) {
  useLayoutEffect(() => {
    const dock = dockRef?.current;
    const host = hostRef?.current;
    if (!dock || !host || typeof ResizeObserver === 'undefined') return undefined;

    const update = (height) => {
      if (height > 0) {
        host.style.setProperty('--composer-height', `${Math.ceil(height)}px`);
      }
    };

    update(dock.getBoundingClientRect().height);

    const ro = new ResizeObserver(([entry]) => {
      const boxHeight =
        entry?.borderBoxSize?.[0]?.blockSize ?? dock.getBoundingClientRect().height;
      update(boxHeight);
    });
    ro.observe(dock, { box: 'border-box' });

    return () => ro.disconnect();
  }, [dockRef, hostRef]);
}
