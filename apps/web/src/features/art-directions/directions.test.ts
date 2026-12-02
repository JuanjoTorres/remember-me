// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ArtDirectionSchema } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import { DIRECTION_STAGE } from './directions';

const tokens = readFileSync(path.join(import.meta.dirname, 'shared', 'tokens.css'), 'utf8');

function token(theme: string, name: string): string {
  const start = tokens.indexOf(`[data-kardoo-theme='${theme}']`);
  expect(start, theme).toBeGreaterThan(-1);
  const block = tokens.slice(start, tokens.indexOf('\n}', start));
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
  expect(value, `${theme} ${name}`).toBeDefined();
  return value ?? '';
}
const milliseconds = (seconds: string) => Math.round(Number.parseFloat(seconds) * 1000);

describe('art directions on the stage', () => {
  it('covers every art direction of the contract, each with its own theme and class', () => {
    expect(Object.keys(DIRECTION_STAGE).sort()).toEqual([...ArtDirectionSchema.options].sort());
    const stages = Object.values(DIRECTION_STAGE);
    expect(new Set(stages.map((stage) => stage.theme)).size).toBe(stages.length);
    expect(new Set(stages.map((stage) => stage.stageClass)).size).toBe(stages.length);
  });

  it.each(Object.values(DIRECTION_STAGE))(
    'times the phases of $theme with the durations of its tokens',
    ({ theme, timings }) => {
      expect(token(theme, '--k-visible-after')).toMatch(/^[\d.]+s$/);
      expect(timings.visibleAfterMs).toBe(milliseconds(token(theme, '--k-visible-after')));
      expect(timings.exitMs).toBe(milliseconds(token(theme, '--k-exit-duration')));
    },
  );

  it.each(Object.values(DIRECTION_STAGE))(
    'shows $theme outside the stage with the colours of its tokens',
    ({ theme, swatch }) => {
      expect(swatch).toEqual({
        bg: token(theme, '--k-bg'),
        text: token(theme, '--k-text'),
        accent: token(theme, '--k-accent'),
        secondary: token(theme, '--k-secondary'),
      });
    },
  );
});
