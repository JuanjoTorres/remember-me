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
 * Before the first measurement the stage is laid out at its designed size and `measured` is
 * false: the caller keeps it out of sight, so that it is never seen at the wrong scale (the HTML
 * the server sends cannot know the size of the screen). Where the browser cannot observe sizes the
 * designed size is all there is, and it counts as measured.
 */
export function useStageLayout(
  frameRef: RefObject<HTMLElement | null>,
): StageLayout & { measured: boolean } {
  const [layout, setLayout] = useState(DESIGNED_LAYOUT);
  const [measured, setMeasured] = useState(false);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') {
      setMeasured(true);
      return;
    }
    const measure = () => {
      const next = stageLayout({ width: frame.clientWidth, height: frame.clientHeight });
      setLayout((current) => (same(current, next) ? current : next));
      setMeasured(true);
    };
    // Measured here, before the browser paints, and again whenever the frame changes size.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frameRef]);

  return { ...layout, measured };
}
