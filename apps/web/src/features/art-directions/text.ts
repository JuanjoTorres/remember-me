/**
 * What every direction needs to know about the texts a creator writes: they may hold line breaks,
 * emoji made of several code points, and names much longer than the ones the design was drawn with.
 */

/**
 * The letters of a text as a reader sees them: an emoji with its skin tone, a flag or a family is
 * one, though it is several code points. Splitting such a sequence across elements breaks it.
 */
export function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return [...text];
}

/** Class for a title by its length, so that a long name steps the type down instead of running out. */
export function titleSize(text: string): '' | 'kd-title-m' | 'kd-title-s' {
  const longest = Math.max(0, ...text.split(/\s+/).map((word) => word.length));
  if (text.length > 30 || longest > 16) return 'kd-title-s';
  if (text.length > 16 || longest > 10) return 'kd-title-m';
  return '';
}
