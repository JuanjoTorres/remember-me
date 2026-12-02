import type { ImageMeta, PhotoShot } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import { paperCutKit } from '@/features/art-directions/paper-cut';
import {
  type ComposableCard,
  type CompositionSpec,
  hash,
  orientationOf,
  pickCompositions,
} from './compose';

const meta = (shot: PhotoShot, width = 1200, height = 1600): ImageMeta => ({
  width,
  height,
  subject: {
    faces: shot === 'none' ? 0 : shot === 'group' ? 4 : 1,
    shot,
    focusX: 0.5,
    focusY: 0.3,
  },
});
const card = (id: string, imageMeta: ImageMeta | null, textLength = 40): ComposableCard => ({
  id,
  hasPhoto: true,
  imageMeta,
  textLength,
});

// Shaped like the plan for A: a close-up goes in the arch, a panorama or a group in the paper
// layers, a medium shot in the postcard.
const SPECS: CompositionSpec[] = [
  {
    id: 'arch',
    shots: { closeUp: 1, medium: 0.6, wide: 0.1, group: 0.1 },
    orientations: { portrait: 1, square: 0.7, landscape: 0.2 },
    maxText: 120,
    photo: 'required',
  },
  {
    id: 'layers',
    shots: { wide: 1, group: 1, closeUp: 0.2 },
    orientations: { landscape: 1, square: 0.6, portrait: 0.4 },
    maxText: 160,
    photo: 'required',
  },
  {
    id: 'postcard',
    shots: { medium: 1, wide: 0.5, closeUp: 0.4 },
    orientations: { landscape: 0.8, portrait: 0.7, square: 0.8 },
    maxText: 280,
    photo: 'required',
  },
];

describe('the compositions of Papel Recortado', () => {
  const card = (id: string, textLength: number, shot: 'closeUp' | 'wide') => ({
    id,
    hasPhoto: true,
    imageMeta: {
      width: 1200,
      height: 1600,
      subject: { faces: 1, shot, focusX: 0.5, focusY: 0.3 },
    },
    textLength,
  });

  it('give a close-up the arch and a wide shot the layers', () => {
    expect(
      pickCompositions([card('a', 40, 'closeUp'), card('b', 40, 'wide')], paperCutKit.compositions),
    ).toEqual(['arch', 'layers']);
  });

  it('keep every long message in the postcard, also several in a row', () => {
    const cards = ['a', 'b', 'c'].map((id) => card(id, 260, 'closeUp'));
    expect(pickCompositions(cards, paperCutKit.compositions)).toEqual([
      'postcard',
      'postcard',
      'postcard',
    ]);
    // A short one after them is free again to take what suits its photo.
    expect(
      pickCompositions([...cards, card('d', 40, 'closeUp')], paperCutKit.compositions)[3],
    ).toBe('arch');
  });

  it('give a text that fits nowhere the composition with the most room', () => {
    // A poem: more than any composition holds once its line breaks are counted.
    const poems = ['a', 'b'].map((id) => card(id, 780, 'wide'));
    expect(pickCompositions(poems, paperCutKit.compositions)).toEqual(['postcard', 'postcard']);
  });

  it('show a card without a photo as the postcard', () => {
    expect(
      pickCompositions(
        [{ id: 't', hasPhoto: false, imageMeta: null, textLength: 30 }],
        paperCutKit.compositions,
      ),
    ).toEqual(['postcard']);
  });
});

describe('orientation of a photo', () => {
  it('tells portrait, landscape and nearly square apart', () => {
    expect(orientationOf({ width: 1200, height: 1600 })).toBe('portrait');
    expect(orientationOf({ width: 1600, height: 1200 })).toBe('landscape');
    expect(orientationOf({ width: 1000, height: 1000 })).toBe('square');
    expect(orientationOf({ width: 1050, height: 1000 })).toBe('square');
    expect(orientationOf({ width: 1200, height: 1000 })).toBe('landscape');
  });
});

describe('choosing a composition', () => {
  it('follows the photo: close-up, group and medium shot each get their own', () => {
    expect(
      pickCompositions(
        [
          card('a', meta('closeUp')),
          card('b', meta('group', 1600, 1200)),
          card('c', meta('medium', 1600, 1200)),
        ],
        SPECS,
      ),
    ).toEqual(['arch', 'layers', 'postcard']);
  });

  it('never repeats a composition on the next card when another one fits', () => {
    const closeUps = Array.from({ length: 6 }, (_, index) => card(`c${index}`, meta('closeUp')));
    const picked = pickCompositions(closeUps, SPECS);
    expect(picked[0]).toBe('arch');
    for (let index = 1; index < picked.length; index += 1) {
      expect(picked[index]).not.toBe(picked[index - 1]);
    }
  });

  it('repeats when the direction has a single composition that fits', () => {
    const [arch] = SPECS;
    expect(arch).toBeDefined();
    expect(
      pickCompositions([card('a', meta('wide')), card('b', meta('wide'))], arch ? [arch] : []),
    ).toEqual(['arch', 'arch']);
  });

  it('keeps long text out of a composition that would crowd it', () => {
    expect(pickCompositions([card('a', meta('closeUp'), 250)], SPECS)).toEqual(['postcard']);
  });

  it('rotates in order the photos that were never measured', () => {
    const old = Array.from({ length: 5 }, (_, index) => card(`o${index}`, null));
    const picked = pickCompositions(old, SPECS);
    expect(new Set(picked).size).toBe(SPECS.length);
    for (let index = 1; index < picked.length; index += 1) {
      expect(picked[index]).not.toBe(picked[index - 1]);
    }
  });

  it('gives the same answer every time, whatever the order the direction lists them in', () => {
    const cards = [
      card('3f0e6f0a', meta('none')),
      card('7b1d2c9e', meta('none', 1000, 1000)),
      card('a41c0f77', meta('closeUp', 1000, 1000)),
    ];
    const first = pickCompositions(cards, SPECS);
    expect(pickCompositions(cards, SPECS)).toEqual(first);
    expect(pickCompositions(cards, [...SPECS].reverse())).toEqual(first);
  });

  it('goes by the orientation alone when nobody looked for faces', () => {
    const sized = (id: string, width: number, height: number) =>
      card(id, { width, height, subject: null });
    expect(pickCompositions([sized('a', 1600, 1200)], SPECS)).toEqual(['layers']);
    expect(pickCompositions([sized('b', 1200, 1600)], SPECS)).toEqual(['arch']);
  });

  it('only gives a card without a photo a composition made for text', () => {
    const textOnly: ComposableCard = { id: 't', hasPhoto: false, imageMeta: null, textLength: 90 };
    expect(pickCompositions([textOnly], SPECS)).toEqual([null]);
    const note: CompositionSpec = {
      id: 'note',
      shots: {},
      orientations: {},
      maxText: 280,
      photo: 'none',
    };
    expect(pickCompositions([textOnly, card('p', meta('closeUp'))], [...SPECS, note])).toEqual([
      'note',
      'arch',
    ]);
  });

  it('hashes text to the same number everywhere', () => {
    expect(hash('')).toBe(0x811c9dc5);
    expect(hash('a')).toBe(0xe40c292c);
    expect(hash('kardoo')).toBe(hash('kardoo'));
    expect(hash('kardoo')).not.toBe(hash('kardoO'));
  });
});
