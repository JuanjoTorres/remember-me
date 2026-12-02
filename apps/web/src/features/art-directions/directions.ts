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
  /**
   * Its main colours, for showing the direction where its stylesheets are not loaded (the picker of
   * the editor). The same values as `--k-bg`, `--k-text`, `--k-accent` and `--k-secondary` in
   * `shared/tokens.css`; `directions.test.ts` checks they match.
   */
  swatch: { bg: string; text: string; accent: string; secondary: string };
}

export const DIRECTION_STAGE: Readonly<Record<ArtDirection, DirectionStage>> = {
  PAPER_CUT: {
    theme: 'paper-cut',
    stageClass: 'th-a',
    timings: { visibleAfterMs: 2400, exitMs: 450 },
    swatch: { bg: '#eeddc1', text: '#1d1326', accent: '#77353d', secondary: '#35594a' },
  },
  WINTER_NOTEBOOK: {
    theme: 'winter-notebook',
    stageClass: 'th-b',
    timings: { visibleAfterMs: 3000, exitMs: 550 },
    swatch: { bg: '#fbf6ef', text: '#1d1326', accent: '#a62b36', secondary: '#214e38' },
  },
  MIDNIGHT_POST: {
    theme: 'midnight-post',
    stageClass: 'th-c',
    timings: { visibleAfterMs: 3200, exitMs: 900 },
    swatch: { bg: '#192e28', text: '#e6d9c4', accent: '#bca16b', secondary: '#2c4a40' },
  },
};
