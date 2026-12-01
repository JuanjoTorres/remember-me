import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DIRECTION_STAGE } from '@/features/art-directions/directions';
import { Stage } from './Stage';
import { useStagePhases } from './useStagePhases';

const timings = DIRECTION_STAGE.PAPER_CUT.timings;

/** A CSS animation or transition whose end the test decides. */
function fakeAnimation(kind: { animationName: string } | { transitionProperty: string }) {
  let finish: () => void = () => undefined;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { animation: { ...kind, finished } as unknown as Animation, finish };
}

function Journey({ onReady }: { onReady: (navigate: (target: number) => void) => void }) {
  const { phase, index, mount, hidden, navigate, stageRef } = useStagePhases({ count: 3, timings });
  onReady(navigate);
  return (
    <Stage direction="PAPER_CUT" phase={phase} hidden={hidden} stageRef={stageRef}>
      <p key={mount}>memory {index}</p>
    </Stage>
  );
}

function renderJourney() {
  let navigate: (target: number) => void = () => undefined;
  render(<Journey onReady={(ready) => (navigate = ready)} />);
  const stage = screen.getByTestId('stage');
  return { stage, go: (target: number) => act(() => navigate(target)) };
}
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Stage', () => {
  it('carries the art direction and the phase the way the stylesheets expect', () => {
    render(
      <Stage direction="MIDNIGHT_POST" phase="vis" orientation="H" stateClassName="st-play">
        <p>memory</p>
      </Stage>,
    );
    const stage = screen.getByTestId('stage');
    expect(stage).toHaveClass('stage', 'fo', 'pH', 'th-c', 'vis', 'st-play');
    expect(stage).not.toHaveClass('hid');
    expect(stage.parentElement).toHaveClass('kd');
    expect(stage.parentElement).toHaveAttribute('data-kardoo-theme', 'midnight-post');
    expect(stage).toHaveStyle({ width: '390px', height: '844px' });
  });

  it('shows only the background during the clean canvas, and pauses when hidden', () => {
    const { rerender } = render(
      <Stage direction="PAPER_CUT" phase="gap">
        <p>memory</p>
      </Stage>,
    );
    expect(screen.queryByText('memory')).not.toBeInTheDocument();
    expect(screen.getByTestId('stage').className).toBe('stage fo pV th-a');
    rerender(
      <Stage direction="PAPER_CUT" phase="on" hidden>
        <p>memory</p>
      </Stage>,
    );
    expect(screen.getByText('memory')).toBeInTheDocument();
    expect(screen.getByTestId('stage')).toHaveClass('on', 'hid');
  });

  it('fits the stage to its frame and follows it when it is resized', () => {
    const observers: { notify: () => void; disconnected: boolean }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly entry = { notify: () => this.callback(), disconnected: false };
        constructor(private readonly callback: () => void) {
          observers.push(this.entry);
        }
        observe() {}
        disconnect() {
          this.entry.disconnected = true;
        }
      },
    );
    const { unmount } = render(
      <Stage direction="WINTER_NOTEBOOK" phase="vis">
        <p>memory</p>
      </Stage>,
    );
    const stage = screen.getByTestId('stage');
    const frame = stage.parentElement as HTMLElement;
    const resize = (width: number, height: number) => {
      Object.defineProperty(frame, 'clientWidth', { configurable: true, value: width });
      Object.defineProperty(frame, 'clientHeight', { configurable: true, value: height });
      act(() => observers.forEach((observer) => observer.notify()));
    };

    resize(375, 667);
    expect(frame).toHaveAttribute('data-kd-band', 'compact');
    expect(stage).toHaveStyle({
      width: '390px',
      height: '784px',
      transform: 'translate(-50%, -50%) scale(0.85)',
    });

    resize(820, 1180);
    expect(frame).toHaveAttribute('data-kd-band', 'large');
    expect(stage).toHaveStyle({
      width: '390px',
      height: '844px',
      transform: 'translate(-50%, -50%) scale(1.25)',
    });

    unmount();
    expect(observers.every((observer) => observer.disconnected)).toBe(true);
  });
});

