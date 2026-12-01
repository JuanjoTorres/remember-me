import { ImageMetaSchema, VoiceCurveSchema } from '@remember-me/shared-types';
import { z } from 'zod';
import { defineEvent } from './event-bus.js';

/** A Stripe Checkout payment for a gift was confirmed by a verified webhook. */
export const PaymentSucceededEvent = defineEvent(
  'payment.succeeded',
  z.object({
    orderId: z.string(),
    giftId: z.uuid(),
    /** Custom link bought with the order bump, if any. */
    customSlug: z.string().nullable(),
    /** Email the buyer gave at checkout. Absent in events stored before it existed. */
    customerEmail: z.string().nullable().optional(),
  }),
);
export type PaymentSucceededPayload = z.infer<typeof PaymentSucceededEvent.schema>;

/** A gift and its cards were deleted by their creator. */
export const GiftDeletedEvent = defineEvent('gift.deleted', z.object({ giftId: z.uuid() }));
export type GiftDeletedPayload = z.infer<typeof GiftDeletedEvent.schema>;

/** A confirmed payment could not be applied to its gift, so the money has to be returned. */
export const PaymentUnappliedEvent = defineEvent(
  'payment.unapplied',
  z.object({ orderId: z.string(), giftId: z.uuid(), reason: z.enum(['GIFT_NOT_FOUND']) }),
);
export type PaymentUnappliedPayload = z.infer<typeof PaymentUnappliedEvent.schema>;

/** Cards of a gift were saved pointing at these uploaded files, which have nothing measured yet. */
export const GiftMediaUsedEvent = defineEvent(
  'gift.media-used',
  z.object({ giftId: z.uuid(), urls: z.array(z.string().max(500)).min(1).max(10) }),
);
export type GiftMediaUsedPayload = z.infer<typeof GiftMediaUsedEvent.schema>;

/** An uploaded file of a gift was measured: the size and subject of a photo, the curve of a voice. */
export const MediaMeasuredEvent = defineEvent(
  'media.measured',
  z.object({
    giftId: z.uuid(),
    /** Public URL of the file, as cards store it. */
    url: z.string().max(500),
    imageMeta: ImageMetaSchema.nullable(),
    voiceCurve: VoiceCurveSchema.nullable(),
  }),
);
export type MediaMeasuredPayload = z.infer<typeof MediaMeasuredEvent.schema>;
