import { IMAGE_META_MAX_FACES } from '@remember-me/shared-types';
import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import {
  closeDetector,
  detectSubject,
  distinctFaces,
  type Face,
  facesOf,
  MIN_FACE_SCORE,
  subjectOf,
} from './face-detector.js';

const face = (x: number, y: number, size: number, score = 0.9): Face => ({
  x,
  y,
  width: size,
  height: size,
  score,
});

describe('face detector', () => {
  it('keeps the best of the boxes that cover the same face', () => {
    const kept = distinctFaces([
      face(0.1, 0.1, 0.2, 0.7),
      face(0.11, 0.1, 0.2, 0.95),
      face(0.6, 0.6, 0.2),
    ]);
    expect(kept.map((found) => found.score)).toEqual([0.95, 0.9]);
  });

  it('names the shot by how many faces there are and how large the largest is', () => {
    expect(subjectOf([])).toEqual({ faces: 0, shot: 'none', focusX: 0.5, focusY: 0.5 });
    expect(subjectOf([face(0.3, 0.2, 0.4)]).shot).toBe('closeUp');
    expect(subjectOf([face(0.3, 0.2, 0.15)]).shot).toBe('medium');
    expect(subjectOf([face(0.3, 0.2, 0.05)]).shot).toBe('wide');
    expect(subjectOf([face(0.1, 0.2, 0.2), face(0.6, 0.2, 0.2)])).toMatchObject({
      faces: 2,
      shot: 'medium',
    });
    expect(subjectOf([face(0, 0, 0.1), face(0.3, 0, 0.1), face(0.6, 0, 0.4)]).shot).toBe('group');
  });

  it('puts the focal point among the faces, nearer the larger ones, and inside the photo', () => {
    const one = subjectOf([face(0.2, 0.1, 0.2)]);
    expect(one.focusX).toBeCloseTo(0.3);
    expect(one.focusY).toBeCloseTo(0.2);
    const two = subjectOf([face(0, 0.4, 0.1), face(0.6, 0.3, 0.3)]);
    expect(two.focusX).toBeGreaterThan(0.6);
    expect(two.focusX).toBeLessThan(0.75);
    const edge = subjectOf([face(0.95, -0.2, 0.3)]);
    expect(edge.focusX).toBe(1);
    expect(edge.focusY).toBe(0);
  });

  it('never counts more faces than the contract allows', () => {
    const crowd = Array.from({ length: IMAGE_META_MAX_FACES + 5 }, (_, index) =>
      face((index % 5) * 0.2, Math.floor(index / 5) * 0.2, 0.05),
    );
    expect(subjectOf(crowd).faces).toBe(IMAGE_META_MAX_FACES);
  });

  it('reads a face out of the answer of the model', () => {
    // One cell of the coarsest grid (stride 32, 20 columns): row 5, column 10.
    const cells = 20 * 20;
    const at = 5 * 20 + 10;
    const cls = new Float32Array(cells);
    const obj = new Float32Array(cells);
    const bbox = new Float32Array(cells * 4);
    cls[at] = 0.9;
    obj[at] = 0.9;
    bbox.set([0.5, 0.5, Math.log(4), Math.log(5)], at * 4);
    // A weak answer elsewhere is not a face.
    cls[0] = MIN_FACE_SCORE - 0.2;
    obj[0] = MIN_FACE_SCORE - 0.2;
    const outputs = {
      cls_32: { data: cls },
      obj_32: { data: obj },
      bbox_32: { data: bbox },
    };
    // A 1280 x 640 photo fills the top half of the square at half its size.
    const [found, ...rest] = facesOf(outputs, 0.5, 1280, 640);
    expect(rest).toEqual([]);
    expect(found?.score).toBeCloseTo(0.9);
    expect(found?.width).toBeCloseTo(128 / 640);
    expect(found?.height).toBeCloseTo(160 / 320);
    expect(found!.x + found!.width / 2).toBeCloseTo(336 / 640);
    expect(found!.y + found!.height / 2).toBeCloseTo(176 / 320);
  });

  describe('in its own thread', () => {
    const portrait = readFileSync(new URL('../../../test/fixtures/portrait.jpg', import.meta.url));

    afterAll(() => closeDetector());

    it('looks at several photos at once, and again after being let go', async () => {
      const found = await Promise.all([1, 2, 3].map(() => detectSubject(portrait, 330, 492)));
      for (const subject of found) expect(subject).toMatchObject({ faces: 1, shot: 'medium' });
      expect(found[1]).toEqual(found[0]);
      await closeDetector();
      expect(await detectSubject(portrait, 330, 492)).toEqual(found[0]);
    });

    it('does not hold the thread of the API while it looks', async () => {
      await detectSubject(portrait, 330, 492);
      // A timer set to fire every 5 ms keeps firing while the photos are looked at. With the
      // work in this thread it would fire about once a photo.
      let ticks = 0;
      const ticking = setInterval(() => (ticks += 1), 5);
      const photos = 8;
      for (let photo = 0; photo < photos; photo += 1) await detectSubject(portrait, 330, 492);
      clearInterval(ticking);
      expect(ticks).toBeGreaterThan(photos * 2);
    });

    it('is not failed by the end of a thread that was let go just before', async () => {
      await detectSubject(portrait, 330, 492);
      // Not awaited, as when the idle timer lets the thread go: the next photo starts another
      // thread while the first is still ending.
      const ending = closeDetector();
      await expect(detectSubject(portrait, 330, 492)).resolves.toMatchObject({ faces: 1 });
      await ending;
      await expect(detectSubject(portrait, 330, 492)).resolves.toMatchObject({ faces: 1 });
    });

    it('finds no subject in what cannot be read as a photo, and goes on working', async () => {
      // The fault is in the file: it is an answer, not a failure to try again.
      expect(await detectSubject(Buffer.from('not a photo'), 10, 10)).toBeNull();
      expect(await detectSubject(portrait, 330, 492)).toMatchObject({ faces: 1 });
    });
  });
});
