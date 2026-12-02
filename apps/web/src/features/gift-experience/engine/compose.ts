import type { ImageMeta, PhotoShot } from '@remember-me/shared-types';

/**
 * Chooses the composition of each photo card from what the API measured in the photo: the shot
 * (when faces were looked for), the orientation and how much text goes with it. Pure and deterministic, so the server and the
 * browser choose the same and a gift always looks the same.
 */
export type Orientation = 'portrait' | 'landscape' | 'square';

/** What a composition of an art direction is good at. Declared by the direction, read here. */
export interface CompositionSpec {
  id: string;
  /** How well it suits each kind of shot, from 0 to 1. A shot it does not name counts as 0.5. */
  shots: Partial<Record<PhotoShot, number>>;
  /** How well it suits each photo orientation, from 0 to 1. One it does not name counts as 0.5. */
  orientations: Partial<Record<Orientation, number>>;
  /** Longest text, in characters, it holds without crowding. */
  maxText: number;
  /** Whether it works for a card with a photo, without one, or both. */
  photo: 'required' | 'none' | 'optional';
}

export interface ComposableCard {
  id: string;
  hasPhoto: boolean;
  imageMeta: ImageMeta | null;
  textLength: number;
}

/** A photo within 8 % of square is treated as square. */
const SQUARE_TOLERANCE = 0.08;

export function orientationOf(size: { width: number; height: number }): Orientation {
  const ratio = size.width / size.height;
  if (Math.abs(ratio - 1) <= SQUARE_TOLERANCE) return 'square';
  return ratio > 1 ? 'landscape' : 'portrait';
}

const NEUTRAL = 0.5;
/** Text that does not fit weighs more than any preference of shot and orientation together. */
const CROWDED_PENALTY = 3;

/** FNV-1a. Only used to break ties the same way everywhere. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

function eligible(card: ComposableCard, spec: CompositionSpec): boolean {
  if (spec.photo === 'optional') return true;
  return card.hasPhoto ? spec.photo === 'required' : spec.photo === 'none';
}

export function score(card: ComposableCard, spec: CompositionSpec): number {
  const crowded = card.textLength > spec.maxText ? CROWDED_PENALTY : 0;
  if (!card.imageMeta) return -crowded;
  // Without a subject only the orientation speaks.
  const subject = card.imageMeta.subject;
  const shot = subject ? (spec.shots[subject.shot] ?? NEUTRAL) : NEUTRAL;
  const orientation = spec.orientations[orientationOf(card.imageMeta)] ?? NEUTRAL;
  return shot + orientation - crowded;
}

/**
 * The composition of each card, in order; `null` when the direction has none for that card.
 *
 * - Compositions that hold the card's text come first; among them, two cards in a row never get
 *   the same one if the direction has another that fits.
 * - A card whose photo was not measured takes its turn in a plain rotation, so older gifts and
 *   photos the editor could not analyse still vary.
 * - Equal scores are settled by the card id, not by chance.
 */
export function pickCompositions(
  cards: readonly ComposableCard[],
  specs: readonly CompositionSpec[],
): (string | null)[] {
  let previous: string | null = null;
  let turn = 0;
  return cards.map((card) => {
    const fitting = specs.filter((spec) => eligible(card, spec));
    // Text comes first: among the compositions that hold it. Only when none does are all of them
    // considered. Not repeating the previous one comes after that, so a second long message in a
    // row repeats the composition made for long text rather than crowd another.
    const roomy = fitting.filter((spec) => card.textLength <= spec.maxText);
    // A text no composition holds goes to the one with the most room for it.
    const most = Math.max(...fitting.map((spec) => spec.maxText));
    const pool = roomy.length > 0 ? roomy : fitting.filter((spec) => spec.maxText === most);
    const fresh = pool.filter((spec) => spec.id !== previous);
    const candidates = fresh.length > 0 ? fresh : pool;
    if (candidates.length === 0) return null;

    const scored = candidates.map((spec) => ({ spec, value: score(card, spec) }));
    const best = Math.max(...scored.map((entry) => entry.value));
    const top = scored.filter((entry) => entry.value === best).map((entry) => entry.spec);

    let chosen: CompositionSpec | undefined;
    if (card.imageMeta) {
      chosen = [...top].sort(
        (a, b) =>
          // Equal hashes fall back to the ids compared as plain text, which no locale changes.
          hash(`${card.id}:${a.id}`) - hash(`${card.id}:${b.id}`) || (a.id < b.id ? -1 : 1),
      )[0];
    } else {
      // Rotation in the order the direction lists its compositions, skipping the ones ruled out.
      for (let step = 0; step < fitting.length && !chosen; step += 1) {
        const spec = fitting[(turn + step) % fitting.length];
        if (spec && top.includes(spec)) {
          chosen = spec;
          turn += step + 1;
        }
      }
    }
    previous = chosen?.id ?? null;
    return previous;
  });
}
