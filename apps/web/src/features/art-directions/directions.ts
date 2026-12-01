import type { ArtDirection } from '@remember-me/shared-types';

/**
 * What the stage needs to know about each art direction before any of its components load: the
 * names the stylesheets know it by, and how long its entrances and exits take.
 */
export interface DirectionStage {
  /** Value of `data-kardoo-theme`, which selects the tokens. */
  theme: 'paper-cut' | 'winter-notebook' | 'midnight-post';
  /** Class the prototype stylesheets expect on the stage. */
  stageClass: 'th-a' | 'th-b' | 'th-c';
  /**
   * The same values as `--k-visible-after` and `--k-exit-duration` in `shared/tokens.css`:
   * JavaScript needs them to time the phases. `directions.test.ts` checks they match.
   */
  timings: { visibleAfterMs: number; exitMs: number };
}

export const DIRECTION_STAGE: Readonly<Record<ArtDirection, DirectionStage>> = {
  PAPER_CUT: {
    theme: 'paper-cut',
    stageClass: 'th-a',
    timings: { visibleAfterMs: 2400, exitMs: 450 },
  },
  WINTER_NOTEBOOK: {
    theme: 'winter-notebook',
    stageClass: 'th-b',
    timings: { visibleAfterMs: 3000, exitMs: 550 },
  },
  MIDNIGHT_POST: {
    theme: 'midnight-post',
    stageClass: 'th-c',
    timings: { visibleAfterMs: 3200, exitMs: 900 },
  },
};
