import { describe, expect, it } from 'vitest';
import {
  CLEAN_CANVAS_MS,
  CUT_MS,
  EXIT_SAFETY_MS,
  initialPhase,
  phaseDeadline,
  type PhaseEvent,
  phaseReducer,
  type PhaseState,
} from './phases';

const COUNT = 4;
const timings = { visibleAfterMs: 2400, exitMs: 450 };
const run = (state: PhaseState, ...events: PhaseEvent[]) =>
  events.reduce((current, event) => phaseReducer(COUNT, current, event), state);
const visible = run(initialPhase, { type: 'entered', token: 0 });

describe('phases of a memory', () => {
  it('enters, becomes visible, leaves, clears the canvas and mounts the next one', () => {
    expect(initialPhase.phase).toBe('on');
    expect(visible).toMatchObject({ phase: 'vis', index: 0 });

    const leaving = run(visible, { type: 'navigate', target: 1 });
    expect(leaving).toMatchObject({ phase: 'off', index: 0, target: 1 });

    const clean = run(leaving, { type: 'exited', token: leaving.token });
    expect(clean).toMatchObject({ phase: 'gap', index: 0, target: 1 });

    const next = run(clean, { type: 'mount', token: clean.token });
    expect(next).toMatchObject({ phase: 'on', index: 1, target: null, mounts: 1 });
  });

  it('cuts a memory that is still entering, without the exit and the clean canvas', () => {
    const cut = run(initialPhase, { type: 'navigate', target: 1 });
    expect(cut).toMatchObject({ phase: 'cut', index: 0, target: 1 });
    expect(run(cut, { type: 'exited', token: cut.token })).toBe(cut);
    expect(run(cut, { type: 'mount', token: cut.token })).toMatchObject({ phase: 'on', index: 1 });
  });

  it('ignores a press while a memory is leaving, so two exits never overlap', () => {
    const leaving = run(visible, { type: 'navigate', target: 1 });
    expect(run(leaving, { type: 'navigate', target: 2 })).toBe(leaving);
    const clean = run(leaving, { type: 'exited', token: leaving.token });
    expect(run(clean, { type: 'navigate', target: 2 })).toBe(clean);
    const cut = run(initialPhase, { type: 'navigate', target: 1 });
    expect(run(cut, { type: 'navigate', target: 3 })).toBe(cut);
  });

  it('ignores a memory that does not exist', () => {
    for (const target of [-1, COUNT, 1.5, Number.NaN]) {
      expect(run(visible, { type: 'navigate', target })).toBe(visible);
    }
  });

  it('can go back, and can mount the same memory again to replay it', () => {
    // A mount that arrives while the memory is still leaving changes nothing.
    const leaving = run(visible, { type: 'navigate', target: 1 });
    expect(run(leaving, { type: 'mount', token: leaving.token })).toBe(leaving);
    const atSecond = run(
      visible,
      { type: 'navigate', target: 1 },
      { type: 'exited', token: 1 },
      { type: 'mount', token: 1 },
      { type: 'entered', token: 2 },
    );
    expect(atSecond).toMatchObject({ phase: 'vis', index: 1 });
    expect(run(atSecond, { type: 'navigate', target: 0 })).toMatchObject({
      phase: 'off',
      target: 0,
    });
    expect(run(atSecond, { type: 'navigate', target: 1 })).toMatchObject({
      phase: 'off',
      target: 1,
    });
  });

  it('lets only the first of two endings act: a late timer finds another token', () => {
    const leaving = run(visible, { type: 'navigate', target: 1 });
    const clean = run(leaving, { type: 'exited', token: leaving.token });
    // The safety timer of the same exit fires after the animations already reported.
    expect(run(clean, { type: 'exited', token: leaving.token })).toBe(clean);
    const mounted = run(clean, { type: 'mount', token: clean.token });
    expect(run(mounted, { type: 'mount', token: clean.token })).toBe(mounted);
    // The entrance timer of the first memory fires after the second one was mounted.
    expect(run(mounted, { type: 'entered', token: 0 })).toBe(mounted);
    expect(run(mounted, { type: 'entered', token: mounted.token }).phase).toBe('vis');
  });

  it('says what ends each phase when nothing else does', () => {
    expect(phaseDeadline(initialPhase, timings)).toEqual({
      afterMs: timings.visibleAfterMs,
      event: { type: 'entered', token: 0 },
    });
    expect(phaseDeadline(visible, timings)).toBeNull();
    const leaving = run(visible, { type: 'navigate', target: 1 });
    expect(phaseDeadline(leaving, timings)).toEqual({
      afterMs: timings.exitMs + EXIT_SAFETY_MS,
      event: { type: 'exited', token: leaving.token },
    });
    const clean = run(leaving, { type: 'exited', token: leaving.token });
    expect(phaseDeadline(clean, timings)?.afterMs).toBe(CLEAN_CANVAS_MS);
    const cut = run(initialPhase, { type: 'navigate', target: 1 });
    expect(phaseDeadline(cut, timings)).toEqual({
      afterMs: CUT_MS,
      event: { type: 'mount', token: cut.token },
    });
  });
});
