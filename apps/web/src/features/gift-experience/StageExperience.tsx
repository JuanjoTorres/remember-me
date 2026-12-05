'use client';

import type { Card, PublicGift } from '@remember-me/shared-types';
import Link from 'next/link';
import {
  Fragment,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DIRECTION_STAGE } from '@/features/art-directions/directions';
import type { DirectionKit } from '@/features/art-directions/kit';
import { StageSurprise } from '@/features/gift-reveal/StageSurprise';
import { type ComposableCard, orientationOf, pickCompositions } from './engine/compose';
import { memoriesOf } from './engine/timeline';
import type { ExperienceLabels } from './GiftExperience';
import { clock, useVoice } from './interactions/useVoice';
import { fitTexts } from './stage/fit-text';
import { frameRatio } from './stage/frame';
import { Stage, type StageOrientation } from './stage/Stage';
import { useStagePhases } from './stage/useStagePhases';
import { canAdvance, type Memory } from './stories';
import { usePreloadMedia } from './usePreloadMedia';

/** Share of the width, from the left, where a tap goes back. The rest goes forward. */
const BACK_ZONE = 1 / 3;
/** How far, in pixels, a pointer may move between going down and up and still be a tap. */
const TAP_SLOP = 10;
/** What a tap on the frame must not be mistaken for. */
const INTERACTIVE = 'button, a, canvas, input, [data-kd-own-taps]';
const ORIENTATION = { portrait: 'V', landscape: 'H', square: 'S' } as const;

/** Letters a line break counts for when a composition is chosen by how much text it holds. */
const LINE_BREAK_WEIGHT = 36;

/** How much room a text asks for: its letters, and a line for each break in it. */
export function weightOf(text: string): number {
  return text.length + (text.split('\n').length - 1) * LINE_BREAK_WEIGHT;
}

function photoOf(memory: Memory | undefined) {
  if (memory?.kind !== 'card' || memory.card.type === 'TRIVIA') return null;
  const { imageUrl, imageMeta } = memory.card.payload;
  return imageUrl ? { imageUrl, imageMeta } : null;
}

/**
 * A gift on the stage of the Design System: one memory at a time, each coming in, living and
 * leaving in its phases, with the look of the gift's art direction (`kit`).
 *
 * It moves only when the recipient asks (owner decision, 2026-12-02): a tap on the left third
 * goes back and anywhere else goes forward, as do the arrow keys and two buttons for the keyboard
 * and for screen readers. A trivia holds the way forward until it is solved, and a surprise until
 * it is opened.
 */
