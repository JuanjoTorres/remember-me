import { describe, expect, it } from 'vitest';
import { DEFAULT_FRAME_RATIO, frameRatio } from './frame';

describe('the proportion of a photo frame', () => {
  it('follows the photo', () => {
    expect(frameRatio({ width: 1200, height: 1600 })).toBe(0.75);
    expect(frameRatio({ width: 1000, height: 1000 })).toBe(1);
    expect(frameRatio({ width: 1600, height: 1200 })).toBeCloseTo(4 / 3, 4);
    expect(frameRatio({ width: 1100, height: 1000 })).toBe(1.1);
  });

  it('follows very tall and very wide photos too', () => {
    expect(frameRatio({ width: 1080, height: 1920 })).toBe(0.5625);
    expect(frameRatio({ width: 3000, height: 1000 })).toBe(3);
  });

  it('gives the design portrait frame to a photo whose size is not known', () => {
    expect(frameRatio(null)).toBe(DEFAULT_FRAME_RATIO);
    expect(frameRatio({ width: 0, height: 0 })).toBe(DEFAULT_FRAME_RATIO);
  });
});
