'use client';

import type { ArtDirection, PublicGift } from '@remember-me/shared-types';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { StageLabels } from './stage/labels';

/** Every text of the experience, resolved on the server in the gift's language. */
export interface ExperienceLabels {
  coverEyebrow: string;
  coverFor: string;
  coverFrom: string;
  coverStart: string;
  next: string;
  previous: string;
  play: string;
  pause: string;
  triviaWrong: string;
  triviaRight: string;
  replay: string;
  watermark: string;
  /** The texts of the stage: what compositions print, the voice, the end, the surprise. */
  stage: StageLabels;
}

interface GiftExperienceProps {
  gift: PublicGift;
  labels: ExperienceLabels;
  /** Fills its container instead of the screen: the creator's preview shows it under a banner. */
  embedded?: boolean;
}

/**
 * The experience of each art direction, loaded only for a gift in that direction: its components,
 * stylesheets and typefaces are not part of what the others download.
 */
const DIRECTIONS: Record<ArtDirection, ComponentType<GiftExperienceProps>> = {
  PAPER_CUT: dynamic(() => import('./directions/PaperCutExperience')),
  WINTER_NOTEBOOK: dynamic(() => import('./directions/WinterNotebookExperience')),
  MIDNIGHT_POST: dynamic(() => import('./directions/MidnightPostExperience')),
};

/** What a recipient lives through: the gift on the stage, in the look of its art direction. */
export function GiftExperience(props: GiftExperienceProps) {
  const Direction = DIRECTIONS[props.gift.artDirection];
  return <Direction {...props} />;
}
