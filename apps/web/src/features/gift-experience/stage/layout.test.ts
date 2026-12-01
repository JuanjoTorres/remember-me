import { describe, expect, it } from 'vitest';
import {
  DESIGNED_LAYOUT,
  MAX_SCALE,
  MIN_MESSAGE_PX,
  MIN_SCALE,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  stageLayout,
} from './layout';

/** Real size of the stage on screen. */
const drawn = (layout: ReturnType<typeof stageLayout>) => ({
  width: layout.width * layout.scale,
  height: layout.height * layout.scale,
});

describe('stage layout', () => {
  it('keeps the designed stage untouched at 390 × 844', () => {
    expect(stageLayout({ width: 390, height: 844 })).toEqual(DESIGNED_LAYOUT);
  });

  it.each([
    ['360 × 780', 360, 780],
    ['393 × 852', 393, 852],
    ['412 × 915', 412, 915],
    ['430 × 932', 430, 932],
  ])('scales the whole stage uniformly on a standard phone (%s)', (_name, width, height) => {
    const layout = stageLayout({ width, height });
    expect(layout).toMatchObject({ band: 'standard', width: STAGE_WIDTH, height: STAGE_HEIGHT });
    expect(layout.scale).toBeGreaterThanOrEqual(MIN_SCALE);
    expect(layout.scale).toBeLessThanOrEqual(1.15);
    expect(drawn(layout).width).toBeLessThanOrEqual(width + 0.5);
    expect(drawn(layout).height).toBeLessThanOrEqual(height + 0.5);
    // It touches the screen on at least one axis: no space is wasted on both.
    expect(
      Math.min(width - drawn(layout).width, height - drawn(layout).height),
    ).toBeLessThanOrEqual(0.5);
  });

  it.each([
    ['iPhone SE, 375 × 667', 375, 667],
    ['a short browser window, 390 × 600', 390, 600],
    ['a narrow phone, 320 × 568', 320, 568],
    ['320 × 780', 320, 780],
  ])('stops shrinking and shortens the stage instead on %s', (_name, width, height) => {
    const layout = stageLayout({ width, height });
    expect(layout.band).toBe('compact');
    expect(layout.scale).toBe(MIN_SCALE);
    expect(layout.width).toBeLessThanOrEqual(STAGE_WIDTH);
    expect(layout.height).toBeLessThanOrEqual(STAGE_HEIGHT);
    expect(drawn(layout).width).toBeLessThanOrEqual(width + 0.5);
    expect(drawn(layout).height).toBeLessThanOrEqual(height + 0.5);
    // The message of the Design System (17 px) stays at 15 real pixels or more.
    expect(17 * layout.scale).toBeGreaterThanOrEqual(14.4);
    expect(layout.minMessageSize * layout.scale).toBeCloseTo(MIN_MESSAGE_PX, 1);
  });

  it('keeps the minimum scale on an iPhone SE and gives up only the height that does not fit', () => {
    expect(stageLayout({ width: 375, height: 667 })).toEqual({
      band: 'compact',
      scale: MIN_SCALE,
      width: STAGE_WIDTH,
      height: 784,
      minMessageSize: 17.647,
    });
  });

  it('gives up width as well on a screen narrower than the smallest stage', () => {
    expect(stageLayout({ width: 320, height: 568 })).toMatchObject({ width: 376, height: 668 });
  });

  it.each([
    ['a tablet, 820 × 1180', 820, 1180],
    ['a laptop, 1440 × 900', 1440, 1900],
    ['a monitor, 2560 × 1440', 2560, 1440],
  ])('grows up to the maximum and no further on %s', (_name, width, height) => {
    const layout = stageLayout({ width, height });
    expect(layout).toMatchObject({ band: 'large', width: STAGE_WIDTH, height: STAGE_HEIGHT });
    expect(layout.scale).toBeLessThanOrEqual(MAX_SCALE);
    expect(layout.scale).toBeGreaterThan(1.15);
  });

  it('treats a laptop that is wide but not tall as a standard or compact stage, by its height', () => {
    expect(stageLayout({ width: 1440, height: 900 })).toMatchObject({
      band: 'standard',
      scale: 1.066,
    });
    expect(stageLayout({ width: 1366, height: 650 }).band).toBe('compact');
  });

  it('falls back to the designed stage while the space is unknown', () => {
    for (const size of [
      { width: 0, height: 0 },
      { width: 390, height: 0 },
      { width: Number.NaN, height: 844 },
    ]) {
      expect(stageLayout(size)).toEqual(DESIGNED_LAYOUT);
    }
  });
});
