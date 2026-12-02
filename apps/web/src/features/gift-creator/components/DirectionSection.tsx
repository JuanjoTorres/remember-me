'use client';

import type { ArtDirection, GiftEditorView } from '@remember-me/shared-types';
import { ArtDirectionSchema, DEFAULT_ART_DIRECTION } from '@remember-me/shared-types';
import { useTranslations } from 'next-intl';
import { DIRECTION_STAGE } from '@/features/art-directions/directions';
import type { GiftEditor } from '../useGiftEditor';

/** Every direction of the contract, in the order they are offered: the free one first. */
export const DIRECTIONS: readonly ArtDirection[] = [
  DEFAULT_ART_DIRECTION,
  ...ArtDirectionSchema.options.filter((artDirection) => artDirection !== DEFAULT_ART_DIRECTION),
];

/**
 * A miniature of a direction in its own colours. They are the gift's colours, not the editor's, so
 * they come from the direction and not from the tokens of the site.
 */
function Swatch({ artDirection }: { artDirection: ArtDirection }) {
  const { bg, text, accent, secondary } = DIRECTION_STAGE[artDirection].swatch;
  return (
    <span
      aria-hidden
      className="border-line relative block h-16 w-12 shrink-0 overflow-hidden rounded-lg border"
      style={{ backgroundColor: bg }}
    >
      <span
        className="absolute top-2 left-2 h-6 w-8 rounded-sm"
        style={{ backgroundColor: secondary }}
      />
      <span
        className="absolute top-6 right-1.5 size-3 rounded-full"
        style={{ backgroundColor: accent }}
      />
      <span className="absolute bottom-4 left-2 h-0.5 w-7" style={{ backgroundColor: text }} />
      <span
        className="absolute bottom-2.5 left-2 h-0.5 w-5 opacity-60"
        style={{ backgroundColor: text }}
      />
    </span>
  );
}

/** The look of the whole gift for its recipient. */
export function DirectionSection({ gift, editor }: { gift: GiftEditorView; editor: GiftEditor }) {
  const t = useTranslations('creator');
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">{t('lookTitle')}</legend>
      {DIRECTIONS.map((artDirection) => {
        const selected = gift.artDirection === artDirection;
        // Marks what the plan of the gift does not include; nothing is blocked on a draft.
        const pro = !gift.capabilities.artDirections.includes(artDirection);
        return (
          <button
            key={artDirection}
            type="button"
            aria-pressed={selected}
            onClick={() =>
              // Always saved, also the one shown as chosen: an earlier pick may still be on its way.
              editor.attempt(
                { kind: 'PICK_ART_DIRECTION', artDirection },
                () => void editor.run((api) => api.update({ artDirection })),
              )
            }
            className={`relative flex min-h-11 w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left ${
              selected ? 'border-ember ring-ember ring-1' : 'border-line'
            }`}
          >
            <Swatch artDirection={artDirection} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{t(`look.${artDirection}`)}</span>
              <span className="text-ink-soft block text-xs leading-snug">
                {t(`lookDescription.${artDirection}`)}
              </span>
            </span>
            {pro && (
              <span className="bg-gold/25 text-ink absolute top-2 right-2 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold">
                {t('premiumBadge')}
              </span>
            )}
          </button>
        );
      })}
    </fieldset>
  );
}
