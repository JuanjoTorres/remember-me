import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { IMAGE_META_MAX_FACES, type PhotoSubject } from '@remember-me/shared-types';

/**
 * Finds where the faces of a photo are, so the recipient page can choose a composition and a
 * focal point. It locates faces; it does not recognise anyone and nothing but a count, a kind of
 * shot and one point is kept. The model is YuNet (see `apps/api/assets/README.md`).
 */

/** A face as fractions of the width and the height of the photo. */
export interface Face {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
}

/** Side of the square the model looks at. Fixed by the model file. */
const INPUT = 640;
const STRIDES = [8, 16, 32] as const;
export const MIN_FACE_SCORE = 0.6;
const MAX_OVERLAP = 0.3;

/** From this many faces on, the photo is of a group. */
const GROUP_FACES = 3;
/** Height of the largest face over the height of the photo from which a shot is a close-up. */
const CLOSE_UP_FACE = 0.33;
/** The same for a medium shot; a smaller face is a wide shot. */
const MEDIUM_FACE = 0.1;

function overlap(a: Face, b: Face): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  const shared = Math.max(0, width) * Math.max(0, height);
  return shared / (a.width * a.height + b.width * b.height - shared);
}

/** Keeps the best of the boxes that cover the same face. */
export function distinctFaces(candidates: readonly Face[]): Face[] {
  const kept: Face[] = [];
  for (const face of [...candidates].sort((a, b) => b.score - a.score)) {
    if (kept.every((other) => overlap(other, face) < MAX_OVERLAP)) kept.push(face);
  }
  return kept;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** What the photo is of, from its faces: how many, how close, and the point they gather around. */
export function subjectOf(faces: readonly Face[]): PhotoSubject {
  if (faces.length === 0) return { faces: 0, shot: 'none', focusX: 0.5, focusY: 0.5 };
  const largest = Math.max(...faces.map((face) => face.height));
  const shot =
    faces.length >= GROUP_FACES
      ? 'group'
      : largest >= CLOSE_UP_FACE
        ? 'closeUp'
        : largest >= MEDIUM_FACE
          ? 'medium'
          : 'wide';
  // A larger face pulls the focal point more than a small one in the background.
  let weight = 0;
  let x = 0;
  let y = 0;
  for (const face of faces) {
    const area = face.width * face.height;
    weight += area;
    x += (face.x + face.width / 2) * area;
    y += (face.y + face.height / 2) * area;
  }
  return {
    faces: Math.min(IMAGE_META_MAX_FACES, faces.length),
    shot,
    focusX: clamp(weight > 0 ? x / weight : 0.5),
    focusY: clamp(weight > 0 ? y / weight : 0.5),
  };
}

type Outputs = Record<string, { data: ArrayLike<number> }>;

/**
 * Reads the faces out of what the model answers. The photo sits in the top left corner of the
 * square, `scale` times its size; `width` and `height` are those of the photo.
 */
export function facesOf(outputs: Outputs, scale: number, width: number, height: number): Face[] {
  const candidates: Face[] = [];
  for (const stride of STRIDES) {
    const cls = outputs[`cls_${stride}`]?.data;
    const obj = outputs[`obj_${stride}`]?.data;
    const box = outputs[`bbox_${stride}`]?.data;
    if (!cls || !obj || !box) continue;
    const columns = INPUT / stride;
    for (let index = 0; index < cls.length; index += 1) {
      const score = Math.sqrt(clamp(cls[index] ?? 0) * clamp(obj[index] ?? 0));
      if (score < MIN_FACE_SCORE) continue;
      const centerX = ((index % columns) + (box[index * 4] ?? 0)) * stride;
      const centerY = (Math.floor(index / columns) + (box[index * 4 + 1] ?? 0)) * stride;
      const faceWidth = Math.exp(box[index * 4 + 2] ?? 0) * stride;
      const faceHeight = Math.exp(box[index * 4 + 3] ?? 0) * stride;
      candidates.push({
        x: (centerX - faceWidth / 2) / scale / width,
        y: (centerY - faceHeight / 2) / scale / height,
        width: faceWidth / scale / width,
        height: faceHeight / scale / height,
        score,
      });
    }
  }
  return distinctFaces(candidates);
}

const MODEL = new URL('../../../assets/face_detection_yunet_2023mar.onnx', import.meta.url);
// Tests run the sources as they are written; the built application runs the compiled files.
const WORKER = new URL(
  import.meta.url.endsWith('.ts') ? './face-detector.worker.ts' : './face-detector.worker.js',
  import.meta.url,
);
/** The worker, with the model and its runtime, is let go after this long without a photo. */
export const DETECTOR_IDLE_MS = 120_000;

/** A photo that gets no answer in this long is given up and its thread is stopped. */
export const DETECT_TIMEOUT_MS = 30_000;

interface Reply {
  id: number;
  outputs?: Record<string, Float32Array>;
  error?: string;
  /** The photo itself could not be read. */
  unreadable?: boolean;
}

interface Waiting {
  /** `null`: the photo could not be read. */
  resolve: (outputs: Record<string, Float32Array> | null) => void;
  reject: (error: Error) => void;
}

/** A thread with the photos it has been given and not answered yet. */
interface Detector {
  thread: Worker;
  waiting: Map<number, Waiting>;
}

let current: Detector | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let lastId = 0;

/**
 * The thread that decodes photos and runs the model, started with the first photo. It takes about
 * 200 MB with the model loaded, which is why it is let go when no photo arrives for a while.
 */
function detector(): Detector {
  if (current) return current;
  const thread = new Worker(WORKER, { workerData: { model: fileURLToPath(MODEL) } });
  // A thread that only waits for photos must not keep the process alive.
  thread.unref();
  const started: Detector = { thread, waiting: new Map() };
  // Only its own photos: a thread that ends late must not fail those given to the next one.
  const fail = (error: Error) => {
    if (current === started) current = undefined;
    for (const [id, job] of started.waiting) {
      started.waiting.delete(id);
      job.reject(error);
    }
  };
  thread.on('message', ({ id, outputs, error, unreadable }: Reply) => {
    const job = started.waiting.get(id);
    if (!job) return;
    started.waiting.delete(id);
    if (outputs) job.resolve(outputs);
    else if (unreadable) job.resolve(null);
    else job.reject(new Error(error ?? 'The face detector gave no answer'));
  });
  thread.on('error', fail);
  thread.on('exit', () => fail(new Error('The face detector stopped')));
  current = started;
  return started;
}

/** Stops the thread and frees its memory. The next photo starts another. */
export async function closeDetector(): Promise<void> {
  clearTimeout(idle);
  idle = undefined;
  const running = current;
  current = undefined;
  await running?.thread.terminate();
}

/**
 * The subject of a stored image of the given size, or `null` when its pixels cannot be read
 * (which no later attempt would change). The work is done in another thread: nothing here holds
 * the requests of the API. Rejects when the model cannot run or does not answer in
 * `DETECT_TIMEOUT_MS`.
 */
export async function detectSubject(
  image: Buffer,
  width: number,
  height: number,
): Promise<PhotoSubject | null> {
  clearTimeout(idle);
  idle = undefined;
  const scale = Math.min(INPUT / width, INPUT / height);
  const used = detector();
  let limit: ReturnType<typeof setTimeout> | undefined;
  try {
    const outputs = await new Promise<Record<string, Float32Array> | null>((resolve, reject) => {
      lastId += 1;
      used.waiting.set(lastId, { resolve, reject });
      limit = setTimeout(() => {
        // A thread that does not answer is not asked again: stopping it fails what it holds.
        if (current === used) current = undefined;
        void used.thread.terminate();
        reject(new Error('The face detector took too long'));
      }, DETECT_TIMEOUT_MS);
      limit.unref();
      // A copy is sent: the caller keeps its buffer.
      used.thread.postMessage({ id: lastId, image: new Uint8Array(image) });
    });
    if (!outputs) return null;
    const named: Outputs = {};
    for (const [key, data] of Object.entries(outputs)) named[key] = { data };
    return subjectOf(facesOf(named, scale, width, height));
  } finally {
    clearTimeout(limit);
    // One timer at most, and only while the thread in use has nothing left to answer.
    clearTimeout(idle);
    idle = undefined;
    if (current && current.waiting.size === 0) {
      idle = setTimeout(() => void closeDetector(), DETECTOR_IDLE_MS);
      idle.unref();
    }
  }
}
