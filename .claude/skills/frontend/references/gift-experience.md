# The recipient experience (`gift-experience`)

Read this before touching what a recipient sees at a gift's link (`/[code]`, or `/[code]/for/[name]` for a
custom link): loading the gift, the texts, navigation, the memories, audio, preloading.

This is the critical path: a phone that scanned a QR code. It must stay small and must not show a loading
state between memories. Every gift is shown on the stage of the Design System, in the look of its art
direction; how the stage, the directions and the text fitting work is in
`.claude/skills/frontend/references/design-system.md`, and the surprise in
`.claude/skills/frontend/references/gift-reveal.md`.

## Flow

1. Both gift routes (`apps/web/src/app/(gift)/[code]/page.tsx` and
   `apps/web/src/app/(gift)/[code]/for/[name]/page.tsx`) render `GiftPage`
   (`apps/web/src/features/gift-experience/GiftPage.tsx`, server) with their params. It calls
   `getPublicGift(link)`; `null` means `notFound()`.
2. It calls `experienceLabels(gift)` and renders `GiftExperience` with `gift` and `labels`.
3. `GiftExperience` (`apps/web/src/features/gift-experience/GiftExperience.tsx`, client) picks the
   experience of `gift.artDirection` from `DIRECTIONS`, each loaded with `next/dynamic`: one file per
   direction in the `directions` folder, which is `StageExperience` with that direction's kit.
4. `StageExperience` (`apps/web/src/features/gift-experience/StageExperience.tsx`) walks the memories:
   cover, one per card, the surprise (`StageSurprise`), a closing screen.

## Loading on the server (`apps/web/src/features/gift-experience/get-public-gift.ts`)

- Takes the link as `{ code, name? }` and fetches `GET /public/gifts/:code` or
  `GET /public/gifts/:code/for/:name` from `getServerEnv().INTERNAL_API_URL` with `cache: 'no-store'`.
  It uses `fetch` directly, not the shared API client.
- Wrapped in React `cache`, so `generateMetadata` and the page share one request.
- Forwards the first address of the incoming `x-forwarded-for` header as `X-Forwarded-For`, so the API rate
  limits per visitor and not per web server.
- 404 returns `null`; any other failure throws and ends in `apps/web/src/app/(gift)/error.tsx`.
- The result is typed as `PublicGift` (`packages/shared-types/src/gifts.ts`) without runtime validation.

## Labels (`apps/web/src/features/gift-experience/labels.ts`)

`experienceLabels` resolves every text on the server with `getTranslations`, passing `gift.locale` and the
`experience` namespace: the gift is shown in the language it was written in, whatever the phone's language
is. It returns the `ExperienceLabels` object (declared in `GiftExperience.tsx`), including `stage`
(`StageLabels`, `apps/web/src/features/gift-experience/stage/labels.ts`): what compositions print, the
voice, the end, and the texts of the surprise (`SurpriseLabels`). The object itself is built by
`buildExperienceLabels` (`apps/web/src/features/gift-experience/build-labels.ts`), a pure function that
takes a translator of the `experience` namespace. A text that depends on the card on stage keeps a
placeholder (`{n}`, `{percent}`, `{word}`) for whoever draws it. The creator's preview calls the same
function in the browser (`apps/web/src/app/(main)/create/[giftId]/preview/PreviewScreen.tsx`), so preview
and recipient page cannot drift apart.

Client components in this feature never call `useTranslations`: there is no provider on this route. A new
text means a new key in the labels, a line in `buildExperienceLabels`, and the message in both languages.

## Navigation

- Rules, without React, in `apps/web/src/features/gift-experience/stories.ts`: `stepsOf` (cover, cards,
  surprise; `memoriesOf` in the engine adds the end), `canAdvance` (false on the last memory and on an
  unsolved trivia), `mediaAhead`.
- **By tap only** (owner decision, 2026-12-02): nothing advances by itself. A click on the left third of
  the frame goes back, anywhere else forward; arrow keys and two buttons that show on keyboard focus do
  the same. A click on a button, link or canvas is not a tap, nor the click that ends a gesture begun on
  one, nor a drag across the bare frame (more than `TAP_SLOP`, 10 px, between pressing and letting go:
  scratching on with a mouse after the surface has given way; a press the browser cancels is forgotten). The surprise holds the recipient until it has been opened once in the visit.
- `embedded` (the creator's preview) fills its container and renders a `div` instead of the `main`
  landmark.

## Audio

`useVoice` (`apps/web/src/features/gift-experience/interactions/useVoice.ts`) creates the `Audio`
element, starts idle (nothing sounds until asked), pauses when the memory leaves or the page is hidden,
and writes the motion of the voice on the stage from the curve the API measured.

## Preloading (`apps/web/src/features/gift-experience/usePreloadMedia.ts`)

While a memory is shown, `usePreloadMedia(memories, index, revealImageUrl)` requests the media that
`mediaAhead` returns for the following ones, creating `Image` and `Audio` objects. It keeps them in a ref
map so a file is never requested twice and the request is not cancelled by garbage collection.

## What must stay out of this bundle

- `gift-creator`, `checkout`, Stripe: blocked by lint.
- Value imports from `@remember-me/shared-types` (they pull in Zod): use `import type`.
- `apps/web/src/features/shared/api/client.ts`, TanStack Query, `NextIntlClientProvider`.
- Framer Motion and `canvas-confetti`: the stage animates with the ported stylesheets. They are still
  used by the editor and the payment return.
- `apps/web/e2e/gift-flow.spec.ts` fails if the scripts served to the recipient contain the markers it lists
  (edit token header, slug preview test id, checkout endpoint, the storage key, "stripe").
- A direction's components, stylesheets and fonts are downloaded only by its gifts
  (`apps/web/e2e/stage.spec.ts`).

## Decisions

- 2026-12-02: a gift moves only when the recipient taps (or uses the keyboard); nothing advances by
  itself.
- 2026-12-02: the experience that existed before the Design System was removed once its last direction
  was rebuilt (phase 4).
- 2026-12-05: a known limit is left as it is. A press that starts on the stage and is let go outside it
  leaves its starting point stored, so the next click that brings no press of its own (assistive
  technology, a synthetic click) is dropped as a drag when it lands more than `TAP_SLOP` away. The arrow
  keys and the `kd-nav` buttons are not affected.

## Change checklist

- New text: the labels, `buildExperienceLabels`, both message files (`experience` namespace).
- New card type: the kits of the three directions (`apps/web/src/features/art-directions/kit.ts`), a
  branch in `StageExperience.tsx`, `mediaOf` in `stories.ts` if it carries media; plus the editor and
  contract side (`.claude/skills/frontend/references/gift-creator.md`).
- Navigation or preloading rule: `stories.ts` with `apps/web/src/features/gift-experience/stories.test.ts`
  and `apps/web/src/features/gift-experience/usePreloadMedia.test.ts`.
- Any change here: `apps/web/src/features/gift-experience/StageExperience.test.tsx`, and in a browser the
  recipient part of `apps/web/e2e/gift-flow.spec.ts` and `apps/web/e2e/stage.spec.ts`.
- `PublicGift` shape or the public endpoint changed: `.claude/skills/backend/references/contracts.md` and
  `.claude/skills/backend/references/endpoints.md`.
