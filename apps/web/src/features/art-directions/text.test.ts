import { describe, expect, it } from 'vitest';
import { graphemes, titleSize } from './text';

describe('texts a creator writes', () => {
  it('keeps an emoji made of several code points in one piece', () => {
    expect(graphemes('ab')).toEqual(['a', 'b']);
    // A heart with its variation selector, a flag, a thumbs-up with a skin tone, a family.
    for (const emoji of ['❤️', '🇪🇸', '👍🏽', '👨‍👩‍👧']) {
      expect([...emoji].length).toBeGreaterThan(1);
      expect(graphemes(`a${emoji}b`)).toEqual(['a', emoji, 'b']);
    }
    expect(graphemes('a\nb')).toEqual(['a', '\n', 'b']);
    expect(graphemes('')).toEqual([]);
  });

  it('steps a title down for a long name or a long word', () => {
    expect(titleSize('For Ana')).toBe('');
    expect(titleSize('With love, Sarah')).toBe('');
    expect(titleSize('For María del Carmen')).toBe('kd-title-m');
    expect(titleSize('For Maximiliano')).toBe('kd-title-m');
    expect(titleSize('For María de los Ángeles Fernández')).toBe('kd-title-s');
    expect(titleSize('For Wolfeschlegelsteinhausen')).toBe('kd-title-s');
  });
});
