/**
 * Keeps what a creator wrote inside the place the design gives it, whatever they wrote. The
 * compositions were drawn with a sentence or two; a real message can be a poem of sixteen lines.
 * Rather than guess how much fits, the text is measured once it is laid out and, only if it runs
 * past its place, shrunk by just what it needs.
 *
 * A direction marks a text with `data-kd-fit`: empty to stay inside the stage, or a selector of
 * the ancestor that must contain it (the card of a postcard).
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

/**
 * The scale a text needs to end by `limit` when it now ends at `bottom` and is `height` tall:
 * 1 when it already fits, never less than `MIN_FIT`. Pure.
 */
export function fitScale(height: number, bottom: number, limit: number): number {
  if (height <= 0 || bottom <= limit) return 1;
  const room = height - (bottom - limit);
  return Math.max(MIN_FIT, Math.min(1, room / height));
}

/**
 * By how much the column a text is part of is taller than the room it has, in stage pixels: 0
 * when it fits or when the text is not in such a column. The column is the composition's own box
 * (`.cp`), which centres its pieces, so what does not fit is cut at both ends.
 */
function columnOverflow(text: HTMLElement): number {
  const column = text.closest<HTMLElement>('.cp');
  if (!column) return 0;
  const style = getComputedStyle(column);
  if (style.display !== 'flex') return 0;
  const pieces = [...column.children].filter(
    (piece): piece is HTMLElement =>
      piece instanceof HTMLElement && getComputedStyle(piece).position !== 'absolute',
  );
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  if (!first || !last || !pieces.some((piece) => piece.contains(text))) return 0;
  const taken = last.offsetTop + last.offsetHeight - first.offsetTop;
  const room = column.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  return Math.max(0, taken - room);
}

/** Lengths of an element that `zoom` would scale with it, and that must stay where they are. */
const PLACED = ['left', 'top', 'width'] as const;

/** Fits every marked text of the memory on stage. Safe to call again: it starts from scratch. */
export function fitTexts(stage: HTMLElement): void {
  for (const text of stage.querySelectorAll<HTMLElement>('[data-kd-fit]')) {
    const selector = text.dataset.kdFit;
    const container = (selector ? text.closest<HTMLElement>(selector) : null) ?? stage;
    // Measured once, at its designed size: browsers disagree on whether the sizes they report
    // for a zoomed element are zoomed, so nothing is read back after shrinking it.
    text.style.zoom = '';
    for (const length of PLACED) text.style.removeProperty(length);
    const bottom = bottomWithin(text, container);
    if (bottom === null) continue;
    // What contains a text inside the stage has padding of its own under it (a paper label).
    const margin = container === stage ? STAGE_MARGIN : MARGIN;
    const scale = Math.min(
      fitScale(text.offsetHeight, bottom, container.clientHeight - margin),
      // A text in a centred column pushes what is above it off the top as much as it runs past
      // the bottom: there it is the column that must fit, not only where the text ends.
      fitScale(text.offsetHeight, text.offsetHeight + columnOverflow(text), text.offsetHeight),
    );
    if (scale === 1) continue;
    // A text placed by the design (the writing of a postcard) keeps its corner and its column:
    // `zoom` scales those lengths too, so they are written larger by as much as it shrinks them.
    const style = getComputedStyle(text);
    if (style.position === 'absolute') {
      for (const length of PLACED) {
        const designed = parseFloat(style[length]);
        if (Number.isFinite(designed)) text.style.setProperty(length, `${designed / scale}px`);
      }
    }
    text.style.zoom = scale.toFixed(3);
  }
}
