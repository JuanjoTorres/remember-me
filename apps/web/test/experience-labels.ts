import type { PublicGift } from '@remember-me/shared-types';
import { createTranslator } from 'next-intl';
import messages from '../messages/en.json';
import { buildExperienceLabels } from '../src/features/gift-experience/build-labels';
import type { ExperienceLabels } from '../src/features/gift-experience/GiftExperience';

/** The texts of the experience in English for a gift, built as the application builds them. */
export function englishLabels(
  gift: Pick<PublicGift, 'recipientName' | 'senderName'>,
): ExperienceLabels {
  const translate = createTranslator({
    locale: 'en',
    messages: { experience: messages.experience },
    namespace: 'experience',
  });
  return buildExperienceLabels((key, values) => translate(key, values), gift);
}
