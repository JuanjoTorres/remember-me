/**
 * The life of a memory on the stage, as the motion system of the Design System defines it
 * (`docs/design-system/MOTION_SYSTEM.md`, section 2). Pure: no timers, no DOM. `useStagePhases`
 * feeds it the events.
 *
 * - `on`: the memory was mounted and its pieces are entering.
 * - `vis`: everything is in place; ambient motion runs and the memory can be used.
 * - `off`: the person moved on from `vis`; every piece leaves.
 * - `cut`: the person moved on while the memory was still entering; it freezes and fades.
 * - `gap`: the clean canvas between two memories, with only the background on screen.
 */
export type Phase = 'on' | 'vis' | 'off' | 'cut' | 'gap';

export interface PhaseState {
  phase: Phase;
  /** The memory on the stage. */
  index: number;
  /** The memory that will be mounted when the current one has left. */
  target: number | null;
  /** Changes on every navigation and on every mount: a timer of an earlier one finds it changed. */
  token: number;
  /** How many memories were mounted before this one. Replaying a memory mounts it again. */
  mounts: number;
}

export type PhaseEvent =
  | { type: 'navigate'; target: number }
  /** The entrances have finished. */
  | { type: 'entered'; token: number }
  /** Every exit animation has finished, or the safety timer gave up waiting. */
  | { type: 'exited'; token: number }
  /** The clean canvas, or the cut, is over: mount the next memory. */
  | { type: 'mount'; token: number };

export const initialPhase: PhaseState = {
  phase: 'on',
  index: 0,
  target: null,
  token: 0,
  mounts: 0,
};

/** How long only the background stays on screen between two memories. */
export const CLEAN_CANVAS_MS = 120;
/** How long a memory interrupted while entering takes to give way to the next. */
export const CUT_MS = 420;
/** Extra wait, past the exit duration, before an exit that never reports its end is given up. */
export const EXIT_SAFETY_MS = 700;

export interface PhaseTimings {
  /** When the longest entrance has finished. */
  visibleAfterMs: number;
  exitMs: number;
}

/** A press is ignored while a memory is leaving: two exits never overlap. */
export function acceptsNavigation(state: PhaseState): boolean {
  return state.phase === 'on' || state.phase === 'vis';
}

export function phaseReducer(count: number, state: PhaseState, event: PhaseEvent): PhaseState {
  switch (event.type) {
    case 'navigate': {
      const { target } = event;
      if (!acceptsNavigation(state)) return state;
      if (!Number.isInteger(target) || target < 0 || target >= count) return state;
      return {
        ...state,
        phase: state.phase === 'on' ? 'cut' : 'off',
        target,
        token: state.token + 1,
      };
    }
    case 'entered':
      return state.phase === 'on' && event.token === state.token
        ? { ...state, phase: 'vis' }
        : state;
    case 'exited':
      return state.phase === 'off' && event.token === state.token
        ? { ...state, phase: 'gap' }
        : state;
    case 'mount':
      if ((state.phase !== 'gap' && state.phase !== 'cut') || event.token !== state.token) {
        return state;
      }
      return {
        phase: 'on',
        index: state.target ?? state.index,
        target: null,
        token: state.token + 1,
        mounts: state.mounts + 1,
      };
  }
}

/**
 * What ends the current phase if nothing else does, and after how long. `vis` ends only when the
 * person navigates. For `off` this is the safety net: the exit normally ends when its animations
 * report it.
 */
export function phaseDeadline(
  state: PhaseState,
  timings: PhaseTimings,
): { afterMs: number; event: PhaseEvent } | null {
  const { token } = state;
  switch (state.phase) {
    case 'on':
      return { afterMs: timings.visibleAfterMs, event: { type: 'entered', token } };
    case 'off':
      return { afterMs: timings.exitMs + EXIT_SAFETY_MS, event: { type: 'exited', token } };
    case 'cut':
      return { afterMs: CUT_MS, event: { type: 'mount', token } };
    case 'gap':
      return { afterMs: CLEAN_CANVAS_MS, event: { type: 'mount', token } };
    case 'vis':
      return null;
  }
}
