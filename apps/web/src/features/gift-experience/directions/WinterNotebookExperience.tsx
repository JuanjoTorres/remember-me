'use client';

import type { PublicGift } from '@remember-me/shared-types';
// First, before anything that brings the shared stylesheets: the kit sets their order.
import { winterNotebookKit } from '@/features/art-directions/winter-notebook';
import type { ExperienceLabels } from '../GiftExperience';
import { StageExperience } from '../StageExperience';

/**
 * B · Cuaderno de Invierno, the free direction. A file of its own so that everything of the
 * direction (components, stylesheets, typefaces) is one piece that only its gifts download.
 */
export default function WinterNotebookExperience(props: {
  gift: PublicGift;
  labels: ExperienceLabels;
  embedded?: boolean;
}) {
  return <StageExperience {...props} kit={winterNotebookKit} />;
}