export function StageExperience({
  gift,
  labels,
  kit,
  embedded = false,
}: {
  gift: PublicGift;
  labels: ExperienceLabels;
  kit: DirectionKit;
  /** Fills its container instead of the screen: the creator's preview shows it under a banner. */
  embedded?: boolean;
}) {
  const memories = useMemo(() => memoriesOf(gift), [gift]);
  const { timings } = DIRECTION_STAGE[kit.direction];
  const phases = useStagePhases({ count: memories.length, timings });
  // The preview can lose cards while it is open: never point past the last memory.
  const index = Math.min(phases.index, memories.length - 1);
  const memory = memories[index];
  const [solved, setSolved] = useState<string[]>([]);
  const [opened, setOpened] = useState(false);
  // What the memory on stage has told about itself. It belongs to one mount: a memory that
  // comes on starts from nothing, whatever the one before left.
  const [told, setTold] = useState({ mount: -1, stateClass: '', revealed: false });
  const { mount } = phases;
  const own = told.mount === mount ? told : { mount, stateClass: '', revealed: false };
  const { stateClass, revealed } = own;
  const setStateClass = useCallback(
    (className: string) =>
      setTold((current) => ({
        mount,
        stateClass: className,
        revealed: current.mount === mount && current.revealed,
      })),
    [mount],
  );
  const setRevealed = useCallback(() => {
    setOpened(true);
    setTold((current) => ({
      mount,
      stateClass: current.mount === mount ? current.stateClass : '',
      revealed: true,
    }));
  }, [mount]);
  usePreloadMedia(memories, index, gift.reveal.imageUrl);

  const compositions = useMemo(() => {
    const cards = gift.cards.filter((card) => card.type !== 'TRIVIA' && card.type !== 'AUDIO_NOTE');
    const composable: ComposableCard[] = cards.map((card) => ({
      id: card.id,
      hasPhoto: card.type === 'PHOTO_TEXT' && card.payload.imageUrl !== null,
      imageMeta: card.type === 'PHOTO_TEXT' ? card.payload.imageMeta : null,
      // A line the creator broke takes a line of the composition however short it is: it counts
      // as much as a line of text would.
      textLength: card.type === 'PHOTO_TEXT' ? weightOf(card.payload.text) : 0,
    }));
    const chosen = pickCompositions(composable, kit.compositions);
    return new Map(cards.map((card, at) => [card.id, chosen[at] ?? null]));
  }, [gift.cards, kit.compositions]);

  // Once opened in this visit, the surprise no longer holds anyone: coming back to it from the
  // closing screen wraps it again to be enjoyed, but both ways out stay open.
  const free = memory?.kind !== 'reveal' || revealed || opened;
  const forward = canAdvance(memories, { index, solved }) && free;
  const backward = index > 0;
  const { navigate } = phases;
  const next = useCallback(() => {
    if (forward) navigate(index + 1);
  }, [forward, navigate, index]);
  const previous = useCallback(() => {
    if (backward) navigate(index - 1);
  }, [backward, navigate, index]);
  const restart = useCallback(() => {
    setSolved([]);
    setOpened(false);
    navigate(0);
  }, [navigate]);

  // Whatever the creator wrote stays inside its place: measured when the memory is laid out, and
  // again once its typefaces have loaded, which changes how its lines break.
  const { stageRef } = phases;
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    fitTexts(stage);
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live && stageRef.current) fitTexts(stageRef.current);
    });
    // And when the stage changes size: a phone turned round, a browser bar that comes or goes.
    const resized =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fitTexts(stage));
    resized?.observe(stage);
    return () => {
      live = false;
      resized?.disconnect();
    };
    // Also when the memory changes what it shows: a solved trivia writes its message.
  }, [stageRef, mount, index, stateClass]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') next();
      if (event.key === 'ArrowLeft') previous();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, previous]);

  // A gesture that began on something of its own (scratching, dragging the stub) can end on the
  // bare frame once that thing is gone; the click that follows is the end of the gesture, not a tap.
  // Nor is a drag across the bare frame, such as scratching on after the surface has given way:
  // the browser still ends it with a click.
  const gestureOnOwn = useRef(false);
  const pressedAt = useRef<{ x: number; y: number } | null>(null);
  const onFramePointerDown = (event: PointerEvent<HTMLElement>) => {
    gestureOnOwn.current = (event.target as Element).closest(INTERACTIVE) !== null;
    pressedAt.current = { x: event.clientX, y: event.clientY };
  };
  const onFrameClick = (event: MouseEvent<HTMLDivElement>) => {
    const from = pressedAt.current;
    pressedAt.current = null;
    if (gestureOnOwn.current) {
      gestureOnOwn.current = false;
      return;
    }
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > TAP_SLOP) return;
    // The surprise is a moment of its own: until it is open, a stray tap must not leave it.
    if (!free) return;
    if ((event.target as Element).closest(INTERACTIVE)) return;
    const frame = event.currentTarget.getBoundingClientRect();
    if (event.clientX - frame.left < frame.width * BACK_ZONE) previous();
    else next();
  };

  if (!memory) return null;
  const leaving = phases.phase === 'off' || phases.phase === 'cut' || phases.phase === 'gap';
  const photo = photoOf(memory);
  const orientation: StageOrientation = photo?.imageMeta
    ? ORIENTATION[orientationOf(photo.imageMeta)]
    : 'V';
  const noPhoto =
    memory.kind === 'card' && memory.card.type === 'AUDIO_NOTE' && !memory.card.payload.imageUrl;
  const quiet = phases.phase === 'on' || memory.kind === 'reveal';
  const Root = embedded ? 'div' : 'main';
  const cardNumber =
    memory.kind === 'card' ? gift.cards.findIndex((card) => card.id === memory.card.id) + 1 : 0;

  const texts = {
    ...labels.stage.texts,
    postStamp: labels.stage.texts.postStamp.replace('{n}', String(cardNumber)),
  };

  const chrome = (
    <>
      <div className="kd-progress" data-quiet={quiet} aria-hidden="true">
        {memories.map((_, at) => (
          <span key={at} data-past={at <= index} />
        ))}
      </div>
      <button
        type="button"
        className="kd-nav"
        data-side="previous"
        onClick={previous}
        disabled={!backward}
      >
        {labels.previous}
      </button>
      <button type="button" className="kd-nav" data-side="next" onClick={next} disabled={!forward}>
        {labels.next}
      </button>
    </>
  );

  return (
    <Root
      // The whole screen, however wide: the direction's background fills what the stage leaves.
      className={`relative w-full select-none ${embedded ? 'h-full' : 'h-dvh'}`}
      onPointerDownCapture={onFramePointerDown}
      // A press the browser took back (a scroll, a long press) is no start of a tap.
      onPointerCancelCapture={() => {
        pressedAt.current = null;
      }}
    >
      <Stage
        direction={kit.direction}
        phase={phases.phase}
        hidden={phases.hidden}
        orientation={orientation}
        stateClassName={[stateClass, noPhoto ? 'nf' : ''].filter(Boolean).join(' ')}
        stageRef={phases.stageRef}
        vars={{
          // The proportion of the photo frame (see `stage/frame.ts` and shared/frames.css): the
          // photo of the memory, or that of the prize in the surprise.
          '--ar': String(
            frameRatio(
              (memory.kind === 'reveal' ? gift.reveal.imageMeta : photo?.imageMeta) ?? null,
            ),
          ),
          // Quoted, as `content` needs them (see `DirectionTexts`).
          '--kd-for-you': JSON.stringify(texts.forYou),
          '--kd-yes': JSON.stringify(texts.yes),
          '--kd-no': JSON.stringify(texts.no),
        }}
        chrome={chrome}
        onFrameClick={onFrameClick}
        lang={gift.locale}
      >
        {/* Keyed by the mount, so a memory that comes back starts again from its entrance. */}
        <Fragment key={phases.mount}>
          {memory.kind === 'cover' && (
            <kit.Cover
              eyebrow={labels.coverEyebrow}
              forText={labels.coverFor}
              name={gift.recipientName}
              fromText={labels.coverFrom}
              startText={labels.coverStart}
              texts={texts}
              onStart={next}
            />
          )}
          {memory.kind === 'card' && memory.card.type === 'PHOTO_TEXT' && (
            <kit.Photo
              composition={compositions.get(memory.card.id) ?? ''}
              imageUrl={memory.card.payload.imageUrl}
              text={memory.card.payload.text}
              number={cardNumber}
              ribbon={labels.stage.ribbon}
              texts={texts}
              postcardTitle={labels.coverFor}
              postcardName={gift.recipientName}
              postcardLine={labels.stage.postcardLine.replace('{n}', String(cardNumber))}
              stampCaption={labels.stage.stampCaption.replace('{n}', String(cardNumber))}
            />
          )}
          {memory.kind === 'card' && memory.card.type === 'AUDIO_NOTE' && (
            <VoiceMemory
              card={memory.card}
              kit={kit}
              labels={labels}
              stageRef={phases.stageRef}
              paused={phases.hidden || leaving}
              onStateClass={setStateClass}
            />
          )}
          {memory.kind === 'card' && memory.card.type === 'TRIVIA' && (
            <TriviaMemory
              card={memory.card}
              kit={kit}
              labels={labels}
              alreadySolved={solved.includes(memory.card.id)}
              onStateClass={setStateClass}
              onSolved={(cardId) =>
                setSolved((current) => (current.includes(cardId) ? current : [...current, cardId]))
              }
            />
          )}
          {memory.kind === 'reveal' && (
            <StageSurprise
              reveal={gift.reveal}
              locale={gift.locale}
              recipientName={gift.recipientName}
              labels={labels.stage.surprise}
              kit={kit}
              leaving={leaving}
              onStateClass={setStateClass}
              onRevealed={setRevealed}
            />
          )}
          {memory.kind === 'end' && (
            <kit.End
              title={labels.stage.endTitle}
              fromText={labels.stage.endFrom}
              replayLabel={labels.replay}
              texts={texts}
              onReplay={restart}
              watermark={
                gift.watermark ? (
                  <Link href="/" data-testid="watermark">
                    {labels.watermark}
                  </Link>
                ) : null
              }
            />
          )}
        </Fragment>
      </Stage>
    </Root>
  );
}

