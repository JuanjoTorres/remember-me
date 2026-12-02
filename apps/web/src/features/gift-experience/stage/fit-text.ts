/**
 * Keeps what a creator wrote inside the place the design gives it, whatever they wrote. The
 * compositions were drawn with a sentence or two; a real message can be a poem of sixteen lines.
 * Rather than guess how much fits, the text is measured once it is laid out and, only if it runs
 * past its place, shrunk by just what it needs.
 *
 * A direction marks a text with `data-kd-fit`: empty to stay inside the stage, or a selector of
 * the ancestor that must contain it (the card of a postcard). `data-kd-fit-margin` asks for more
 * room under it, and `data-kd-fit-box` says it is a box whose height the design may fix, whose
 * content must then fit inside it (the card under a scratch surface).
 */

/** Space kept between the text and the bottom of what contains it, in stage pixels. */
const MARGIN = 14;
/** The same for a text that only has to stay inside the stage. */
const STAGE_MARGIN = 30;
/** The text is never shrunk below this share of its designed size. */
export const MIN_FIT = 0.45;

/** Where an element ends, in the pixels of an ancestor it is laid out in, whatever is animating. */
function bottomWithin(element: HTMLElement, ancestor: HTMLElement): number | null {
  let top = 0;
  let node: HTMLElement | null = element;
  // Offsets are positions in the layout: transforms of an entrance in progress do not move them.
  while (node && node !== ancestor) {
    top += node.offsetTop;
    const parent: Element | null = node.offsetParent;
    if (!(parent instanceof HTMLElement)) return null;
    // The ancestor is skipped when it is not a positioned box of its own.
    if (parent !== ancestor && parent.contains(ancestor)) {
      return top - ancestor.offsetTop + element.offsetHeight;
    }
    node = parent;
  }
  return top + element.offsetHeight;
}

/** The boxes of a memory that centre their pieces in a column: a composition, a trivia. */
const COLUMN = '.cp, .tv';

/**
 * By how much a column is taller than the room it has, in stage pixels: 0 when it fits. A column
 * centres its pieces, so what does not fit is cut at both ends.
 */
function columnOverflow(column: HTMLElement): number {
  const style = getComputedStyle(column);
  if (style.display !== 'flex') return 0;
  const pieces = [...column.children].filter(
    (piece): piece is HTMLElement =>
      piece instanceof HTMLElement &&
      piece.offsetHeight > 0 &&
      getComputedStyle(piece).position !== 'absolute',
  );
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  if (!first || !last) return 0;
  const taken = last.offsetTop + last.offsetHeight - first.offsetTop;
  const room = column.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  return Math.max(0, taken - room);
}

/** Whether a text is one of the pieces a column lays out, or inside one. */
function inColumn(text: HTMLElement, column: HTMLElement): boolean {
  for (let node: HTMLElement | null = text; node && node !== column; node = node.parentElement) {
    if (getComputedStyle(node).position === 'absolute') return false;
  }
  return true;
}

/** Lengths of an element that `zoom` would scale with it, and that must stay where they are. */
const PLACED = ['left', 'top'] as const;

/** Steps of the search for the largest scale that fits: precise to about a hundredth. */
const SEARCH_STEPS = 7;

/** What is known of a text at its designed size, before anything is tried on it. */
interface Measured {
  text: HTMLElement;
  /** Width of its box, borders and padding included. */
  width: number;
  /** What of that width is padding and border, which `zoom` shrinks with the text. */
  frame: number;
  height: number;
  /** Where it starts within what must contain it, and where that ends; `null` in a column. */
  top: number | null;
  limit: number;
  absolute: boolean;
  /**
   * Its height is set by the design and what it holds is taller (the card under a scratch
   * surface): there it is the content that must fit the box, not the box that must end somewhere.
   */
  fixedHeight: boolean;
}

/** The width to write on a text so that, shrunk to `scale`, its box is as wide as designed. */
function widthAt(measured: Measured, scale: number): string {
  return `${Math.max(1, measured.width / scale - measured.frame)}px`;
}

/**
 * How tall a text is once shrunk to `scale`, in the pixels of the stage. A smaller text has more
 * room for each of its lines, so it is laid out again at the width it will have and read there:
 * computing it from its height at full size would shrink a text that wraps more than it needs.
 */
function heightAt(measured: Measured, scale: number): number {
  measured.text.style.width = widthAt(measured, scale);
  return measured.text.offsetHeight * scale;
}

/** How tall the pieces a box lays out are together, in its own pixels. */
function contentHeight(box: HTMLElement): number {
  const pieces = [...box.children].filter(
    (piece): piece is HTMLElement =>
      piece instanceof HTMLElement &&
      piece.offsetHeight > 0 &&
      getComputedStyle(piece).position !== 'absolute',
  );
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  return first && last ? last.offsetTop + last.offsetHeight - first.offsetTop : 0;
}

/** The room a box has for its pieces, in its own pixels. */
function innerHeight(box: HTMLElement): number {
  const style = getComputedStyle(box);
  return box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
}

