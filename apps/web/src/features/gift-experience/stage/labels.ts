import type { DirectionTexts } from '@/features/art-directions/kit';
import type { SurpriseLabels } from '@/features/gift-reveal/StageSurprise';

/**
 * Texts of the experience on the stage of the Design System, on top of the ones the current
 * experience already has. Resolved on the server in the gift's language, like every other.
 */
export interface StageLabels {
  /** "For Ana · For Ana": the ribbon of a composition. */
  ribbon: string;
  /** "POSTCARD No. {n} · FROM LUIS", with `{n}` left in it. */
  postcardLine: string;
  /** "No. {n}", with `{n}` left in it. */
  stampCaption: string;
  voiceAgain: string;
  /** What only some directions print; `postStamp` keeps `{n}` in it. */
  texts: DirectionTexts;
  endTitle: string;
  endFrom: string;
  surprise: SurpriseLabels;
}