type VoiceCard = Extract<Card, { type: 'AUDIO_NOTE' }>;
type TriviaCard = Extract<Card, { type: 'TRIVIA' }>;

function VoiceMemory({
  card,
  kit,
  labels,
  stageRef,
  paused,
  onStateClass,
}: {
  card: VoiceCard;
  kit: DirectionKit;
  labels: ExperienceLabels;
  stageRef: RefObject<HTMLElement | null>;
  paused: boolean;
  onStateClass: (className: string) => void;
}) {
  const { audioUrl, voiceCurve, caption, imageUrl } = card.payload;
  const voice = useVoice({
    audioUrl,
    curve: voiceCurve,
    stageRef,
    paused,
    onFrame: kit.onVoiceFrame,
  });
  useLayoutEffect(() => {
    onStateClass([kit.voiceClass, `st-${voice.status}`].filter(Boolean).join(' '));
  }, [kit.voiceClass, voice.status, onStateClass]);
  const buttonLabel =
    voice.status === 'play'
      ? labels.pause
      : voice.status === 'end'
        ? labels.stage.voiceAgain
        : labels.play;
  return (
    <kit.Voice
      status={voice.status}
      onToggle={voice.toggle}
      buttonLabel={buttonLabel}
      time={`${clock(voice.seconds)} / ${clock(voice.duration)}`}
      caption={caption}
      imageUrl={imageUrl}
    />
  );
}

