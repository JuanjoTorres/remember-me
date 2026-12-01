import type { VoiceCurve } from '@remember-me/shared-types';

/**
 * Reads the loudness of a voice note at a moment of its playback from the curve the editor
 * measured. The value is the `level` of the motion system (0 to 1), ready to be smoothed.
 *
 * The largest digit is written here and not imported: the recipient page takes only types from
 * the shared contracts. `voice-level.test.ts` checks it against the contract.
 */
export const LEVEL_MAX = 35;

export function levelAt(curve: VoiceCurve | null, seconds: number): number {
  if (!curve || !(seconds >= 0)) return 0;
  const digit = curve.levels[Math.floor(seconds * curve.rate)];
  if (digit === undefined) return 0;
  const value = Number.parseInt(digit, 36);
  return Number.isNaN(value) ? 0 : Math.min(1, value / LEVEL_MAX);
}

/** Length in seconds of the recording the curve was measured from, to the nearest level. */
export function curveDuration(curve: VoiceCurve): number {
  return curve.levels.length / curve.rate;
}
