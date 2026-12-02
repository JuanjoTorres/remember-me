import { describe, expect, it } from 'vitest';
import { largestScale, MIN_FIT } from './fit-text';

describe('fitting a text to its place', () => {
  it('finds the largest scale at which a text fits, trying each one', () => {
    expect(largestScale(() => true)).toBe(1);
    // Fits from 0.8 down: the answer is just under it, not a guess from its full-size height.
    const found = largestScale((scale) => scale <= 0.8);
    expect(found).toBeLessThanOrEqual(0.8);
    expect(found).toBeGreaterThan(0.78);
    // Nothing fits: it stops at the floor.
    expect(largestScale(() => false)).toBe(MIN_FIT);
  });
});