function TriviaMemory({
  card,
  kit,
  labels,
  alreadySolved,
  onStateClass,
  onSolved,
}: {
  card: TriviaCard;
  kit: DirectionKit;
  labels: ExperienceLabels;
  /** Solved earlier in this visit: coming back to it shows it solved. */
  alreadySolved: boolean;
  onStateClass: (className: string) => void;
  onSolved: (cardId: string) => void;
}) {
  const { question, options, correctIndex, successMessage } = card.payload;
  const [wrong, setWrong] = useState<ReadonlySet<number>>(new Set());
  const [solved, setSolved] = useState<number | null>(alreadySolved ? correctIndex : null);
  useLayoutEffect(() => {
    onStateClass(
      [kit.triviaClass, wrong.size > 0 ? 'hasno' : '', solved !== null ? 'won' : '']
        .filter(Boolean)
        .join(' '),
    );
  }, [kit.triviaClass, wrong, solved, onStateClass]);
  const pick = (option: number) => {
    if (solved !== null || wrong.has(option)) return;
    if (option === correctIndex) {
      setSolved(option);
      onSolved(card.id);
    } else {
      setWrong((current) => new Set(current).add(option));
    }
  };
  return (
    <kit.Trivia
      question={question}
      options={options}
      wrong={wrong}
      solved={solved}
      onPick={pick}
      hint={labels.triviaWrong}
      successMessage={successMessage || labels.triviaRight}
    />
  );
}
