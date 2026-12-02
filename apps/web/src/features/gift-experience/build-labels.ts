import type { PublicGift } from '@remember-me/shared-types';
import type messages from '../../../messages/en.json';
import { BRAND_NAME } from '@/features/shared/brand';
import type { ExperienceLabels } from './GiftExperience';

/** A translator bound to the `experience` namespace, in whatever language the gift is written in. */
export type ExperienceTranslator = (
  key: keyof (typeof messages)['experience'],
  values?: Record<string, string>,
) => string;

/**
 * Every text of the experience for one gift. Pure, so that the recipient page can resolve it on
 * the server and the creator's preview in the browser, with the same result.
 */
export function buildExperienceLabels(
  t: ExperienceTranslator,
  gift: Pick<PublicGift, 'recipientName' | 'senderName'>,
): ExperienceLabels {
  const { recipientName: name, senderName: sender } = gift;
  const coverFor = name ? t('coverFor', { name }) : t('coverForNoName');
  // The number of a card is not known here: `{n}` stays in the text for whoever draws the card.
  const number = '{n}';
  return {
    coverEyebrow: t('coverEyebrow'),
    coverFor,
    coverFrom: gift.senderName ? t('coverFrom', { name: gift.senderName }) : '',
    coverStart: t('coverStart'),
    next: t('next'),
    previous: t('previous'),
    play: t('play'),
    pause: t('pause'),
    triviaWrong: t('triviaWrong'),
    triviaRight: t('triviaRight'),
    continue: t('continue'),
    replay: t('replay'),
    watermark: t('watermark', { brand: BRAND_NAME }),
    reveal: {
      BASIC: t('revealBasic'),
      SCRATCH_CARD: t('revealScratch'),
      TICKET: t('revealTicket'),
      GIFT_BOX: t('revealBox'),
      revealNow: t('revealNow'),
      ticketTitle: t('ticketTitle'),
      ticketPassenger: t('ticketPassenger'),
    },
    stage: {
      ribbon: name ? t('stageRibbon', { name }) : t('stageRibbonNoName'),
      postcardLine: sender
        ? t('stagePostcardLine', { number, name: sender })
        : t('stagePostcardLineNoName', { number }),
      stampCaption: t('stageStampCaption', { number }),
      voiceAgain: t('voiceAgain'),
      texts: {
        handmade: [t('stageHandmade1'), t('stageHandmade2')],
        postcardHeading: t('stagePostcardHeading'),
        postStamp: t('stagePostStamp', { number }),
        signature: sender ? `— ${sender}` : '',
        forYou: t('stageForYou'),
        yes: t('stageYes'),
        no: t('stageNo'),
      },
      endTitle: name ? t('endTitle', { name }) : t('endTitleNoName'),
      endFrom: sender ? t('endFrom', { name: sender }) : '',
      surprise: {
        envelopeTips: [0, 1, 2, 3].map((step) =>
          t(`surpriseEnvelope${step}` as 'surpriseEnvelope0'),
        ),
        boxTips: [0, 1, 2].map((step) => t(`surpriseBox${step}` as 'surpriseBox0')),
        ticketTips: [0, 1, 2, 3].map((step) => t(`surpriseTicket${step}` as 'surpriseTicket0')),
        scratchTip: t('surpriseScratch'),
        scratchProgress: t('surpriseScratchProgress', { percent: '{percent}' }),
        scratchHere: t('revealScratch'),
        scratchByHand: t('surpriseScratchByHand'),
        showMe: t('revealNow'),
        again: t('surpriseAgain'),
        openEnvelope: t('surpriseOpenEnvelope'),
        openBox: t('surpriseOpenBox'),
        scratchSurface: t('surpriseScratchSurface'),
        tearStub: t('surpriseTearStub'),
        letter: coverFor,
        ticketTitle: t('ticketTitle'),
        ticketOneWay: t('ticketOneWay'),
        ticketPassenger: name
          ? t('ticketPassengerLine', { passenger: t('ticketPassenger'), name })
          : t('ticketPassenger'),
        ticketSeat: t('ticketSeat'),
        ticketStub: t('ticketStub'),
        ticketStamp: [t('ticketStamp1'), t('ticketStamp2')],
        destinationHidden: t('ticketDestinationHidden'),
        destination: t('ticketDestination', { word: '{word}' }),
        flapFallback: t('ticketFlapFallback'),
      },
    },
  };
}
