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

export interface CoverProps {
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
    /** Heading of the boarding pass. */
    ticketHeading: (labels: { ticketTitle: string }) => string;
  };
}
