import { VOICE_CURVE_MAX_LEVELS, VOICE_CURVE_MAX_RATE } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import {
  curveOfSamples,
  curveRate,
  decoderFailed,
  encodeLevels,
  levelsOf,
  measureVoice,
} from './voice-curve.js';

describe('voice curve', () => {
  it('uses the highest rate whose curve fits the recording', () => {
    expect(curveRate(10)).toBe(VOICE_CURVE_MAX_RATE);
    expect(curveRate(300)).toBe(VOICE_CURVE_MAX_RATE);
    expect(curveRate(600)).toBe(10);
    expect(curveRate(100_000)).toBe(1);
    expect(curveRate(0)).toBe(VOICE_CURVE_MAX_RATE);
    expect(curveRate(Number.NaN)).toBe(VOICE_CURVE_MAX_RATE);
  });

  it('reads one level per stretch: the RMS with the gain of the motion system, limited to 1', () => {
    const samples = new Int16Array(300);
    samples.fill(3277, 100, 200); // 0.1 of full scale
    samples.fill(32767, 200);
    const levels = levelsOf(samples, 1000, 10);
    expect(levels).toHaveLength(3);
    expect(levels[0]).toBe(0);
    expect(levels[1]).toBeCloseTo(0.45, 2);
    expect(levels[2]).toBe(1);
  });

  it('writes one base 36 digit per level and never more than the contract allows', () => {
    expect(encodeLevels([0, 0.5, 1, 2, -1, Number.NaN])).toBe('0izz00');
    expect(encodeLevels(new Array(VOICE_CURVE_MAX_LEVELS + 50).fill(1))).toHaveLength(
      VOICE_CURVE_MAX_LEVELS,
    );
  });

  it('gives no curve for no samples', () => {
    expect(curveOfSamples(new Int16Array(0), 8000)).toBeNull();
    expect(curveOfSamples(new Int16Array(8000), 0)).toBeNull();
    expect(curveOfSamples(new Int16Array(8000), 8000)).toEqual({
      rate: 20,
      levels: '0'.repeat(20),
    });
  });

  it('gives no curve for content that is not a recording, without throwing', async () => {
    expect(await measureVoice(Buffer.from('not audio at all'), 'mp3')).toBeNull();
    expect(await measureVoice(Buffer.alloc(2000), 'm4a')).toBeNull();
  });

  it('tells a decoder that could not work from one that refused the file', () => {
    // An exit code is the verdict of ffmpeg on the file.
    expect(decoderFailed({ killed: false, code: 1 })).toBe(false);
    expect(decoderFailed({ code: 183 })).toBe(false);
    // Stopped at the time limit, or never started: the file was not judged.
    expect(decoderFailed({ killed: true, code: null })).toBe(true);
    expect(decoderFailed({ killed: false, code: 'ENOENT' })).toBe(true);
    expect(decoderFailed({ code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' })).toBe(true);
    expect(decoderFailed({})).toBe(true);
  });
});
