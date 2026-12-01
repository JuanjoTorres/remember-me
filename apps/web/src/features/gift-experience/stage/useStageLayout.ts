'use client';

import { type RefObject, useLayoutEffect, useState } from 'react';
import { DESIGNED_LAYOUT, type StageLayout, stageLayout } from './layout';

const same = (a: StageLayout, b: StageLayout) =>
  a.band === b.band && a.scale === b.scale && a.width === b.width && a.height === b.height;

/**
 * The layout of the stage for the space its frame has, kept up to date when the frame is resized
 * (rotation, browser bars, the editor's preview). The frame is measured, not the window, so safe
 * areas and anything drawn around the stage are already left out.
 *
 * Before the first measurement, and where the browser cannot observe sizes, the stage is laid out
 * at its designed size.
 */
export function useStageLayout(frameRef: RefObject<HTMLElement | null>): StageLayout {
  const [layout, setLayout] = useState(DESIGNED_LAYOUT);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    // The observer reports the size once as soon as it starts observing.
    const observer = new ResizeObserver(() => {
      const next = stageLayout({ width: frame.clientWidth, height: frame.clientHeight });
      setLayout((current) => (same(current, next) ? current : next));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frameRef]);

  return layout;
}
