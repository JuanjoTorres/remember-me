'use client';

import type { ArtDirection } from '@remember-me/shared-types';
import { type CSSProperties, type MouseEvent, type ReactNode, type RefObject, useRef } from 'react';
import { DIRECTION_STAGE } from '@/features/art-directions/directions';
import '@/features/art-directions/shared/tokens.css';
import '@/features/art-directions/shared/aliases.css';
import '@/features/art-directions/shared/motion.css';
import '@/features/art-directions/shared/stage.css';
import '@/features/art-directions/shared/frames.css';
import type { Phase } from '../engine/phases';
import { useStageLayout } from './useStageLayout';

/** Orientation of the photo of the memory on stage, as the stylesheets name it. */
export type StageOrientation = 'V' | 'H' | 'S';

export interface StageProps {
  direction: ArtDirection;
  phase: Phase;
  /** The page is in the background: every animation pauses. */
  hidden?: boolean;
  orientation?: StageOrientation;
  /** State classes of the memory on stage (voice playing, trivia solved, surprise steps). */
  stateClassName?: string;
  /** From `useStagePhases`: the element whose animations tell when an exit is over. */
  stageRef?: RefObject<HTMLDivElement | null>;
  /** Custom properties of the memory on stage, such as the proportion of its photo frame (`--ar`). */
  vars?: Record<`--${string}`, string | number>;
  /** Drawn over the frame and outside the scaled stage: the progress bar, the ways to navigate. */
  chrome?: ReactNode;
  /** A tap anywhere on the frame. */
  onFrameClick?: (event: MouseEvent<HTMLDivElement>) => void;
  /** Language of the gift, for the browser and for screen readers. */
  lang?: string;
  children: ReactNode;
}

/**
 * The container of one memory at a time: a frame that fills the space it is given and, centred in
 * it, the 390 × 844 stage of the Design System, scaled to fit. It carries the art direction and
 * the phase as the stylesheets expect them; it does not decide either.
 *
 * During the clean canvas between two memories it renders nothing but the background.
 */
export function Stage({
  direction,
  phase,
  hidden = false,
  orientation = 'V',
  stateClassName,
  stageRef,
  vars,
  chrome,
  onFrameClick,
  lang,
  children,
}: StageProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const layout = useStageLayout(frameRef);
  const { theme, stageClass } = DIRECTION_STAGE[direction];
  const clean = phase === 'gap';

  const className = [
    'stage',
    'fo',
    `p${orientation}`,
    stageClass,
    clean ? null : phase,
    hidden ? 'hid' : null,
    stateClassName,
  ]
    .filter(Boolean)
    .join(' ');
  const style = {
    width: layout.width,
    height: layout.height,
    // Centred in the frame by the translation (see shared/stage.css), then scaled.
    transform: `translate(-50%, -50%) scale(${layout.scale})`,
    '--kd-scale': layout.scale,
    '--kd-min-message': `${layout.minMessageSize}px`,
    // Never seen before it has its scale: until then the frame shows the background alone.
    visibility: layout.measured ? undefined : 'hidden',
    ...vars,
  } as CSSProperties;

  return (
    <div
      ref={frameRef}
      className="kd kd-frame"
      data-kardoo-theme={theme}
      data-kd-band={layout.band}
      lang={lang}
      onClick={onFrameClick}
    >
      <div ref={stageRef} className={className} style={style} data-testid="stage">
        {clean ? null : children}
      </div>
      {chrome}
    </div>
  );
}
