import { describe, expect, it } from 'vitest';
import {
  flapAt,
  flapWord,
  hiddenFlap,
  initialSurprise,
  scratchedPercent,
  SURPRISE_KIND,
  SURPRISE_TIMINGS,
  surpriseClasses,
} from './surprise-machine';

describe('surprise machine', () => {
  it('gives each reveal template its surprise', () => {
    expect(SURPRISE_KIND).toEqual({
      BASIC: 'env',
      GIFT_BOX: 'box',
      SCRATCH_CARD: 'scr',
      TICKET: 'pass',
    });
  });

  it('names the state the way the stylesheets read it', () => {
    expect(surpriseClasses('env', initialSurprise, true)).toBe('xm-env');
    expect(surpriseClasses('box', { ...initialSurprise, step: 2, tick: true }, false)).toBe(
      'xm-box nf tk s1 s2',
    );
    expect(surpriseClasses('pass', { ...initialSurprise, step: 3, done: true }, true)).toBe(
      'xm-pass done s1 s2 s3',
    );
  });

  it('spells the last word of the headline when it fits the board', () => {
    expect(flapWord('We are going to Lisbon', 'SURPRISE')).toBe('LISBON');
    expect(flapWord('¡Nos vamos a París!', 'SORPRESA')).toBe('PARÍS');
    expect(flapWord('  Roma  ', 'SORPRESA')).toBe('ROMA');
    // Too long, too short, or no letters at all.
    expect(flapWord('Tickets for Rammstein in Barcelona tonight', 'SURPRISE')).toBe('TONIGHT');
    expect(flapWord('A weekend in Constantinople', 'SURPRISE')).toBe('SURPRISE');
    expect(flapWord('Table for two at 9', 'SURPRISE')).toBe('SURPRISE');
    expect(flapWord('', 'SURPRISE')).toBe('SURPRISE');
    // In the capitals of the gift's language, whatever the browser's is.
    expect(flapWord('Nos vamos a Lisboa', 'SORPRESA', 'es')).toBe('LISBOA');
    expect(flapWord('We fly to istanbul', 'SURPRISE', 'en')).toBe('ISTANBUL');
    expect(flapWord('istanbul', 'SURPRISE', 'tr')).toBe('İSTANBUL');
  });

  it('settles the letters from left to right and ends on the word', () => {
    const random = () => 0;
    expect(
      hiddenFlap('LISBON')
        .map((cell) => cell.char)
        .join(''),
    ).toBe('??????');
    expect(flapAt('LISBON', 0, random).every((cell) => cell.flip === 0)).toBe(true);
    expect(flapAt('LISBON', 1, random).every((cell) => cell.flip === 1)).toBe(true);
    const half = flapAt('LISBON', 8, random);
    expect(half.slice(0, 2).map((cell) => [cell.char, cell.flip])).toEqual([
      ['L', null],
      ['I', null],
    ]);
    expect(half[5]?.flip).toBe(0);
    for (const word of ['ROM', 'LISBON', 'TONIGHTS']) {
      const last = flapAt(word, SURPRISE_TIMINGS.pass.flips, random);
      expect(last.map((cell) => cell.char).join('')).toBe(word);
      expect(last.every((cell) => cell.flip === null)).toBe(true);
    }
  });

  it('measures how much of the surface was rubbed', () => {
    const pixels = (alpha: (pixel: number) => number, count = 700) => {
      const data = new Uint8ClampedArray(count * 4);
      for (let pixel = 0; pixel < count; pixel += 1) data[pixel * 4 + 3] = alpha(pixel);
      return data;
    };
    expect(scratchedPercent(pixels(() => 0))).toBe(0);
    expect(scratchedPercent(pixels(() => 255))).toBe(100);
    // A faint brush edge does not count as rubbed.
    expect(scratchedPercent(pixels(() => 60))).toBe(0);
    expect(scratchedPercent(pixels((pixel) => (pixel < 350 ? 255 : 0)))).toBe(50);
    expect(scratchedPercent(new Uint8ClampedArray(0))).toBe(0);
  });
});
