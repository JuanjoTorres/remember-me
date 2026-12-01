/**
 * How the 390 × 844 stage of the Design System is fitted into the space a device gives it
 * (owner decision D5, 2026-12-01): one uniform scale, in three bands.
 *
 * - `standard`: ordinary phones. The whole stage is scaled to fit; nothing else changes.
 * - `compact`: short or narrow screens. Scaling to fit would make the text too small, so the scale
 *   stops at its minimum and the stage loses height or width instead; compositions adapt to the
 *   smaller stage through the size this module reports, and keep the message readable with
 *   `minMessageSize`.
 * - `large`: tablets and desktops. The stage grows up to a maximum and stays centred; the art
 *   direction's background fills the rest.
 */
export const STAGE_WIDTH = 390;
export const STAGE_HEIGHT = 844;
export const MIN_SCALE = 0.85;
export const STANDARD_MAX_SCALE = 1.15;
export const MAX_SCALE = 1.25;
/** A message is never drawn smaller than this, in real pixels. */
export const MIN_MESSAGE_PX = 15;

export type StageBand = 'compact' | 'standard' | 'large';

export interface StageLayout {
  band: StageBand;
  /** Factor applied to the stage with a transform. */
  scale: number;
  /** Size of the stage before scaling, in the pixels the compositions are designed in. */
  width: number;
  height: number;
  /** Smallest font size, in stage pixels, that still measures `MIN_MESSAGE_PX` on screen. */
  minMessageSize: number;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** The layout before the space is known: the stage at its designed size. */
export const DESIGNED_LAYOUT: StageLayout = {
  band: 'standard',
  scale: 1,
  width: STAGE_WIDTH,
  height: STAGE_HEIGHT,
  minMessageSize: MIN_MESSAGE_PX,
};

export function stageLayout(available: { width: number; height: number }): StageLayout {
  const { width, height } = available;
  if (!(width > 0) || !(height > 0)) return DESIGNED_LAYOUT;

  const fit = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
  if (fit >= MIN_SCALE) {
    const scale = round(Math.min(fit, MAX_SCALE));
    return {
      band: fit > STANDARD_MAX_SCALE ? 'large' : 'standard',
      scale,
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT,
      minMessageSize: round(MIN_MESSAGE_PX / scale),
    };
  }

  // Too small to fit whole: the scale stops at its minimum and the stage gives up what is left.
  const scale = MIN_SCALE;
  return {
    band: 'compact',
    scale,
    width: Math.min(STAGE_WIDTH, Math.floor(width / scale)),
    height: Math.min(STAGE_HEIGHT, Math.floor(height / scale)),
    minMessageSize: round(MIN_MESSAGE_PX / scale),
  };
}
