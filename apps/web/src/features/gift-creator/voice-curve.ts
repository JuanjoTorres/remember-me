import {
  VOICE_CURVE_LEVEL_MAX,
  VOICE_CURVE_MAX_LEVELS,
  VOICE_CURVE_MAX_RATE,
  type VoiceCurve,
} from '@remember-me/shared-types';

/**
 * The loudness of a voice note over time, measured once in the creator's browser when the file is
 * uploaded, so the recipient's phone can move with the voice without analysing audio (owner
 * decision, 2026-12-01).
 *
 * A level is what the motion system reads from the live signal: the RMS of a stretch of samples,
 * multiplied by `VOICE_GAIN` and limited to 1 (`docs/design-system/MOTION_SYSTEM.md`, section 6).
 */
export const VOICE_GAIN = 4.5;

/** Levels per second for a recording of this length: the highest rate whose curve still fits. */
export function curveRate(durationSeconds: number): number {
  if (!(durationSeconds > 0)) return VOICE_CURVE_MAX_RATE;
  return Math.max(
    1,
    Math.min(VOICE_CURVE_MAX_RATE, Math.floor(VOICE_CURVE_MAX_LEVELS / durationSeconds)),
  );
}

/** One level, from 0 to 1, per stretch of `sampleRate / rate` samples. */
export function levelsOf(samples: Float32Array, sampleRate: number, rate: number): number[] {
  const size = Math.max(1, Math.round(sampleRate / rate));
  const levels: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    const end = Math.min(samples.length, start + size);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      const sample = samples[index] ?? 0;
      sum += sample * sample;
    }
    levels.push(Math.min(1, Math.sqrt(sum / (end - start)) * VOICE_GAIN));
  }
  return levels;
}

/** One base 36 digit per level; a curve longer than the contract allows loses its end. */
export function encodeLevels(levels: readonly number[]): string {
  return levels
    .slice(0, VOICE_CURVE_MAX_LEVELS)
    .map((level) =>
      Math.round(Math.min(1, Math.max(0, level)) * VOICE_CURVE_LEVEL_MAX).toString(36),
    )
    .join('');
}

export function curveOfSamples(samples: Float32Array, sampleRate: number): VoiceCurve | null {
  if (samples.length === 0 || !(sampleRate > 0)) return null;
  const rate = curveRate(samples.length / sampleRate);
  const levels = encodeLevels(levelsOf(samples, sampleRate, rate));
  return levels ? { rate, levels } : null;
}

/** Longest the measurement may take before it is given up: the card is saved without a curve. */
export const VOICE_CURVE_TIMEOUT_MS = 8000;

/**
 * Longest recording that is measured. Decoding holds the whole recording in memory as samples
 * (tens of megabytes per minute), and a picked file of the allowed size can last twenty minutes:
 * enough to kill the page on a phone. The recorder of the editor stops well before this.
 */
export const VOICE_MEASURE_MAX_SECONDS = 180;

/** Length of a recording, read from its header without decoding it. `null` when it cannot be told. */
function durationOf(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    const settle = (seconds: number | null) => {
      URL.revokeObjectURL(url);
      resolve(seconds !== null && Number.isFinite(seconds) && seconds > 0 ? seconds : null);
    };
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => settle(probe.duration);
    probe.onerror = () => settle(null);
    probe.src = url;
  });
}

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | undefined {
  if (typeof window === 'undefined') return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext
  );
}

async function decode(file: Blob, knownSeconds?: number): Promise<VoiceCurve | null> {
  const Context = audioContextClass();
  if (!Context) return null;
  // A recording of unknown length is not decoded either: it could be any size in memory.
  const seconds = knownSeconds ?? (await durationOf(file));
  if (seconds === null || seconds > VOICE_MEASURE_MAX_SECONDS) return null;
  const context = new Context();
  try {
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    // The first channel is enough to follow a voice.
    return curveOfSamples(audio.getChannelData(0), audio.sampleRate);
  } finally {
    void context.close();
  }
}

/**
 * Measures a recording. It never throws and never takes longer than `VOICE_CURVE_TIMEOUT_MS`:
 * a browser that cannot decode the file or is slow to, and a recording longer than
 * `VOICE_MEASURE_MAX_SECONDS`, give `null`, and the voice note is then
 * shown without the movement that follows the voice. It runs next to the upload, never before it.
 *
 * `knownSeconds` is an upper bound of the length when the caller has one (a take it recorded
 * itself): the header of such a file does not always say how long it is.
 */
export async function measureVoice(file: Blob, knownSeconds?: number): Promise<VoiceCurve | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      decode(file, knownSeconds),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), VOICE_CURVE_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