describe('useStagePhases', () => {
  it('becomes visible when the entrances are over, not before', async () => {
    vi.useFakeTimers();
    const { stage } = renderJourney();
    expect(stage).toHaveClass('on');
    await advance(timings.visibleAfterMs - 1);
    expect(stage).toHaveClass('on');
    await advance(1);
    expect(stage).toHaveClass('vis');
  });

  it('waits for the exit animations and transitions, ignoring ambient loops', async () => {
    vi.useFakeTimers();
    const { stage, go } = renderJourney();
    await advance(timings.visibleAfterMs);

    const out = fakeAnimation({ animationName: 'kd-out' });
    const fade = fakeAnimation({ transitionProperty: 'opacity' });
    const ambient = fakeAnimation({ animationName: 'kd-spin' });
    stage.getAnimations = () => [out.animation, fade.animation, ambient.animation];

    go(1);
    expect(stage).toHaveClass('off');
    expect(screen.getByText('memory 0')).toBeInTheDocument();

    // Longer than the exit should take: a fixed wait would already have moved on.
    await advance(timings.exitMs + 100);
    expect(stage).toHaveClass('off');

    out.finish();
    await advance(0);
    expect(stage).toHaveClass('off');
    fade.finish();
    await advance(0);
    // Clean canvas: nothing but the background, then the next memory enters.
    expect(stage.className).toBe('stage fo pV th-a');
    expect(screen.queryByText(/memory/)).not.toBeInTheDocument();
    await advance(120);
    expect(stage).toHaveClass('on');
    expect(screen.getByText('memory 1')).toBeInTheDocument();
  });

  it('gives up on an exit that never reports its end', async () => {
    vi.useFakeTimers();
    const { stage, go } = renderJourney();
    await advance(timings.visibleAfterMs);
    stage.getAnimations = () => [fakeAnimation({ animationName: 'kd-out' }).animation];
    go(1);
    await advance(timings.exitMs + 699);
    expect(stage).toHaveClass('off');
    await advance(1);
    expect(stage.className).toBe('stage fo pV th-a');
    await advance(120);
    expect(screen.getByText('memory 1')).toBeInTheDocument();
  });

  it('trusts the duration where the browser cannot list animations', async () => {
    vi.useFakeTimers();
    const { stage, go } = renderJourney();
    await advance(timings.visibleAfterMs);
    expect(stage.getAnimations).toBeUndefined();
    go(2);
    await advance(timings.exitMs - 1);
    expect(stage).toHaveClass('off');
    await advance(1);
    expect(stage.className).toBe('stage fo pV th-a');
    await advance(120);
    expect(screen.getByText('memory 2')).toBeInTheDocument();
  });

  it('keeps its timer when the caller builds the timings again on every render', async () => {
    vi.useFakeTimers();
    function Restless({ tick }: { tick: number }) {
      const { phase } = useStagePhases({ count: 2, timings: { ...timings } });
      return <p data-tick={tick}>{phase}</p>;
    }
    const { rerender } = render(<Restless tick={0} />);
    for (let tick = 1; tick <= 4; tick += 1) {
      await advance(timings.visibleAfterMs / 4 - 1);
      rerender(<Restless tick={tick} />);
    }
    expect(screen.getByText('on')).toBeInTheDocument();
    await advance(4);
    expect(screen.getByText('vis')).toBeInTheDocument();
  });

  it('cuts a memory that is still entering and ignores presses until the next one is in', async () => {
    vi.useFakeTimers();
    const { stage, go } = renderJourney();
    go(1);
    expect(stage).toHaveClass('cut');
    go(2);
    await advance(419);
    expect(stage).toHaveClass('cut');
    await advance(1);
    expect(stage).toHaveClass('on');
    expect(screen.getByText('memory 1')).toBeInTheDocument();
    // The entrance timer of the first memory must not make the second one visible early.
    await advance(timings.visibleAfterMs - 421);
    expect(stage).toHaveClass('on');
  });

  it('holds the phase while the page is hidden and resumes when it is back', async () => {
    vi.useFakeTimers();
    const { stage } = renderJourney();
    const setHidden = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      act(() => void document.dispatchEvent(new Event('visibilitychange')));
    };
    try {
      setHidden(true);
      expect(stage).toHaveClass('on', 'hid');
      await advance(timings.visibleAfterMs * 3);
      expect(stage).toHaveClass('on');
      setHidden(false);
      expect(stage).not.toHaveClass('hid');
      await advance(timings.visibleAfterMs);
      expect(stage).toHaveClass('vis');
    } finally {
      setHidden(false);
    }
  });

  it('skips the waits when the person asked for reduced motion', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { stage, go } = renderJourney();
    await advance(0);
    expect(stage).toHaveClass('vis');
    stage.getAnimations = () => [];
    go(1);
    // Nothing is animating, so the exit is over at once; the clean canvas is still shown.
    await advance(0);
    expect(stage.className).toBe('stage fo pV th-a');
    await advance(120);
    expect(screen.getByText('memory 1')).toBeInTheDocument();
    await advance(0);
    expect(stage).toHaveClass('vis');
  });
});