/**
 * Whether what a box of fixed height holds fits in it once shrunk to `scale`. The box keeps its
 * designed size on the stage, so in its own pixels it is larger by as much as it is shrunk.
 */
function contentFitsAt(measured: Measured, scale: number): boolean {
  const { text } = measured;
  text.style.width = widthAt(measured, scale);
  text.style.height = `${measured.height / scale}px`;
  return contentHeight(text) <= innerHeight(text) + 0.5;
}

/** The largest scale, from `MIN_FIT` to 1, at which `fits` holds; `fits` gets smaller-is-easier. */
export function largestScale(fits: (scale: number) => boolean): number {
  if (fits(1)) return 1;
  let low = MIN_FIT;
  let high = 1;
  for (let step = 0; step < SEARCH_STEPS; step += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * Fits every marked text of the memory on stage. Safe to call again: it starts from scratch.
 *
 * Texts that share a column are shrunk together until the column fits: a trivia with a long
 * question, long answers and a long message gives a little of each.
 */
export function fitTexts(stage: HTMLElement): void {
  const texts = [...stage.querySelectorAll<HTMLElement>('[data-kd-fit]')];
  for (const text of texts) {
    text.style.zoom = '';
    text.style.removeProperty('width');
    text.style.removeProperty('height');
    for (const length of PLACED) text.style.removeProperty(length);
  }
  // Everything is read before anything is tried, at the designed size.
  const measured = texts.map((text): Measured => {
    const selector = text.dataset.kdFit;
    const container = (selector ? text.closest<HTMLElement>(selector) : null) ?? stage;
    const style = getComputedStyle(text);
    const bottom = bottomWithin(text, container);
    // What contains a text inside the stage has padding of its own under it (a paper label);
    // a text may also ask for another margin, for what the design puts under it.
    const asked = text.dataset.kdFitMargin === undefined ? NaN : Number(text.dataset.kdFitMargin);
    const margin =
      Number.isFinite(asked) && asked >= 0 ? asked : container === stage ? STAGE_MARGIN : MARGIN;
    return {
      text,
      width: text.offsetWidth,
      frame:
        style.boxSizing === 'border-box'
          ? 0
          : parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight) +
            parseFloat(style.borderLeftWidth) +
            parseFloat(style.borderRightWidth),
      height: text.offsetHeight,
      top: bottom === null ? null : bottom - text.offsetHeight,
      limit: container.clientHeight - margin,
      absolute: style.position === 'absolute',
      // Only a box that says so: guessing it from the sizes took a line of large letters, whose
      // glyphs are taller than their line, for a box that overflows.
      fixedHeight:
        text.dataset.kdFitBox !== undefined && contentHeight(text) > innerHeight(text) + 0.5,
    };
  });

  const scales = new Map<HTMLElement, number>();
  // Columns first: their texts give way together, by as much as the column is over.
  const columns = new Map<HTMLElement, Measured[]>();
  for (const one of measured) {
    const column = one.text.closest<HTMLElement>(COLUMN);
    if (column && inColumn(one.text, column)) {
      columns.set(column, [...(columns.get(column) ?? []), one]);
    }
  }
  for (const [column, members] of columns) {
    const over = columnOverflow(column);
    if (over === 0) continue;
    const room = members.reduce((sum, one) => sum + one.height, 0) - over;
    const scale = largestScale(
      (candidate) => members.reduce((sum, one) => sum + heightAt(one, candidate), 0) <= room,
    );
    for (const one of members) scales.set(one.text, scale);
  }
  // Then each of the others against where it must end. A text of a column is settled by its
  // column: where it sat while the column was over says nothing of where it sits once it fits.
  const inColumns = new Set([...columns.values()].flat());
  for (const one of measured) {
    if (inColumns.has(one) || one.top === null) continue;
    const { top, limit } = one;
    scales.set(
      one.text,
      one.fixedHeight
        ? largestScale((candidate) => contentFitsAt(one, candidate))
        : largestScale((candidate) => top + heightAt(one, candidate) <= limit),
    );
  }

  for (const one of measured) {
    const scale = scales.get(one.text) ?? 1;
    one.text.style.removeProperty('width');
    one.text.style.removeProperty('height');
    if (scale === 1) continue;
    // A text placed by the design (the writing of a postcard, the card of a prize) keeps its
    // corner and its width: `zoom` scales those lengths too, so they are written larger by as
    // much as it shrinks them. A text in the flow takes the width of its place by itself.
    if (one.absolute) {
      const style = getComputedStyle(one.text);
      for (const length of PLACED) {
        const designed = parseFloat(style[length]);
        if (Number.isFinite(designed)) one.text.style.setProperty(length, `${designed / scale}px`);
      }
      one.text.style.width = widthAt(one, scale);
    }
    if (one.fixedHeight) one.text.style.height = `${one.height / scale}px`;
    one.text.style.zoom = scale.toFixed(3);
  }
}
