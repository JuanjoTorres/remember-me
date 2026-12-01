import type { PublicGift } from '@remember-me/shared-types';
import { type Memory, stepsOf } from '../stories';

export type { Memory };

/**
 * The memories of a gift in the order they are lived: cover, one per card, the surprise and a
 * closing screen. Navigation and preloading follow the rules of `stories.ts`, which accept this
 * list as they accept the steps of the current experience.
 */
export function memoriesOf(gift: Pick<PublicGift, 'cards'>): Memory[] {
  return [...stepsOf(gift), { kind: 'end' }];
}
