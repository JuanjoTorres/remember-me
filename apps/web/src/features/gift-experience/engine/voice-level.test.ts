import { VOICE_CURVE_LEVEL_MAX } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import { curveDuration, LEVEL_MAX, levelAt } from './voice-level';

describe('reading a voice curve', () => {
  const curve = { rate: 4, levels: '0z9h' };

  it('uses the scale of the contract', () => {
    expect(LEVEL_MAX).toBe(VOICE_CURVE_LEVEL_MAX);
  });

  it('gives the level of the stretch the playback is in', () => {
    expect(levelAt(curve, 0)).toBe(0);
    expect(levelAt(curve, 0.24)).toBe(0);
    expect(levelAt(curve, 0.25)).toBe(1);
    expect(levelAt(curve, 0.5)).toBeCloseTo(9 / 35);
    expect(levelAt(curve, 0.99)).toBeCloseTo(17 / 35);
    expect(curveDuration(curve)).toBe(1);
  });

  it('is silent before the start, after the end and without a curve', () => {
    expect(levelAt(curve, 1)).toBe(0);
    expect(levelAt(curve, 60)).toBe(0);
    expect(levelAt(curve, -1)).toBe(0);
    expect(levelAt(curve, Number.NaN)).toBe(0);
    expect(levelAt(null, 0.5)).toBe(0);
    expect(levelAt({ rate: 4, levels: '?' }, 0)).toBe(0);
  });
});
