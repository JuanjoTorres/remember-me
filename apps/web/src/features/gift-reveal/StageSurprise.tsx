'use client';

import type { Reveal as RevealData } from '@remember-me/shared-types';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { DirectionKit } from '@/features/art-directions/kit';
import {
  BOX_TAPS,
  type FlapCell,
  flapAt,
  flapWord,
  hiddenFlap,
  initialSurprise,
  OPENED_STEP,
  SCRATCH_DONE_PERCENT,
  scratchedPercent,
  STUB_MAX_DISTANCE,
  STUB_TEAR_DISTANCE,
  SURPRISE_KIND,
  SURPRISE_TIMINGS,
  surpriseClasses,
  type SurpriseState,
} from './surprise-machine';

/** Texts of the surprise on the stage, resolved by the caller in the gift's language. */
export interface SurpriseLabels {
  /** What to do next, one text per step of each surprise. */
  envelopeTips: readonly string[];
  boxTips: readonly string[];
  ticketTips: readonly string[];
  scratchTip: string;
  /** "Keep scratching · {percent} %", with `{percent}` left in it. */
  scratchProgress: string;
  /** Painted on the surface to scratch: the plain invitation and the handwritten one. */
  scratchHere: string;
  scratchByHand: string;
  /** The shortcut for whoever cannot or does not want to make the gesture. */
  showMe: string;
  /** Wraps the surprise again. */
  again: string;
  openEnvelope: string;
  openBox: string;
  scratchSurface: string;
  tearStub: string;
  /** Written on the letter that comes out of the envelope. */
  letter: string;
  ticketTitle: string;
  /** The heading some directions give the pass instead: "Ticket · one way". */
  ticketOneWay: string;
  /** And another: "Night passage". */
  ticketNight: string;
  ticketPassenger: string;
  ticketSeat: string;
  ticketStub: string;
  ticketStamp: readonly [string, string];
  destinationHidden: string;
  /** "Destination: {word}", with `{word}` left in it. */
  destination: string;
  /** What the split-flap spells when the headline gives no word that fits. */
  flapFallback: string;
}

interface StageSurpriseProps {
  reveal: RevealData;
  /** Who the gift is for; a direction may write it on the letter. Empty when there is none. */
  recipientName: string;
  /** Language of the gift: the split-flap writes in its capitals, not in the browser's. */
  locale: string;
  labels: SurpriseLabels;
  kit: DirectionKit;
  /** The surprise is leaving the stage: gestures no longer count. */
  leaving: boolean;
  /** The classes the stage must carry for the state of the surprise. */
  onStateClass: (className: string) => void;
  onRevealed: () => void;
}

/** The prize in one sentence each, for a screen reader: every part ends with a full stop of its own. */
function announcement(reveal: RevealData): string {
  return [reveal.headline, reveal.detail, reveal.message]
    .filter(Boolean)
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(' ');
}

const SCRATCH_WIDTH = 326;
const SCRATCH_HEIGHT = 460;

/**
 * The surprise of a gift on the stage of the Design System: envelope, gift box, scratch card or
 * boarding pass, then the prize. The markup and the timings are those of the `Sorpresas` board;
 * the direction adds its backdrop, the frame of the photo and the surface to scratch.
 */
