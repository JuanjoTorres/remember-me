'use client';

import { type RefObject, useCallback, useEffect, useReducer, useRef } from 'react';
import {
  initialPhase,
  type Phase,
  phaseDeadline,
  type PhaseEvent,
  phaseReducer,
  type PhaseState,
  type PhaseTimings,
} from '../engine/phases';
import { whenExitsFinish } from './exit-animations';
import { useDocumentHidden, useReducedMotion } from './media';

export interface StagePhases {
  phase: Phase;
  /** The memory to render. Nothing is rendered during the clean canvas (`gap`). */
  index: number;
  /** Changes every time a memory is mounted, also when the same one is replayed: use it as key. */
  mount: number;
  /** The page is in the background: animations and sound are paused. */
  hidden: boolean;
  /** Asks to leave for another memory. Ignored while one is already leaving. */
  navigate: (target: number) => void;
  /** Goes on the stage element, whose animations tell when an exit is over. */
  stageRef: RefObject<HTMLDivElement | null>;
}

const INSTANT: PhaseTimings = { visibleAfterMs: 0, exitMs: 0 };

/**
 * Runs the phases of the memory on the stage: arms the timer that ends each phase, and ends an
 * exit when its animations finish. Every timer is cleared on navigation and on unmount, and a
 * timer of an earlier navigation cannot act on a later one (the reducer checks its token).
 */
export function useStagePhases({
  count,
  timings,
}: {
  count: number;
  timings: PhaseTimings;
}): StagePhases {
  const [state, dispatch] = useReducer(
    (current: PhaseState, event: PhaseEvent) => phaseReducer(count, current, event),
    initialPhase,
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hidden = useDocumentHidden();
  // With reduced motion the stylesheets make every animation instant: nothing to wait for.
  const reducedMotion = useReducedMotion();
  const { visibleAfterMs, exitMs } = reducedMotion ? INSTANT : timings;

  useEffect(() => {
    // Paused with the animations; the wait starts again when the page is back.
    if (hidden) return;
    const deadline = phaseDeadline(state, { visibleAfterMs, exitMs });
    if (!deadline) return;

    let live = true;
    const timers = [setTimeout(() => dispatch(deadline.event), deadline.afterMs)];
    if (state.phase === 'off') {
      const exited: PhaseEvent = { type: 'exited', token: state.token };
      const exits = stageRef.current ? whenExitsFinish(stageRef.current) : null;
      if (exits) {
        void exits.then(() => {
          if (live) dispatch(exited);
        });
      } else {
        // A browser that cannot list animations: trust the duration of the exit.
        timers.push(setTimeout(() => dispatch(exited), exitMs));
      }
    }
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
    // The durations, not the object that carries them: a caller may build it on every render.
  }, [state, visibleAfterMs, exitMs, hidden]);

  const navigate = useCallback((target: number) => dispatch({ type: 'navigate', target }), []);

  return {
    phase: state.phase,
    index: state.index,
    mount: state.mounts,
    hidden,
    navigate,
    stageRef,
  };
}
