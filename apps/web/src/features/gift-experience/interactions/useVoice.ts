'use client';

import type { VoiceCurve } from '@remember-me/shared-types';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceStatus } from '@/features/art-directions/kit';
import { curveDuration, levelAt } from '../engine/voice-level';

/**
 * How fast each of the three signals follows the voice
 * (`docs/design-system/MOTION_SYSTEM.md`, section 6): quick, medium and slow.
 */
export const VOICE_SMOOTHING = [0.42, 0.14, 0.055] as const;

/** One step of the three signals towards the level of the voice right now. */
export function smooth(
  signals: readonly [number, number, number],
  level: number,
): [number, number, number] {
  return [
    signals[0] + (level - signals[0]) * VOICE_SMOOTHING[0],
    signals[1] + (level - signals[1]) * VOICE_SMOOTHING[1],
    signals[2] + (level - signals[2]) * VOICE_SMOOTHING[2],
  ];
}

/** "0:07" for a number of seconds. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * Plays a voice note and moves the stage with it. The loudness comes from the curve the API
 * measured, read at the time of the playback: the phone analyses nothing. The stage gets the
 * custom properties its stylesheets read (`--a`, `--a2`, `--a3`, `--p`, `--rot`), written straight
 * on the element so that sixty updates a second do not render anything.
 *
 * It starts idle: nothing sounds until the recipient asks.
 */
export function useVoice({
  audioUrl,
  curve,
  stageRef,
  paused,
  onFrame,
}: {
  audioUrl: string;
  curve: VoiceCurve | null;
  stageRef: RefObject<HTMLElement | null>;
  /** The page is hidden or the memory is leaving: the voice stops. */
  paused: boolean;
  /** For a direction that draws the voice itself: its level and how far it has played. */
  onFrame?: (stage: HTMLElement, level: number, progress: number) => void;
}): { status: VoiceStatus; toggle: () => void; seconds: number; duration: number } {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [seconds, setSeconds] = useState(0);
  const [duration, setDuration] = useState(curve ? curveDuration(curve) : 0);
  const audio = useRef<HTMLAudioElement | null>(null);
  // Read by the frames of the animation, which must not start again when the browser learns
  // the length of the recording half-way through it.
  const durationRef = useRef(duration);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    const element = new Audio(audioUrl);
    element.preload = 'auto';
    audio.current = element;
    const onDuration = () => {
      if (Number.isFinite(element.duration) && element.duration > 0) setDuration(element.duration);
    };
    const onEnded = () => setStatus('end');
    // Whatever pauses it (the button, leaving the memory, the page going to the background).
    const onPause = () =>
      setStatus((current) => (current === 'play' && !element.ended ? 'pause' : current));
    element.addEventListener('loadedmetadata', onDuration);
    element.addEventListener('durationchange', onDuration);
    element.addEventListener('ended', onEnded);
    element.addEventListener('pause', onPause);
    return () => {
      element.removeEventListener('loadedmetadata', onDuration);
      element.removeEventListener('durationchange', onDuration);
      element.removeEventListener('ended', onEnded);
      element.removeEventListener('pause', onPause);
      element.pause();
      audio.current = null;
    };
  }, [audioUrl]);

  /** Where the three signals and the turn of the rays are, kept between a pause and its resume. */
  const motion = useRef<{ signals: [number, number, number]; turn: number }>({
    signals: [0, 0, 0],
    turn: 0,
  });

  // While it plays: the signals follow the curve, frame by frame.
  useEffect(() => {
    const stage = stageRef.current;
    const element = audio.current;
    const paint = (signals: readonly number[], progress: number, turn: number) => {
      if (!stage) return;
      stage.style.setProperty('--a', (signals[0] ?? 0).toFixed(3));
      stage.style.setProperty('--a2', (signals[1] ?? 0).toFixed(3));
      stage.style.setProperty('--a3', (signals[2] ?? 0).toFixed(3));
      stage.style.setProperty('--p', progress.toFixed(4));
      stage.style.setProperty('--rot', turn.toFixed(2));
      onFrame?.(stage, signals[0] ?? 0, progress);
    };
    // A note that starts over, or has ended, goes back to rest. A paused one keeps where its
    // signals and its turn were, so that resuming goes on from there instead of jumping.
    if (status === 'idle' || status === 'end') {
      motion.current = { signals: [0, 0, 0], turn: 0 };
      paint([0, 0, 0], status === 'end' ? 1 : 0, 0);
    }
    if (status !== 'play' || !element) return;

    let frame = 0;
    let { signals, turn } = motion.current;
    const tick = () => {
      const at = element.currentTime;
      signals = smooth(signals, levelAt(curve, at));
      turn += signals[2] * 1.4 + 0.05;
      const total =
        Number.isFinite(element.duration) && element.duration > 0
          ? element.duration
          : durationRef.current;
      motion.current = { signals, turn };
      paint(signals, total > 0 ? Math.min(1, at / total) : 0, turn);
      setSeconds((shown) => (Math.floor(at) === shown ? shown : Math.floor(at)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, curve, stageRef, onFrame]);

  // Leaving the memory or the page stops the sound; it does not start again by itself.
  useEffect(() => {
    if (paused) audio.current?.pause();
  }, [paused]);

  const toggle = useCallback(() => {
    const element = audio.current;
    if (!element) return;
    if (status === 'play') {
      element.pause();
      return;
    }
    if (status === 'end' || status === 'idle') {
      element.currentTime = 0;
      setSeconds(0);
    }
    setStatus('play');
    // A browser that refuses to play leaves the button as it was.
    void element
      .play()
      .catch(() => setStatus((current) => (current === 'play' ? 'idle' : current)));
  }, [status]);

  return { status, toggle, seconds: status === 'end' ? duration : seconds, duration };
}
