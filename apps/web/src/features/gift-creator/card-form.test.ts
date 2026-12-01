import { CardInputSchema } from '@remember-me/shared-types';
import { describe, expect, it } from 'vitest';
import { fitWithin } from './compress-image';
import { type CardFormState, toCardInput, withMeasurement } from './components/CardSheet';

const form = (overrides: Partial<CardFormState>): CardFormState => ({
  text: '',
  imageUrl: null,
  imageMeta: null,
  audioUrl: null,
  voiceCurve: null,
  caption: '',
  question: '',
  options: ['', ''],
  correctIndex: 0,
  successMessage: '',
  ...overrides,
});

describe('toCardInput', () => {
  it('drops empty trivia answers and keeps pointing at the correct one', () => {
    const input = toCardInput(
      'TRIVIA',
      form({ question: 'Where?', options: ['', 'Porto', '', 'Lisbon'], correctIndex: 3 }),
    );
    expect(CardInputSchema.parse(input)).toMatchObject({
      type: 'TRIVIA',
      payload: { options: ['Porto', 'Lisbon'], correctIndex: 1 },
    });
  });

  it('is not valid with a single answer or without audio', () => {
    expect(
      CardInputSchema.safeParse(
        toCardInput('TRIVIA', form({ question: 'Where?', options: ['Porto', ''] })),
      ).success,
    ).toBe(false);
    expect(
      CardInputSchema.safeParse(toCardInput('AUDIO_NOTE', form({ caption: 'Listen' }))).success,
    ).toBe(false);
  });

  it('accepts a photo card with only text', () => {
    expect(
      CardInputSchema.safeParse(toCardInput('PHOTO_TEXT', form({ text: 'Hello' }))).success,
    ).toBe(true);
    expect(CardInputSchema.safeParse(toCardInput('PHOTO_TEXT', form({}))).success).toBe(false);
  });
});

describe('measurements of the files of a card', () => {
  const photo = 'https://media.test/gifts/a/photo.webp';
  const voice = 'https://media.test/gifts/a/voice.m4a';
  const imageMeta = { width: 1200, height: 1600, subject: null };
  const voiceCurve = { rate: 20, levels: '0149z' };

  it('travel with the card', () => {
    expect(
      CardInputSchema.parse(toCardInput('PHOTO_TEXT', form({ imageUrl: photo, imageMeta })))
        .payload,
    ).toMatchObject({ imageUrl: photo, imageMeta });
    expect(
      CardInputSchema.parse(
        toCardInput(
          'AUDIO_NOTE',
          form({ audioUrl: voice, voiceCurve, imageUrl: photo, imageMeta }),
        ),
      ).payload,
    ).toMatchObject({ audioUrl: voice, voiceCurve, imageUrl: photo, imageMeta });
  });

  it('are kept only for the file they were measured in', () => {
    const current = form({ imageUrl: photo, audioUrl: voice });
    expect(withMeasurement(current, 'imageUrl', photo, { imageMeta }).imageMeta).toEqual(imageMeta);
    expect(withMeasurement(current, 'audioUrl', voice, { voiceCurve }).voiceCurve).toEqual(
      voiceCurve,
    );
    // The creator replaced or removed the file before its measurement arrived.
    const other = form({ imageUrl: 'https://media.test/gifts/a/other.webp', audioUrl: null });
    expect(withMeasurement(other, 'imageUrl', photo, { imageMeta })).toBe(other);
    expect(withMeasurement(other, 'audioUrl', voice, { voiceCurve })).toBe(other);
    expect(withMeasurement(form({}), 'imageUrl', photo, { imageMeta }).imageMeta).toBeNull();
  });
});

describe('fitWithin', () => {
  it('scales the longest edge down and keeps the proportions', () => {
    expect(fitWithin({ width: 4000, height: 3000 }, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin({ width: 3000, height: 4000 }, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('never enlarges', () => {
    expect(fitWithin({ width: 800, height: 600 }, 1600)).toEqual({ width: 800, height: 600 });
  });
});
