import { describe, expect, it } from 'vitest';
import {
  handwriting,
  handwrittenLines,
  letterStep,
  lineDelay,
  voiceStrokes,
  winterNotebookKit,
} from '.';

describe('Cuaderno de Invierno', () => {
  it('writes a message letter by letter, never taking more than 1.6 s for all of it', () => {
    expect(letterStep(20)).toBe(0.028);
    expect(letterStep(280) * 280).toBeCloseTo(1.6);
    expect(letterStep(0)).toBe(0.028);
  });

  it('goes on timing the lines of a postcard at the pace of the first six', () => {
    // The shared stylesheet writes lines 1 to 6 at 1 s, 1.28 s … 2.4 s.
    expect(lineDelay(0)).toBeCloseTo(1);
    expect(lineDelay(5)).toBeCloseTo(2.4);
    expect(lineDelay(6)).toBeCloseTo(2.68);
    expect(lineDelay(12)).toBeCloseTo(4.36);
  });

  it('breaks handwriting into lines at its spaces', () => {
    expect(handwrittenLines('here it snows since Tuesday', 12)).toEqual([
      'here it',
      'snows since',
      'Tuesday',
    ]);
    // A word longer than a line is not cut.
    expect(handwrittenLines('a Supercalifragilistic day', 10)).toEqual([
      'a',
      'Supercalifragilistic',
      'day',
    ]);
    expect(handwrittenLines('   ', 10)).toEqual([]);
  });

  it('keeps the lines a creator broke', () => {
    expect(handwrittenLines('First line\nSecond line here\r\n\nLast', 40)).toEqual([
      'First line',
      'Second line here',
      'Last',
    ]);
  });

  it('writes the postcard at the size of the design while it fits, and smaller when it does not', () => {
    const short = handwriting(
      'For Ana:',
      'Here it snows since Tuesday and I think of you.',
      '— Luis',
    );
    expect(short.className).toBe('');
    expect(short.lines[0]).toBe('For Ana:');
    expect(short.signature).toEqual(['— Luis']);
    expect(short.lines.length + short.signature.length).toBeLessThanOrEqual(6);

    const medium = handwriting('For Ana:', 'A longer message. '.repeat(6).trim(), '— Luis');
    expect(medium.className).toBe('kd-hw-m');

    const text = 'The longest message a card may carry. '.repeat(8).trim().slice(0, 280);
    const long = handwriting('For Ana:', text, '— Luis');
    expect(long.className).toBe('kd-hw-s');
    // Even the longest stays within the lines the card has, and loses nothing.
    expect(long.lines.length + long.signature.length).toBeLessThanOrEqual(13);
    expect(long.lines.slice(1).join(' ')).toBe(text.replace(/\s+/g, ' '));
  });

  it('gives a long name the lines it needs, in the greeting and in the signature', () => {
    const name = 'María de los Ángeles Fernández-Villaverde';
    const written = handwriting(`For ${name}:`, 'See you soon.', `— ${name}`);
    expect(written.lines.length).toBeGreaterThan(2);
    expect(written.signature.length).toBeGreaterThan(1);
    expect(written.lines.join(' ')).toBe(`For ${name}: See you soon.`);
    expect(written.signature.join(' ')).toBe(`— ${name}`);
    // A size is chosen with those lines counted.
    expect(written.className).not.toBe('');
  });

  it('writes the voice from left to right: strokes as tall as it was loud, dashes for what is left', () => {
    const [nothing, waiting] = voiceStrokes([], 0);
    expect(nothing).toBe('');
    expect(waiting.match(/M/g)).toHaveLength(40);

    const [ink, rest] = voiceStrokes([1, 0], 0.03);
    // Two stretches written: a full stroke, then the least one a silence leaves.
    expect(ink).toBe('M4.0,23.0L3.1,163.1M11.2,97.0L11.2,102.5');
    expect(rest.match(/M/g)).toHaveLength(38);

    const [all, none] = voiceStrokes(new Array(40).fill(0.5), 1);
    expect(all.match(/M/g)).toHaveLength(40);
    expect(none).toBe('');
  });

  it('keeps long messages for the polaroid and a card without a photo for the postcard', () => {
    const { compositions } = winterNotebookKit;
    expect(compositions.map((composition) => composition.id)).toEqual([
      'polaroid',
      'window',
      'postcard',
    ]);
    expect(compositions.find((composition) => composition.id === 'polaroid')?.maxText).toBe(280);
    expect(compositions.filter((composition) => composition.photo !== 'required')).toHaveLength(1);
  });
});
