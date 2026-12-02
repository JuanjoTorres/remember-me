'use client';

import type { PublicGift } from '@remember-me/shared-types';
// First, before anything that brings the shared stylesheets: the kit sets their order.
import { midnightPostKit } from '@/features/art-directions/midnight-post';
import type { ExperienceLabels } from '../GiftExperience';
import { StageExperience } from '../StageExperience';

/**
 * C · Correo de Medianoche. A file of its own so that everything of the direction (components,
 * stylesheets, typefaces) is one piece that only its gifts download.
 */
export default function MidnightPostExperience(props: {
  gift: PublicGift;
  labels: ExperienceLabels;
  embedded?: boolean;
}) {
  return <StageExperience {...props} kit={midnightPostKit} />;
}
