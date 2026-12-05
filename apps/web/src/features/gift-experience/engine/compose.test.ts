import type { ImageMeta } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import { paperCutKit } from '@/features/art-directions/paper-cut';
import {
  type ComposableCard,
  type CompositionSpec,
  hash,
  orientationOf,
  pickCompositions,
} from './compose';

const PORTRAIT: ImageMeta = { width: 1200, height: 1600 };
const LANDSCAPE: ImageMeta = { width: 1600, height: 1200 };
const SQUARE: ImageMeta = { width: 1000, height: 1000 };
const card = (id: string, imageMeta: ImageMeta | null, textLength = 40): ComposableCard => ({
  id,
  hasPhoto: true,
  imageMeta,
  textLength,
});

// A portrait goes in the arch, a landscape in the paper layers, a square photo in the postcard.
const SPECS: CompositionSpec[] = [
  {
    id: 'arch',
    orientations: { portrait: 1, square: 0.7, landscape: 0.2 },
    maxText: 120,
    photo: 'required',
  },
  {
    id: 'layers',
    orientations: { landscape: 1, square: 0.6, portrait: 0.4 },
    maxText: 160,
    photo: 'required',
  },
  {
    id: 'postcard',
    orientations: { landscape: 0.8, portrait: 0.7, square: 0.9 },
    maxText: 280,
    photo: 'required',
  },
];

describe('the compositions of Papel Recortado', () => {
  const card = (id: string, textLength: number, imageMeta: ImageMeta = PORTRAIT) => ({
    id,
    hasPhoto: true,
    imageMeta,
    textLength,
  });

  it('give a portrait the arch and a landscape the postcard', () => {
    expect(
      pickCompositions([card('a', 40), card('b', 40, LANDSCAPE)], paperCutKit.compositions),
    ).toEqual(['arch', 'postcard']);
  });

  it('keep every long message in the postcard, also several in a row', () => {
    const cards = ['a', 'b', 'c'].map((id) => card(id, 260));
    expect(pickCompositions(cards, paperCutKit.compositions)).toEqual([
      'postcard',
      'postcard',
      'postcard',
    ]);
    // A short one after them is free again to take what suits its photo.
    expect(pickCompositions([...cards, card('d', 40)], paperCutKit.compositions)[3]).toBe('arch');
  });

  it('give a text that fits nowhere the composition with the most room', () => {
    // A poem: more than any composition holds once its line breaks are counted.
    const poems = ['a', 'b'].map((id) => card(id, 780, LANDSCAPE));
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
  it('follows the orientation of the photo', () => {
    expect(
      pickCompositions([card('a', PORTRAIT), card('b', LANDSCAPE), card('c', SQUARE)], SPECS),
    ).toEqual(['arch', 'layers', 'postcard']);
  });

  it('ignores the faces stored with a photo before they stopped being looked for', () => {
    const old = { ...LANDSCAPE, subject: { faces: 1, shot: 'closeUp' } } as ImageMeta;
    expect(pickCompositions([card('a', old)], SPECS)).toEqual(['layers']);
  });

  it('never repeats a composition on the next card when another one fits', () => {
    const portraits = Array.from({ length: 6 }, (_, index) => card(`c${index}`, PORTRAIT));
    const picked = pickCompositions(portraits, SPECS);
    expect(picked[0]).toBe('arch');
    for (let index = 1; index < picked.length; index += 1) {
      expect(picked[index]).not.toBe(picked[index - 1]);
    }
  });

  it('repeats when the direction has a single composition that fits', () => {
    const [arch] = SPECS;
    expect(arch).toBeDefined();
    expect(
      pickCompositions([card('a', LANDSCAPE), card('b', LANDSCAPE)], arch ? [arch] : []),
    ).toEqual(['arch', 'arch']);
  });

  it('keeps long text out of a composition that would crowd it', () => {
    expect(pickCompositions([card('a', PORTRAIT, 250)], SPECS)).toEqual(['postcard']);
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
    const cards = [card('3f0e6f0a', PORTRAIT), card('7b1d2c9e', SQUARE), card('a41c0f77', SQUARE)];
    const first = pickCompositions(cards, SPECS);
    expect(pickCompositions(cards, SPECS)).toEqual(first);
    expect(pickCompositions(cards, [...SPECS].reverse())).toEqual(first);
  });

  it('only gives a card without a photo a composition made for text', () => {
    const textOnly: ComposableCard = { id: 't', hasPhoto: false, imageMeta: null, textLength: 90 };
    expect(pickCompositions([textOnly], SPECS)).toEqual([null]);
    const note: CompositionSpec = {
      id: 'note',
      orientations: {},
      maxText: 280,
      photo: 'none',
    };
    expect(pickCompositions([textOnly, card('p', PORTRAIT)], [...SPECS, note])).toEqual([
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
