import { describe, expect, it } from 'vitest';
import { clock, smooth, VOICE_SMOOTHING } from './useVoice';

describe('voice signals', () => {
  it('follow the level at three speeds, as the motion system sets them', () => {
    expect(VOICE_SMOOTHING).toEqual([0.42, 0.14, 0.055]);
    const [quick, medium, slow] = smooth([0, 0, 0], 1);
    expect(quick).toBeCloseTo(0.42);
    expect(medium).toBeCloseTo(0.14);
    expect(slow).toBeCloseTo(0.055);
    // They close in on a steady level and fall back when the voice stops.
    let signals: [number, number, number] = [0, 0, 0];
    for (let frame = 0; frame < 200; frame += 1) signals = smooth(signals, 0.8);
    for (const signal of signals) expect(signal).toBeCloseTo(0.8, 2);
    const falling = smooth(signals, 0);
    expect(falling[0]).toBeLessThan(falling[1]);
    expect(falling[1]).toBeLessThan(falling[2]);
  });

  it('writes a time as minutes and seconds', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(7.9)).toBe('0:07');
    expect(clock(72)).toBe('1:12');
    expect(clock(-3)).toBe('0:00');
  });
});