export function StageSurprise({
  reveal,
  recipientName,
  locale,
  labels,
  kit,
  leaving,
  onStateClass,
  onRevealed,
}: StageSurpriseProps) {
  const kind = SURPRISE_KIND[reveal.template];
  const word = flapWord(reveal.headline, labels.flapFallback, locale);
  const scratchLabel =
    kit.surprise.scratchLabel === 'hand' ? labels.scratchByHand : labels.scratchHere;
  const [state, setState] = useState<SurpriseState>(initialSurprise);
  const [flap, setFlap] = useState<FlapCell[]>(() => hiddenFlap(word));
  /** Changes when the surprise is wrapped again, to start the scratch surface anew. */
  const [round, setRound] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const live = useRef(true);
  // What the handlers and the timers read: the latest state, whenever they run.
  const stateRef = useRef(state);
  const leavingRef = useRef(leaving);
  useLayoutEffect(() => {
    stateRef.current = state;
    leavingRef.current = leaving;
  }, [state, leaving]);

  const later = useCallback((ms: number, run: () => void) => {
    timers.current.push(
      setTimeout(() => {
        if (live.current) run();
      }, ms),
    );
  }, []);
  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const patch = useCallback(
    (change: Partial<SurpriseState>) => setState((current) => ({ ...current, ...change })),
    [],
  );
  const finish = useCallback(() => {
    patch({ done: true });
    onRevealed();
  }, [patch, onRevealed]);

  useLayoutEffect(() => {
    onStateClass(surpriseClasses(kind, state, reveal.imageUrl !== null));
  }, [kind, state, reveal.imageUrl, onStateClass]);

  const busy = () => stateRef.current.done || leavingRef.current;

  /** Envelope and box. */
  const tap = () => {
    const { step } = stateRef.current;
    if (busy()) return;
    if (kind === 'env') {
      if (step > 0) return;
      const { flap: flapAfter, letter, done } = SURPRISE_TIMINGS.envelope;
      patch({ step: 1 });
      later(flapAfter, () => patch({ step: 2 }));
      later(letter, () => patch({ step: 3 }));
      later(done, finish);
    } else if (kind === 'box') {
      if (step >= BOX_TAPS) return;
      patch({ step: step + 1, tick: true });
      later(SURPRISE_TIMINGS.box.tick, () => patch({ tick: false }));
      if (step + 1 === BOX_TAPS) later(SURPRISE_TIMINGS.box.done, finish);
    }
  };

  /** Boarding pass: the stub comes off, the letters flip, the stamp lands. */
  const tear = () => {
    if (busy() || stateRef.current.step > 0) return;
    const { flipStart, flipEvery, flips, stamp, done } = SURPRISE_TIMINGS.pass;
    patch({ step: 1 });
    later(flipStart, () => patch({ step: 2 }));
    for (let flip = 0; flip <= flips; flip += 1) {
      later(flipStart + flip * flipEvery, () => setFlap(flapAt(word, flip)));
    }
    const settled = flipStart + flips * flipEvery;
    later(settled + stamp, () => patch({ step: 3 }));
    later(settled + done, finish);
  };

  const stub = useRef<HTMLButtonElement | null>(null);
  const drag = useRef<{ from: number; by: number } | null>(null);
  const dragged = useRef(0);
  const stubDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (stateRef.current.step > 0) return;
    drag.current = { from: event.clientX, by: 0 };
    dragged.current = 0;
    stub.current?.classList.remove('back');
    try {
      stub.current?.setPointerCapture(event.pointerId);
    } catch {
      // A browser that cannot capture the pointer still gets the moves over the stub.
    }
  };
  const stubMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag.current || !stub.current) return;
    // The stage is scaled: a drag is measured in the pixels of the design.
    const scale = stub.current.getBoundingClientRect().width / stub.current.offsetWidth || 1;
    const by = Math.max(
      0,
      Math.min(STUB_MAX_DISTANCE, (event.clientX - drag.current.from) / scale),
    );
    drag.current.by = by;
    dragged.current = by;
    stub.current.style.setProperty('--dx', `${by}px`);
  };
  const stubUp = () => {
    if (!drag.current) return;
    const { by } = drag.current;
    drag.current = null;
    if (by > STUB_TEAR_DISTANCE) {
      tear();
      return;
    }
    stub.current?.classList.add('back');
    stub.current?.style.setProperty('--dx', '0px');
  };
  // A plain tap, or the keyboard, tears it too: the drag is never the only way.
  const stubClick = () => {
    if (dragged.current < 8) tear();
  };

  /** Scratch card: a surface, the mask of what was rubbed, a passing shine and falling flakes. */
  const surface = useRef<HTMLCanvasElement | null>(null);
  const flakesCanvas = useRef<HTMLCanvasElement | null>(null);
  const rubbing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const scratch = useRef<{
    rub: (x: number, y: number) => void;
  } | null>(null);

  useEffect(() => {
    if (kind !== 'scr') return;
    const canvas = surface.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const width = canvas.width;
    const height = canvas.height;
    const offscreen = () => {
      const made = document.createElement('canvas');
      made.width = width;
      made.height = height;
      return made;
    };
    const painted = offscreen();
    const mask = offscreen();
    const paintedContext = painted.getContext('2d');
    const maskContext = mask.getContext('2d', { willReadFrequently: true });
    if (!paintedContext || !maskContext) return;
    kit.surprise.paintScratchSurface(paintedContext, width, height, scratchLabel);

    interface Flake {
      x: number;
      y: number;
      vx: number;
      vy: number;
      turn: number;
      spin: number;
      life: number;
    }
    let flakes: Flake[] = [];
    let strokes = 0;
    let frame = 0;
    let running = true;

    const draw = (now: number) => {
      if (!running) return;
      const current = stateRef.current;
      if (!current.done) {
        context.globalCompositeOperation = 'source-over';
        context.clearRect(0, 0, width, height);
        context.drawImage(painted, 0, 0);
        // A shine crosses the surface every 4.5 s: it invites a touch without moving anything.
        const along = -260 + ((now / 4500) % 1) * (width + 520);
        const shine = context.createLinearGradient(along, 0, along + 260, height * 0.5);
        const colour = kit.surprise.shineColour ?? '255,255,255';
        shine.addColorStop(0, `rgba(${colour},0)`);
        shine.addColorStop(0.5, `rgba(${colour},.28)`);
        shine.addColorStop(1, `rgba(${colour},0)`);
        context.fillStyle = shine;
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'destination-out';
        context.drawImage(mask, 0, 0);
      }
      const falling = flakesCanvas.current?.getContext('2d');
      if (falling) {
        falling.clearRect(0, 0, width, height);
        flakes = flakes.filter((flake) => flake.life > 0);
        for (const flake of flakes) {
          flake.vy += 0.35;
          flake.x += flake.vx;
          flake.y += flake.vy;
          flake.turn += flake.spin;
          flake.life -= 0.03;
          falling.globalAlpha = Math.max(0, flake.life);
          falling.fillStyle = kit.surprise.flakeColour;
          falling.save();
          falling.translate(flake.x, flake.y);
          falling.rotate(flake.turn);
          falling.fillRect(-3, -1.5, 6, 3);
          falling.restore();
        }
        falling.globalAlpha = 1;
      }
      if (!current.done || flakes.length > 0) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    const dab = (x: number, y: number) => {
      const brush = maskContext.createRadialGradient(x, y, 6, x, y, 28);
      brush.addColorStop(0, 'rgba(0,0,0,1)');
      brush.addColorStop(0.7, 'rgba(0,0,0,.9)');
      brush.addColorStop(1, 'rgba(0,0,0,0)');
      maskContext.fillStyle = brush;
      maskContext.beginPath();
      maskContext.arc(x, y, 28, 0, 7);
      maskContext.fill();
    };
    scratch.current = {
      rub: (x, y) => {
        const from = lastPoint.current;
        if (from) {
          const steps = Math.max(1, Math.floor(Math.hypot(x - from.x, y - from.y) / 7));
          for (let step = 1; step <= steps; step += 1) {
            dab(from.x + ((x - from.x) * step) / steps, from.y + ((y - from.y) * step) / steps);
          }
        } else {
          dab(x, y);
        }
        lastPoint.current = { x, y };
        for (let made = 0; made < 2 && flakes.length < 90; made += 1) {
          flakes.push({
            x: x + (Math.random() - 0.5) * 20,
            y: y + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 2.4,
            vy: -1 - Math.random() * 1.5,
            turn: Math.random() * 6,
            spin: (Math.random() - 0.5) * 0.3,
            life: 1,
          });
        }
        strokes += 1;
        // Reading the mask back is costly, so the share is measured every tenth stroke.
        if (strokes % 10 !== 0) return;
        const percent = scratchedPercent(maskContext.getImageData(0, 0, width, height).data);
        patch({ percent });
        if (percent >= SCRATCH_DONE_PERCENT) finish();
      },
    };
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      scratch.current = null;
    };
  }, [kind, kit, scratchLabel, patch, finish, round]);

  const rub = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = surface.current;
    if (!rubbing.current || !canvas || busy()) return;
    const box = canvas.getBoundingClientRect();
    const scale = canvas.width / box.width;
    scratch.current?.rub((event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
  };

  const showMe = () => {
    if (stateRef.current.done) {
      // Wrapped again, to open it once more.
      clearTimers();
      setState(initialSurprise);
      setFlap(hiddenFlap(word));
      setRound((current) => current + 1);
      return;
    }
    clearTimers();
    patch({ step: OPENED_STEP[kind] });
    setFlap([...word].map((char) => ({ char, flip: null })));
    later(SURPRISE_TIMINGS.skip, finish);
  };

  const tip = state.done
    ? ''
    : kind === 'env'
      ? labels.envelopeTips[state.step]
      : kind === 'box'
        ? labels.boxTips[state.step]
        : kind === 'pass'
          ? labels.ticketTips[state.step]
          : state.percent > 0
            ? labels.scratchProgress.replace('{percent}', String(state.percent))
            : labels.scratchTip;
  const { Backdrop, PrizePhoto } = kit.surprise;

  return (
    <div className="xs">
      <Backdrop />
      <p className="xtip k fd d3" aria-live="polite">
        {tip ?? ''}
      </p>

      {/* Said once to a screen reader when the prize comes out: the card below is in the page from
          the start, so its appearing announces nothing by itself. */}
      <p className="kd-sr" role="status">
        {state.done ? announcement(reveal) : ''}
      </p>
      {/* Fitted like every text of the creator: above the link that sits under it. */}
      <div
        className="xp"
        aria-hidden={!state.done}
        data-kd-fit=""
        data-kd-fit-margin="96"
        data-kd-fit-box=""
      >
        {reveal.imageUrl && <PrizePhoto imageUrl={reveal.imageUrl} />}
        <h2 className="xpt">{reveal.headline}</h2>
        {reveal.detail && <div className="xpd">{reveal.detail}</div>}
        {reveal.message && <p className="xpm">{reveal.message}</p>}
      </div>

      <div className="xin k up d1">
        {kind === 'env' && (
          <div className="xo">
            <div className="xfl">
              <button type="button" className="xenv" onClick={tap} aria-label={labels.openEnvelope}>
                <span className="xe-back" />
                <span className="xe-card">
                  {kit.surprise.letter({ name: recipientName, fallback: labels.letter })}
                </span>
                <span className="xe-front" />
                <span className="xe-deco" />
                <span className="xe-flap" />
                <span className="xe-seal" />
              </button>
            </div>
          </div>
        )}
        {kind === 'box' && (
          <div className="xo">
            <div className="xfl">
              <button type="button" className="xbox" onClick={tap} aria-label={labels.openBox}>
                <span className="xb-glow" />
                <span className="xb-body" />
                <span className="xb-in" />
                <span className="xb-lid" />
                <span className="xb-rv" />
                <span className="xb-rh" />
                <span className="xb-bow">
                  <i />
                  <i />
                </span>
              </button>
            </div>
          </div>
        )}
        {kind === 'scr' && (
          <div className="xo">
            <div className="xscr">
              <canvas
                key={round}
                ref={surface}
                className="cvA"
                width={SCRATCH_WIDTH}
                height={SCRATCH_HEIGHT}
                role="img"
                aria-label={labels.scratchSurface}
                data-testid="scratch-surface"
                onPointerDown={(event) => {
                  rubbing.current = true;
                  lastPoint.current = null;
                  rub(event);
                }}
                onPointerMove={rub}
                onPointerUp={() => {
                  rubbing.current = false;
                  lastPoint.current = null;
                }}
                onPointerLeave={() => {
                  rubbing.current = false;
                  lastPoint.current = null;
                }}
              />
              <canvas
                ref={flakesCanvas}
                className="cvF"
                width={SCRATCH_WIDTH}
                height={SCRATCH_HEIGHT}
                aria-hidden="true"
              />
            </div>
          </div>
        )}
        {kind === 'pass' && (
          <div className="xo">
            <div className="xfl">
              <div className="xpass">
                <div className="xp-main">
                  <span className="xp-h">
                    <span>{kit.surprise.ticketHeading(labels)}</span>
                    <span aria-hidden="true">✈</span>
                  </span>
                  <span className="xp-row">{labels.ticketPassenger}</span>
                  <span className="xp-row">{labels.ticketSeat}</span>
                  <span
                    className="xp-flap"
                    role="img"
                    aria-label={
                      state.step >= 3
                        ? labels.destination.replace('{word}', word)
                        : labels.destinationHidden
                    }
                  >
                    {flap.map((cell, index) => (
                      <b key={index} className={cell.flip === null ? '' : `f${cell.flip}`}>
                        {cell.char}
                      </b>
                    ))}
                  </span>
                  <span className="xp-bar" />
                  <span className="xp-route">
                    <span className="xp-plane">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2 13l8 2 2 7 2-6 8-3-3-2L10 9 8 4 7 10z" />
                      </svg>
                    </span>
                  </span>
                  <span className="xp-stamp">
                    {labels.ticketStamp[0]}
                    <br />
                    {labels.ticketStamp[1]}
                  </span>
                </div>
                <button
                  type="button"
                  ref={stub}
                  className="xp-stub"
                  onPointerDown={stubDown}
                  onPointerMove={stubMove}
                  onPointerUp={stubUp}
                  onPointerCancel={stubUp}
                  onClick={stubClick}
                  aria-label={labels.tearStub}
                >
                  {labels.ticketStub}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {[1, 2, 3, 4, 5, 6, 7, 8].map((piece) => (
        <i key={piece} className={`xcf b${piece}`} />
      ))}
      <div className="xlnk">
        <button type="button" onClick={showMe}>
          {state.done ? labels.again : labels.showMe}
        </button>
      </div>
    </div>
  );
}
