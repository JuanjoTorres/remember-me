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

/** Fits every marked text of the memory on stage. Safe to call again: it starts from scratch. */
export function fitTexts(stage: HTMLElement): void {
  for (const text of stage.querySelectorAll<HTMLElement>('[data-kd-fit]')) {
    const selector = text.dataset.kdFit;
    const container = (selector ? text.closest<HTMLElement>(selector) : null) ?? stage;
    // Measured once, at its designed size: browsers disagree on whether the sizes they report
    // for a zoomed element are zoomed, so nothing is read back after shrinking it.
    text.style.zoom = '';
    const bottom = bottomWithin(text, container);
    if (bottom === null) continue;
    const scale = fitScale(text.offsetHeight, bottom, container.clientHeight - MARGIN);
    if (scale < 1) text.style.zoom = scale.toFixed(3);
  }
}
