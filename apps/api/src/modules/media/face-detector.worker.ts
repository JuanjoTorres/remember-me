// Runs in a worker thread, started by `face-detector.ts`: decoding the photo and running the model
// take tens of milliseconds of processor that must not hold the requests of the API.
//
// This file is loaded on its own, by Node, both compiled and (in tests) as it is written: it may
// import packages and Node modules, never another file of the project, and it may only use
// TypeScript that disappears when the types are removed.
import { readFile } from 'node:fs/promises';
import { parentPort, workerData } from 'node:worker_threads';
import * as ort from 'onnxruntime-web';
import sharp from 'sharp';

/** Side of the square the model looks at. The same value as `INPUT` in `face-detector.ts`. */
const INPUT = 640;

interface Job {
  id: number;
  image: Uint8Array;
}

let session: Promise<ort.InferenceSession> | undefined;

/** Loaded with the first photo and kept while the worker lives. */
function model(): Promise<ort.InferenceSession> {
  if (!session) {
    session = (async () => {
      ort.env.wasm.numThreads = 1;
      return ort.InferenceSession.create(await readFile((workerData as { model: string }).model));
    })();
    // A failed load is tried again with the next photo.
    session.catch(() => (session = undefined));
  }
  return session;
}

/** Thrown for a photo whose pixels cannot be read: the fault is in the file, not in the model. */
class UnreadablePhoto extends Error {}

/** What the model answers for a photo placed in the top left corner of the square. */
async function look(image: Uint8Array): Promise<Record<string, Float32Array>> {
  const pixels = await sharp(image)
    .resize(INPUT, INPUT, { fit: 'contain', position: 'left top', background: '#000' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer()
    .catch((error: unknown) => {
      throw new UnreadablePhoto(String(error));
    });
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
  const answer = await detector.run({
    [name]: new ort.Tensor('float32', input, [1, 3, INPUT, INPUT]),
  });
  const outputs: Record<string, Float32Array> = {};
  for (const [key, tensor] of Object.entries(answer)) {
    // Copied: the runtime owns the memory of its tensors.
    if (/^(cls|obj|bbox)_\d+$/.test(key))
      outputs[key] = Float32Array.from(tensor.data as Float32Array);
  }
  return outputs;
}

parentPort?.on('message', (job: Job) => {
  look(job.image).then(
    (outputs) => parentPort?.postMessage({ id: job.id, outputs }),
    (error: unknown) =>
      parentPort?.postMessage({
        id: job.id,
        error: String(error),
        unreadable: error instanceof UnreadablePhoto,
      }),
  );
});
