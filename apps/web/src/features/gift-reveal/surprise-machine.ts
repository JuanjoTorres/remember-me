import type { RevealTemplate } from '@remember-me/shared-types';

/**
 * The steps of the four surprises of the Design System, without React and without styles: what
 * each gesture does, how long each step lasts and which classes the stage carries meanwhile
 * (`docs/design-system/MOTION_SYSTEM.md`, "Surprise"; timings from the `Sorpresas` board).
 */
export type SurpriseKind = 'env' | 'box' | 'scr' | 'pass';

export const SURPRISE_KIND: Readonly<Record<RevealTemplate, SurpriseKind>> = {
  BASIC: 'env',
  GIFT_BOX: 'box',
  SCRATCH_CARD: 'scr',
  TICKET: 'pass',
};

export interface SurpriseState {
  /** How far the opening has gone, 0 to 3. */
  step: number;
  /** The prize is out. */
  done: boolean;
  /** A tap has just landed on the box: it answers for a moment. */
  tick: boolean;
  /** Share of the surface scratched so far, 0 to 100. */
  percent: number;
}

export const initialSurprise: SurpriseState = { step: 0, done: false, tick: false, percent: 0 };

/** Milliseconds after the gesture at which each thing happens. */
export const SURPRISE_TIMINGS = {
  /** Envelope: one tap starts the whole sequence. */
  envelope: { seal: 0, flap: 320, letter: 980, done: 1750 },
  /** Box: three taps; the answer to each lasts `tick`, and the third opens it after `done`. */
  box: { tick: 340, done: 750 },
  /** Boarding pass: the stub comes off, the letters flip, the stamp lands, the prize comes out. */
  pass: { flipStart: 520, flipEvery: 95, flips: 15, stamp: 380, done: 1250 },
  /** The shortcut for whoever cannot make the gesture. */
  skip: 150,
} as const;

/** Share of the surface that must be scratched for the rest to give way. */
export const SCRATCH_DONE_PERCENT = 50;
/** Taps the box needs. */
export const BOX_TAPS = 3;
/** How far the stub must be dragged, in stage pixels, to come off; and how far it can go. */
export const STUB_TEAR_DISTANCE = 90;
export const STUB_MAX_DISTANCE = 230;

/** Step at which each surprise shows itself opened, for the shortcut. */
export const OPENED_STEP: Readonly<Record<SurpriseKind, number>> = {
  env: 3,
  box: 3,
  scr: 0,
  pass: 3,
};

/** Classes of the stage for a surprise: its kind, its steps so far, and whether it has a photo. */
export function surpriseClasses(
  kind: SurpriseKind,
  state: SurpriseState,
  hasPhoto: boolean,
): string {
  const classes = [`xm-${kind}`];
  if (state.done) classes.push('done');
  if (!hasPhoto) classes.push('nf');
  if (state.tick) classes.push('tk');
  for (let step = 1; step <= state.step; step += 1) classes.push(`s${step}`);
  return classes.join(' ');
}

const FLAP_MIN = 3;
const FLAP_MAX = 8;

/**
 * The word the split-flap of the boarding pass spells. The design wrote a fixed destination; a
 * real gift has a headline ("We are going to Lisbon"), whose last word is the destination more
 * often than not. A headline whose last word does not fit the board gives `fallback`.
 */
export function flapWord(headline: string, fallback: string, locale?: string): string {
  const last = headline.trim().split(/\s+/).pop() ?? '';
  const letters = last.replace(/[^\p{L}]/gu, '').toLocaleUpperCase(locale);
  return letters.length >= FLAP_MIN && letters.length <= FLAP_MAX ? letters : fallback;
}

const FLAP_POOL = 'ABCDEFGHIJKLMNOPRSTUVZ';

export interface FlapCell {
  char: string;
  /** `null` once the letter has settled; otherwise which of the two flip frames it is on. */
  flip: 0 | 1 | null;
}

/** The board before anything happens: one question mark per letter. */
export function hiddenFlap(word: string): FlapCell[] {
  return [...word].map(() => ({ char: '?', flip: null }));
}

/**
 * The board at flip number `flip`: letters settle from left to right, and the ones still turning
 * show a random letter. At `SURPRISE_TIMINGS.pass.flips` every letter of an eight-letter word has
 * settled.
 */
export function flapAt(word: string, flip: number, random: () => number = Math.random): FlapCell[] {
  const letters = [...word];
  // The design settles six letters over fifteen flips; longer words settle faster to end with it.
  const pace = Math.min(1.6, (SURPRISE_TIMINGS.pass.flips - 5) / Math.max(1, letters.length - 1));
  return letters.map((char, index) =>
    flip >= 5 + index * pace
      ? { char, flip: null }
      : {
          char: FLAP_POOL[Math.floor(random() * FLAP_POOL.length)] ?? '?',
          flip: (flip % 2) as 0 | 1,
        },
  );
}

/** Share of a scratch mask that has been rubbed, 0 to 100, sampling one pixel in seven. */
export function scratchedPercent(rgba: Uint8ClampedArray): number {
  let rubbed = 0;
  let sampled = 0;
  for (let alpha = 3; alpha < rgba.length; alpha += 4 * 7) {
    sampled += 1;
    if ((rgba[alpha] ?? 0) > 90) rubbed += 1;
  }
  return sampled === 0 ? 0 : Math.round((100 * rubbed) / sampled);
}
