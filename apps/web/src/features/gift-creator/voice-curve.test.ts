import {
  VOICE_CURVE_MAX_LEVELS,
  VOICE_CURVE_MAX_RATE,
  VoiceCurveSchema,
} from '@remember-me/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelAt } from '@/features/gift-experience/engine/voice-level';
import {
  curveOfSamples,
  curveRate,
  encodeLevels,
  levelsOf,
  measureVoice,
  VOICE_CURVE_TIMEOUT_MS,
  VOICE_MEASURE_MAX_SECONDS,
  VOICE_GAIN,
} from './voice-curve';

const RATE = 8000;
/** A second of a steady tone of the given amplitude: its RMS is amplitude / √2. */
const tone = (amplitude: number, seconds = 1) =>
  Float32Array.from(
    { length: RATE * seconds },
    (_, index) => amplitude * Math.sin((2 * Math.PI * 440 * index) / RATE),
  );
const join = (...parts: Float32Array[]) => {
  const all = new Float32Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('measuring a voice', () => {
  it('reads silence as 0 and a loud voice as 1, with the gain of the motion system', () => {
    expect(levelsOf(new Float32Array(RATE), RATE, 4)).toEqual([0, 0, 0, 0]);
    expect(levelsOf(tone(1), RATE, 4)).toEqual([1, 1, 1, 1]);
    const [quiet] = levelsOf(tone(0.1), RATE, 1);
    expect(quiet).toBeCloseTo((0.1 / Math.SQRT2) * VOICE_GAIN, 3);
  });

  it('follows the voice in time: silence, speech, silence', () => {
    const curve = curveOfSamples(
      join(new Float32Array(RATE), tone(0.5), new Float32Array(RATE)),
      RATE,
    );
    expect(curve).not.toBeNull();
    expect(VoiceCurveSchema.safeParse(curve).success).toBe(true);
    expect(curve?.rate).toBe(VOICE_CURVE_MAX_RATE);
    expect(curve?.levels).toHaveLength(3 * VOICE_CURVE_MAX_RATE);
    // What the recipient page reads back.
    expect(levelAt(curve, 0.5)).toBe(0);
    expect(levelAt(curve, 1.5)).toBe(1);
    expect(levelAt(curve, 2.5)).toBe(0);
  });

  it('writes one base 36 digit per level', () => {
    expect(encodeLevels([0, 1, 0.5, 2, -1, 9 / 35])).toBe('0ziz09');
  });

  it('samples a long recording at a lower rate so the curve always fits the contract', () => {
    expect(curveRate(12)).toBe(VOICE_CURVE_MAX_RATE);
    expect(curveRate(VOICE_CURVE_MAX_LEVELS / VOICE_CURVE_MAX_RATE)).toBe(VOICE_CURVE_MAX_RATE);
    expect(curveRate(600)).toBe(10);
    expect(curveRate(20 * 60)).toBe(5);
    expect(curveRate(5 * 60 * 60)).toBe(1);
    expect(curveRate(0)).toBe(VOICE_CURVE_MAX_RATE);

    // Twenty minutes at a very low sample rate, to keep the test light.
    const long = curveOfSamples(new Float32Array(100 * 20 * 60), 100);
    expect(long?.rate).toBe(5);
    expect(long?.levels.length).toBeLessThanOrEqual(VOICE_CURVE_MAX_LEVELS);
    expect(VoiceCurveSchema.safeParse(long).success).toBe(true);
    // Longer than any rate can hold: the end is left out and the curve is still valid.
    const endless = curveOfSamples(new Float32Array(10 * 3 * 60 * 60), 10);
    expect(endless).toMatchObject({ rate: 1 });
    expect(endless?.levels).toHaveLength(VOICE_CURVE_MAX_LEVELS);
  });

  it('has nothing to say about an empty recording', () => {
    expect(curveOfSamples(new Float32Array(0), RATE)).toBeNull();
    expect(curveOfSamples(tone(1), 0)).toBeNull();
  });
});

describe('measureVoice', () => {
  const file = new Blob([new Uint8Array(8)], { type: 'audio/mp4' });
  /** The `<audio>` element that reads the length of the file from its header. */
  function stubDuration(seconds: number | 'error') {
    vi.stubGlobal(
      'Audio',
      class {
        duration = seconds === 'error' ? Number.NaN : seconds;
        onloadedmetadata: (() => void) | null = null;
        onerror: (() => void) | null = null;
        preload = '';
        set src(_url: string) {
          queueMicrotask(() =>
            seconds === 'error' ? this.onerror?.() : this.onloadedmetadata?.(),
          );
        }
      },
    );
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:voice'),
      revokeObjectURL: vi.fn(),
    });
  }
  function stubAudioContext(
    decodeAudioData: () => Promise<unknown>,
    seconds: number | 'error' = 2,
  ) {
    stubDuration(seconds);
    const close = vi.fn(() => Promise.resolve());
    vi.stubGlobal(
      'AudioContext',
      class {
        decodeAudioData = decodeAudioData;
        close = close;
      },
    );
    return close;
  }

  it('decodes the file in the browser and releases the audio context', async () => {
    const close = stubAudioContext(() =>
      Promise.resolve({ sampleRate: RATE, getChannelData: () => tone(1, 2) }),
    );
    const curve = await measureVoice(file);
    expect(curve).toEqual({ rate: VOICE_CURVE_MAX_RATE, levels: 'z'.repeat(40) });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('gives no curve, and no error, when the browser cannot decode the file', async () => {
    const close = stubAudioContext(() => Promise.reject(new Error('EncodingError')));
    await expect(measureVoice(file)).resolves.toBeNull();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not decode a recording that is too long, or of unknown length, to hold in memory', async () => {
    const decodeAudioData = vi.fn(() =>
      Promise.resolve({ sampleRate: RATE, getChannelData: () => tone(1) }),
    );
    stubAudioContext(decodeAudioData, VOICE_MEASURE_MAX_SECONDS + 1);
    await expect(measureVoice(file)).resolves.toBeNull();
    for (const unknown of [Number.POSITIVE_INFINITY, 0, 'error'] as const) {
      stubAudioContext(decodeAudioData, unknown);
      await expect(measureVoice(file)).resolves.toBeNull();
    }
    expect(decodeAudioData).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:voice');

    stubAudioContext(decodeAudioData, VOICE_MEASURE_MAX_SECONDS);
    await expect(measureVoice(file)).resolves.not.toBeNull();
    expect(decodeAudioData).toHaveBeenCalledTimes(1);

    // A take the editor recorded itself: its length is bounded even if its header does not say.
    stubAudioContext(decodeAudioData, 'error');
    await expect(measureVoice(file, 120)).resolves.not.toBeNull();
    await expect(measureVoice(file, VOICE_MEASURE_MAX_SECONDS + 1)).resolves.toBeNull();
  });

  it('gives no curve where there is no Web Audio at all', async () => {
    vi.stubGlobal('AudioContext', undefined);
    await expect(measureVoice(file)).resolves.toBeNull();
  });

  it('gives up on a decoding that never ends', async () => {
    vi.useFakeTimers();
    stubAudioContext(() => new Promise(() => undefined));
    const measuring = measureVoice(file);
    let settled: unknown = 'pending';
    void measuring.then((value) => (settled = value));
    await vi.advanceTimersByTimeAsync(VOICE_CURVE_TIMEOUT_MS - 1);
    expect(settled).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBeNull();
  });
});
