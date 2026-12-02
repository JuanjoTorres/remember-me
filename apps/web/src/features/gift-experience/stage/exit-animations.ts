/**
 * Knowing when a memory has really left the stage. The motion system forbids trusting a fixed
 * wait: the exit is over when the exit animations and the transitions of the stage say so
 * (`docs/design-system/MOTION_SYSTEM.md`, "Navigation contract").
 */

/**
 * Keyframes that take a piece off the stage, as named in the ported stylesheets. Some belong to
 * the stylesheets of the directions that are not ported yet (B and C). `apps/web/test/design-css.test.ts`
 * fails if a ported stylesheet plays, on exit, a keyframe that is not here.
 */
export const EXIT_ANIMATION_NAMES: ReadonlySet<string> = new Set(
  [
    'out',
    'outc',
    'cpout',
    'iris',
    'wipe',
    'wipeu',
    'dr',
    'a4b',
    'msgwr',
    'hwout',
    'b0up',
    // Holds the text of B's cover in place while its tag is pulled up: part of the exit.
    'b0stay',
    // The lines that join the three photos of C's constellation are undrawn on leaving.
    'c8un',
    'b4close',
  ].map((name) => `kd-${name}`),
);

type MaybeCssAnimation = Animation & { animationName?: string; transitionProperty?: string };

/** Ambient loops never finish and entrances are not what is being waited for: only exits count. */
export function isExit(animation: MaybeCssAnimation): boolean {
  if (typeof animation.transitionProperty === 'string') return true;
  return (
    typeof animation.animationName === 'string' && EXIT_ANIMATION_NAMES.has(animation.animationName)
  );
}

/**
 * Resolves when every exit running under `stage` has finished or was cancelled. `null` when the
 * browser cannot list animations, so the caller can fall back to the duration.
 */
export function whenExitsFinish(stage: Element): Promise<void> | null {
  if (typeof stage.getAnimations !== 'function') return null;
  const exits = stage.getAnimations({ subtree: true }).filter(isExit);
  return Promise.allSettled(exits.map((animation) => animation.finished)).then(() => undefined);
}
