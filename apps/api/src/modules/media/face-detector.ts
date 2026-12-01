import { readFile } from 'node:fs/promises';
import { IMAGE_META_MAX_FACES, type PhotoSubject } from '@remember-me/shared-types';
import * as ort from 'onnxruntime-web';
import sharp from 'sharp';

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

let session: Promise<ort.InferenceSession> | undefined;

/** Loaded on the first photo and kept: the runtime and the model take memory only once used. */
function model(): Promise<ort.InferenceSession> {
  session ??= (async () => {
    ort.env.wasm.numThreads = 1;
    return ort.InferenceSession.create(await readFile(MODEL));
  })();
  // A failed load is tried again with the next photo.
  session.catch(() => (session = undefined));
  return session;
}

/** The subject of a stored image of the given size. Throws when the model cannot run. */
export async function detectSubject(
  image: Buffer,
  width: number,
  height: number,
): Promise<PhotoSubject> {
  const scale = Math.min(INPUT / width, INPUT / height);
  const pixels = await sharp(image)
    .resize(INPUT, INPUT, { fit: 'contain', position: 'left top', background: '#000' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  // The model takes blue, green and red planes with values from 0 to 255.
  const area = INPUT * INPUT;
  const input = new Float32Array(3 * area);
  for (let index = 0; index < area; index += 1) {
    input[index] = pixels[index * 3 + 2] ?? 0;
    input[area + index] = pixels[index * 3 + 1] ?? 0;
    input[2 * area + index] = pixels[index * 3] ?? 0;
  }
  const detector = await model();
  const name = detector.inputNames[0] ?? 'input';
  const outputs = await detector.run({
    [name]: new ort.Tensor('float32', input, [1, 3, INPUT, INPUT]),
  });
  return subjectOf(facesOf(outputs as unknown as Outputs, scale, width, height));
}
