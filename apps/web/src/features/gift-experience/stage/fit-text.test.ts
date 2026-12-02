import { describe, expect, it } from 'vitest';
import { fitScale, largestScale, MIN_FIT } from './fit-text';

describe('fitting a text to its place', () => {
  it('leaves alone what already fits', () => {
    expect(fitScale(100, 300, 400)).toBe(1);
    expect(fitScale(100, 400, 400)).toBe(1);
    expect(fitScale(0, 900, 400)).toBe(1);
  });

  it('shrinks by just what is needed to end at the limit', () => {
    // 200 tall, ending 50 past the limit: three quarters of its size ends on it.
    expect(fitScale(200, 450, 400)).toBeCloseTo(0.75);
    expect(fitScale(300, 460, 400)).toBeCloseTo(0.8);
  });

  it('never shrinks below what can still be read', () => {
    expect(fitScale(200, 2000, 400)).toBe(MIN_FIT);
    expect(fitScale(200, 510, 400)).toBe(MIN_FIT);
  });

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
