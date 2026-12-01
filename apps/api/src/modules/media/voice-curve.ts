import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  VOICE_CURVE_LEVEL_MAX,
  VOICE_CURVE_MAX_LEVELS,
  VOICE_CURVE_MAX_RATE,
  type VoiceCurve,
} from '@remember-me/shared-types';
import ffmpegModule from 'ffmpeg-static';

// ffmpeg-static is CommonJS exporting the path; its typings and Node's ESM interop disagree.
const ffmpegPath = ((ffmpegModule as unknown as { default?: string | null }).default ??
  ffmpegModule) as unknown as string | null;

/**
 * The loudness of a voice note over time, so the recipient's phone can move with the voice without
 * analysing audio. A level is what the motion system reads from a live signal: the RMS of a
 * stretch of samples, multiplied by `VOICE_GAIN` and limited to 1
 * (`docs/design-system/MOTION_SYSTEM.md`, section 6).
 */
export const VOICE_GAIN = 4.5;

/** Mono samples per second the recording is decoded to: plenty to follow how loud a voice is. */
const SAMPLE_RATE = 8000;
/** Longest stretch that is decoded; what comes after has no levels. Bounds the memory used. */
export const VOICE_MEASURE_MAX_SECONDS = 900;
/** A decoder that takes longer than this is stopped and the recording is left without a curve. */
const DECODE_TIMEOUT_MS = 20_000;

/** Levels per second for a recording of this length: the highest rate whose curve still fits. */
export function curveRate(durationSeconds: number): number {
  if (!(durationSeconds > 0)) return VOICE_CURVE_MAX_RATE;
  return Math.max(
    1,
    Math.min(VOICE_CURVE_MAX_RATE, Math.floor(VOICE_CURVE_MAX_LEVELS / durationSeconds)),
  );
}

/** One level, from 0 to 1, per stretch of `sampleRate / rate` samples (signed 16 bit). */
export function levelsOf(samples: Int16Array, sampleRate: number, rate: number): number[] {
  const size = Math.max(1, Math.round(sampleRate / rate));
  const levels: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    const end = Math.min(samples.length, start + size);
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      const sample = (samples[index] ?? 0) / 32768;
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
      // A level that is not a number counts as silence.
      Math.round(Math.min(1, Math.max(0, level || 0)) * VOICE_CURVE_LEVEL_MAX).toString(36),
    )
    .join('');
}

export function curveOfSamples(samples: Int16Array, sampleRate: number): VoiceCurve | null {
  if (samples.length === 0 || !(sampleRate > 0)) return null;
  const rate = curveRate(samples.length / sampleRate);
  const levels = encodeLevels(levelsOf(samples, sampleRate, rate));
  return levels ? { rate, levels } : null;
}

/**
 * Whether ffmpeg failed to do its work, as opposed to refusing the file. An exit code is its own
 * verdict on the file; being stopped (the time limit) or never starting says nothing about it.
 */
export function decoderFailed(error: { killed?: boolean; code?: unknown }): boolean {
  return error.killed === true || typeof error.code !== 'number';
}

/**
 * Decodes the first sound track of a stored recording to mono samples with ffmpeg. `null` when
 * ffmpeg ran and refused the file. Rejects when ffmpeg could not do its work (missing, could not
 * start, stopped for taking too long): that says nothing about the file.
 */
function decode(file: string, extension: string): Promise<Int16Array | null> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      reject(new Error('ffmpeg is not installed'));
      return;
    }
    // prettier-ignore
    const args = [
      '-v', 'error', '-nostdin',
      // The container is the one the upload was accepted as; ffmpeg does not get to guess another.
      '-f', extension === 'mp3' ? 'mp3' : 'mov',
      '-i', file,
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-t', String(VOICE_MEASURE_MAX_SECONDS),
      '-ac', '1', '-ar', String(SAMPLE_RATE),
      '-f', 's16le', 'pipe:1',
    ];
    execFile(
      ffmpegPath,
      args,
      {
        encoding: 'buffer',
        timeout: DECODE_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        maxBuffer: VOICE_MEASURE_MAX_SECONDS * SAMPLE_RATE * 2 + 1024,
      },
      (error, stdout) => {
        if (error && decoderFailed(error)) {
          reject(new Error(`ffmpeg did not finish: ${error.killed ? 'timed out' : error.code}`));
          return;
        }
        if (error || stdout.length < 2) {
          resolve(null);
          return;
        }
        const samples = new Int16Array(Math.floor(stdout.length / 2));
        for (let index = 0; index < samples.length; index += 1) {
          samples[index] = stdout.readInt16LE(index * 2);
        }
        resolve(samples);
      },
    );
  });
}

/**
 * Measures a stored recording (`extension` is the one it was stored with). `null` when it cannot
 * be decoded: the voice note is then shown without the movement that follows the voice. Throws
 * when the decoder itself failed, so that the recording is measured again later.
 */
export async function measureVoice(body: Buffer, extension: string): Promise<VoiceCurve | null> {
  // A file and not a pipe: the index of an M4A may be at its end, which needs seeking.
  const folder = await mkdtemp(join(tmpdir(), 'voice-'));
  try {
    const file = join(folder, `voice.${extension === 'mp3' ? 'mp3' : 'm4a'}`);
    await writeFile(file, body);
    const samples = await decode(file, extension);
    return samples ? curveOfSamples(samples, SAMPLE_RATE) : null;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
