import type { ArtDirection, PhotoShot } from '@remember-me/shared-types';
import type { ComponentType, ReactNode } from 'react';

/**
 * What an art direction gives the stage: its compositions and the look of every kind of memory.
 * The components here only draw. What happens (navigation, the voice, the trivia, the steps of a
 * surprise) is decided by `gift-experience` and `gift-reveal`, which pass it down as props and as
 * classes on the stage, exactly as the stylesheets of the Design System expect.
 */

/** What a composition is good at; `pickCompositions` reads it to choose one per card. */
export interface KitComposition {
  id: string;
  shots: Partial<Record<PhotoShot, number>>;
  orientations: Partial<Record<'portrait' | 'landscape' | 'square', number>>;
  maxText: number;
  photo: 'required' | 'none' | 'optional';
}

/** Texts that only some directions print, resolved in the gift's language like every other. */
export interface DirectionTexts {
  /** The two lines of a "handmade" rubber stamp. */
  handmade: readonly [string, string];
  /** Printed heading of a postcard. */
  postcardHeading: string;
  /** "Post · No. 5": the inscription of a postage stamp, for the card on stage. */
  postStamp: string;
  /** "— Luis", or empty. */
  signature: string;
  /**
   * Words the prototype stylesheets write themselves, in Spanish (`content: 'para ti'`). The stage
   * hands them over as custom properties so that a direction's own stylesheet can write them in
   * the gift's language: the tag of the gift box, and the stamps of a right and a wrong answer.
   */
  forYou: string;
  yes: string;
  no: string;
}

export interface CoverProps {
  texts: DirectionTexts;
  eyebrow: string;
  /** "For Ana", with the name in it when there is one. */
  forText: string;
  /** The recipient's name, to set it apart inside `forText`. Empty when there is none. */
  name: string;
  /** "From Luis", or empty. */
  fromText: string;
  startText: string;
  onStart: () => void;
}

export interface PhotoProps {
  texts: DirectionTexts;
  composition: string;
  imageUrl: string | null;
  text: string;
  /** Position of the card among the cards, from 1. */
  number: number;
  /** Texts some compositions print: a ribbon, the line of a postcard, the caption of a stamp. */
  ribbon: string;
  postcardTitle: string;
  postcardName: string;
  postcardLine: string;
  stampCaption: string;
}

export type VoiceStatus = 'idle' | 'play' | 'pause' | 'end';

export interface VoiceProps {
  status: VoiceStatus;
  onToggle: () => void;
  /** Accessible name of the button for the current status. */
  buttonLabel: string;
  /** "0:03 / 0:12". */
  time: string;
  caption: string;
  imageUrl: string | null;
}

export interface TriviaProps {
  question: string;
  options: readonly string[];
  /** Options already tried and wrong. */
  wrong: ReadonlySet<number>;
  /** The right option once it has been chosen, otherwise `null`. */
  solved: number | null;
  onPick: (option: number) => void;
  hint: string;
  successMessage: string;
}

export interface EndProps {
  texts: DirectionTexts;
  title: string;
  /** "Made with care by Luis.", or empty. */
  fromText: string;
  replayLabel: string;
  onReplay: () => void;
  /** The link a free gift carries, already rendered by the caller. */
  watermark: ReactNode;
}

export interface DirectionKit {
  direction: ArtDirection;
  compositions: readonly KitComposition[];
  Cover: ComponentType<CoverProps>;
  Photo: ComponentType<PhotoProps>;
  Voice: ComponentType<VoiceProps>;
  /** Classes the stage carries while a voice note or a trivia of this direction is on it. */
  voiceClass: string;
  /**
   * For a direction that draws the voice itself: called on every frame of the playback with the
   * stage, the level of the voice (0 to 1) and how far it has played (0 to 1), and with zeros when
   * a note is at rest.
   */
  onVoiceFrame?: (stage: HTMLElement, level: number, progress: number) => void;
  triviaClass: string;
  Trivia: ComponentType<TriviaProps>;
  End: ComponentType<EndProps>;
  surprise: {
    /** What sits behind the surprise: the direction's own decoration. */
    Backdrop: ComponentType;
    /** The frame of the photo of the prize, around the image it is given. */
    PrizePhoto: ComponentType<{ imageUrl: string }>;
    /** Paints the surface to scratch on a canvas of the given size. */
    paintScratchSurface: (
      context: CanvasRenderingContext2D,
      width: number,
      height: number,
      label: string,
    ) => void;
    /** Colour of the flakes that fall while scratching. */
    flakeColour: string;
    /** Which of the two invitations is painted on the surface: "Scratch here" or the handwritten one. */
    scratchLabel: 'here' | 'hand';
    /** Heading of the boarding pass. */
    /** The passing shine of the surface, as the three numbers of an RGB colour. White if absent. */
    shineColour?: string;
    ticketHeading: (labels: {
      ticketTitle: string;
      ticketOneWay: string;
      ticketNight: string;
    }) => string;
    /** What is written on the letter that comes out of the envelope. */
    letter: (to: { name: string; fallback: string }) => string;
  };
}
