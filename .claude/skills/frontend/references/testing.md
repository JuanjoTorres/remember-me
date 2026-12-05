# Testing the web app

Read this before writing or fixing a unit, component or browser test in `apps/web`.

Rule: never weaken, skip or delete a test to make it pass. If a test fails, the code or the test's
expectation of new intended behaviour is wrong; fix that and say which.

## Commands

| Command                  | Runs                                                                           |
| ------------------------ | ------------------------------------------------------------------------------ |
| `pnpm --filter web test` | Vitest for the web only (no Docker needed)                                     |
| `pnpm test`              | Every package through Turborepo (the API tests need Docker)                    |
| `pnpm build`             | Required before e2e; needs `NEXT_PUBLIC_API_URL` and `INTERNAL_API_URL`        |
| `pnpm test:e2e`          | `scripts/e2e.sh`: Playwright inside the official Playwright Docker image       |
| `pnpm test:e2e <args>`   | Extra arguments are passed to `playwright test` (for example a spec file name) |

## Vitest (`apps/web/vitest.config.ts`)

- Environment `jsdom`, React plugin, alias `@` to `apps/web/src`.
- Picks up `*.test.ts` and `*.test.tsx` under `apps/web/src` and `apps/web/test`. Tests sit next to the code
  they cover; tests about the app as a whole go in `apps/web/test`.
- `apps/web/test/setup.ts` loads the jest-dom matchers and unmounts after each test.
- `apps/web/test/recipient-boundaries.test.ts` gives its own tests a longer timeout (`LINT_TIMEOUT_MS`): the
  first lint of a run loads ESLint and takes about 5 s alone and 5 to 8 s when every package is tested at once, as `pnpm verify` does, and it hit the 5 s default on a CI
  runner. Every other test keeps the default, so a hang is still reported quickly.
- A test that passes locally and fails in CI on a timeout is not proof of a slow runner. On 2026-11-24 two
  such failures (`findByRole` never finding the upgrade sheet, a field holding "H" instead of the typed
  text) were one real bug: `Sheet` focused its panel a frame after opening and pulled focus out of the field
  being typed in. Read what the page contained when the test gave up before touching any timeout.
- jsdom has no `getAnimations`, no `ResizeObserver` and no layout. Tests of the stage assign a fake
  `getAnimations` to the element and stub `ResizeObserver`; with fake timers, advance the clock in separate
  `act` steps, because React applies a state change when the `act` closes. Whether the stage is really
  centred and scaled can only be checked in a browser.
- To test something that depends on frame timing, stub `requestAnimationFrame`, collect the callbacks and run
  them at the moment you choose (see the focus test in `apps/web/src/features/shared/ui/Sheet.test.tsx`).
- The config sets `NEXT_PUBLIC_API_URL` and `INTERNAL_API_URL` so `apps/web/src/config/env.ts` can be
  imported.

Helpers in `apps/web/test/render.tsx`:

- `renderApp(ui)`: renders inside `NextIntlClientProvider` (English messages) and a fresh `QueryClient`.
  Use it for anything from the editor or checkout.
- `giftView(overrides)`: a valid `GiftEditorView`; `capabilities` follow the plan through
  `PLAN_CAPABILITIES`.
- `photoCards(count)`: that many `PHOTO_TEXT` cards.

Recipient components are rendered with plain `render` from Testing Library and a hand-written `labels`
object: they must work without providers, and the test proves it.

## Test files

| File                                                                           | Covers                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/config/env.test.ts`                                              | Env parsing: trailing slash, missing public URL, non-http internal URL                                                                                                                                                      |
| `apps/web/src/i18n/locale.test.ts`                                             | `resolveLocale`: cookie, header weights, fallback                                                                                                                                                                           |
| `apps/web/test/messages.test.ts`                                               | Same keys and same placeholders in English and Spanish                                                                                                                                                                      |
| `apps/web/test/recipient-boundaries.test.ts`                                   | The lint rule: recipient files cannot import editor, checkout, Stripe (runs in the node environment)                                                                                                                        |
| `apps/web/src/features/shared/ui/Sheet.test.tsx`                               | Focus in and back, focus left alone when already inside, Tab trap, only the top sheet reacts to Escape                                                                                                                      |
| `apps/web/src/features/gift-creator/components/GiftEditor.test.tsx`            | Free editing of a draft, the picker of the look, PRO badges and summary, limits of a published free gift, server refusals, locking after delivery, the danger zone                                                          |
| `apps/web/src/app/(main)/create/[giftId]/published/PublishedScreen.test.tsx`   | The final screen of a free gift: link and QR, expiry and upgrade, paid gift, locked gift, a draft opened by hand, no access                                                                                                 |
| `apps/web/src/app/(main)/create/[giftId]/preview/PreviewScreen.test.tsx`       | The preview: banner, the gift's language, free publication, the payment sheet for PRO features, incomplete and failed publication; `toPreviewGift`                                                                          |
| `apps/web/src/features/gift-creator/components/SavedInput.test.tsx`            | Save on blur only when changed; typed text wins over a stale server value                                                                                                                                                   |
| `apps/web/src/features/gift-creator/components/SharePanel.test.tsx`            | Choosing another name for a paid link: a refusal or a failed request shows the error and can be retried                                                                                                                     |
| `apps/web/src/features/gift-creator/card-form.test.ts`                         | `toCardInput` against `CardInputSchema`; `fitWithin`                                                                                                                                                                        |
| `apps/web/src/features/gift-creator/storage.test.ts`                           | Edit link round trip, saved gifts, held vs stored token, storage unavailable                                                                                                                                                |
| `apps/web/src/features/gift-creator/api.test.ts`                               | `giftApi` sends the edit token and the grant of the last answer                                                                                                                                                             |
| `apps/web/src/features/gift-creator/useGiftEditor.test.tsx`                    | The editor sends each answer's grant back with the next call (editing session); a change cancels a load still on its way. It stubs `fetch`, the exception to mocking at `api.ts`: it tests the hook together with `giftApi` |
| `apps/web/src/features/shared/format.test.ts`                                  | Dates on the clock of the device's time zone, in the page's language                                                                                                                                                        |
| `apps/web/src/features/checkout/upgrade-triggers.test.ts`                      | `upgradeReasonFor` for every intent and plan                                                                                                                                                                                |
| `apps/web/src/features/checkout/PremiumUpgradeSheet.test.tsx`                  | Reasons, prices from the API, custom link preview and blocking, checkout request, failure                                                                                                                                   |
| `apps/web/src/features/checkout/useGiftPaymentStatus.test.ts`                  | Polling to confirmed, delayed, repeated failure, stop on unmount (fake timers)                                                                                                                                              |
| `apps/web/src/features/gift-experience/stories.test.ts`                        | Step order, navigation bounds, trivia gate, restart, `mediaAhead`                                                                                                                                                           |
| `apps/web/test/design-css.test.ts`                                             | The ported stylesheets equal the port of their reference, stay under `.kd`, prefix their keyframes; tokens equal the Design System's and the aliases give each direction its prototype values (node environment)            |
| `apps/web/src/features/art-directions/directions.test.ts`                      | Every art direction of the contract has stage data; its timings and its swatch colours equal its tokens                                                                                                                     |
| `apps/web/src/features/gift-experience/engine/phases.test.ts`                  | The phase machine: enter, leave, cut, clean canvas, ignored presses, stale timers                                                                                                                                           |
| `apps/web/src/features/gift-experience/engine/compose.test.ts`                 | Composition by orientation and text; no repeats; rotation of unmeasured photos; determinism                                                                                                                                 |
| `apps/web/src/features/gift-experience/stage/frame.test.ts`                    | The proportion of a photo frame: follows the photo whatever its proportion, 3:4 when the size is unknown                                                                                                                    |
| `apps/web/src/features/gift-experience/engine/voice-level.test.ts`             | Reading a voice curve at a playback time                                                                                                                                                                                    |
| `apps/web/src/features/gift-experience/stage/layout.test.ts`                   | The three scale bands on real screen sizes                                                                                                                                                                                  |
| `apps/web/src/features/gift-experience/stage/Stage.test.tsx`                   | `Stage` classes and sizing; `useStagePhases` with fake timers and fake animations: waits for exits, safety timer, no `getAnimations`, cut, hidden page, reduced motion                                                      |
| `apps/web/src/features/gift-creator/components/MediaInputs.test.tsx`           | A photo or a recording is delivered once uploaded; a failed upload says so and delivers nothing                                                                                                                             |
| `apps/web/src/features/gift-experience/StageExperience.test.tsx`               | Gifts on the stage in the three directions: tap-only navigation, compositions, trivia, the four surprises, voice, end, line breaks, emoji, long names                                                                       |
| `apps/web/src/features/art-directions/winter-notebook/winter-notebook.test.ts` | Cuaderno de Invierno: letter timing, handwritten lines and sizes, the strokes of the voice, its compositions                                                                                                                |
| `apps/web/src/features/art-directions/text.test.ts`                            | Emoji kept in one piece when a text is split; titles stepped down for long names                                                                                                                                            |
| `apps/web/src/features/gift-experience/stage/fit-text.test.ts`                 | How much a text is shrunk to end inside its place                                                                                                                                                                           |
| `apps/web/src/features/gift-reveal/surprise-machine.test.ts`                   | Classes of each surprise, the split-flap word and frames, the scratched share                                                                                                                                               |
| `apps/web/src/features/gift-experience/interactions/useVoice.test.ts`          | The three smoothed voice signals and the clock                                                                                                                                                                              |
| `apps/web/src/features/gift-experience/usePreloadMedia.test.ts`                | Next media is requested early and never twice                                                                                                                                                                               |

## Writing a component test

- Model for the editor side: `apps/web/src/features/checkout/PremiumUpgradeSheet.test.tsx`. Model for the
  recipient side: `apps/web/src/features/gift-experience/StageExperience.test.tsx` (fake timers, advanced in
  steps; labels from `apps/web/test/experience-labels.ts`).
- Mock at the feature's `api.ts` with `vi.mock`, never `fetch` (except `useGiftEditor.test.tsx`, see the
  table). `GiftEditor.test.tsx` builds the object that
  `giftApi` returns by hand: add new `giftApi` functions there.
- Mock `next/navigation` when the component uses the router; mock `canvas-confetti` when it celebrates.
- Find elements by role and accessible name, using the English message text. `data-testid` exists only where
  there is no role or text to use (`slug-preview`, `scratch-surface`, `watermark`, `stage`).
- Drive it with `userEvent`. Sheets and story steps animate, so wait with `findBy…` for what appears next.
- Side effects are injected where they would leave the page: `PremiumUpgradeSheet` takes `redirect`.
- Pure logic (`stories.ts`, `surprise-machine.ts`, `upgrade-triggers.ts`, `storage.ts`, `toCardInput`) is tested
  without rendering. Put new logic in a pure function first.
- Time-based hooks use fake timers and pass short intervals through the hook's options.

## Playwright (`apps/web/playwright.config.ts`)

- One project, `mobile-chrome` (Pixel 7 profile), browser locale `en-US`, one worker, no retries, clipboard
  permissions granted, traces kept on failure.
- It starts three servers itself and does not reuse running ones: the Stripe stand-in
  (`apps/web/e2e/fake-stripe.mjs`), the built API (the compiled entry point of `apps/api`, with test credentials
  and `STRIPE_API_BASE_URL` pointing at the stand-in, and `GIFT_CREATION_LIMIT_PER_HOUR` raised because
  every test starts its gifts from the same address), and the built web app from the standalone output.
  So `pnpm build` must have run for both apps, and the ports in the config must be free.
- `scripts/e2e.sh` starts Postgres and storage with Docker Compose, applies migrations, and runs Playwright
  in the Playwright container on the compose network, passing `E2E_DATABASE_URL` and `E2E_STORAGE_URL`.
- `WEBHOOK_SECRET` is exported from the config so helpers can sign webhooks.

Files in `apps/web/e2e`:

| File                   | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gift-flow.spec.ts`    | Free flow: create, upload a photo, try PRO features without any paywall and take them out again, preview, publish free, QR download, fixed recipient name, limits of a published free gift, edit link in a clean browser, no access without it, the recipient in another locale, the recipient bundle check, the Spanish 404, and the irreversible deletion (link and photo gone). The recipient moves by taps on the stage and ends on the closing screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `premium-flow.spec.ts` | A free draft with trivia and scratch card, the preview, the payment asked for on publishing, the custom link behind its code, waiting page, forged and duplicated webhooks, both QR formats, the link reported as taken, premium editor, trivia, scratching by touch; and a payment confirmed with no webhook at all, started from the upgrade link of the preview; and a paid look picked on a draft, seen in the preview, asked to be paid for on publishing and changed back to the free one. The recipient scratches the new card by touch, on the stage; scratching with a mouse on a laptop is in `stage.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `stage.spec.ts`        | Gifts on the stage, made through the API. The whole journey by taps in Papel Recortado and in Correo de Medianoche; the stage centred and scaled on a Pixel 7 and on a 375 × 667 phone, never seen unscaled; the scratch card rubbed and the stub of the boarding pass pulled (by mouse); the scratch card on a laptop, reached by the keyboard, with strokes that go on across the bare stage after it gives way and do not turn the page; each of the three directions downloading its own look and nothing of the others; the line breaks a creator wrote; and, in the three directions, texts as long as the contract allows kept in their place on a short phone (a poem under a landscape and under a portrait photo, a trivia, a prize, the prize under the scratch surface, the caption of a voice note, the longest message each composition of Papel Recortado and Correo de Medianoche is chosen for beside a portrait frame); each photo frame in the proportion of its photo and on the stage, on a short phone and a laptop; and the photo of the prize in the proportion and at the size its designed box allows for a tall (9:16), a very tall (1:6) and a wide (2:1) photo, in the three directions |
| `helpers.ts`           | `startGift`, `addTextCard`, `fillSurprise`, `lastCheckoutSession`, `deliverPaidWebhook`, `recordScripts`; for a gift on the stage, `stageOf`, `settled`, `tapForward`, `tapBack`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `fixtures.ts`          | Small valid PNG buffers for uploads: `PHOTO` (landscape, 4:3), `PORTRAIT_PHOTO` (3:4), `TALL_PHOTO` (9:16, like a phone screenshot), `VERY_TALL_PHOTO` (1:6) and `WIDE_PHOTO` (2:1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `fake-stripe.mjs`      | Answers the Stripe calls the API makes; Checkout "completes" by returning the success URL. Test hooks under `/__sessions` list sessions and mark one paid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Writing an e2e flow

- Start from `startGift` and the other helpers; add a helper when two specs need the same steps.
- Use a fresh browser context for a second person (recipient, another device) instead of reusing the page.
- Payment: the stand-in redirects straight to the success page. Then either deliver the webhook with
  `deliverPaidWebhook(session, amount)` or mark the session paid through the stand-in to exercise
  `POST /payments/confirm`.
- A new Stripe endpoint used by the API needs a route in `fake-stripe.mjs`; new prices go in its `PRICES`
  map and in the API `env` of the Playwright config.
- Use unique values where the database is shared between runs (the premium spec adds a timestamp to its
  custom link).
- Anything loaded by the recipient page: keep or extend the marker list in the bundle check.

## Decisions

None recorded yet.

## Change checklist

- New behaviour: a test next to the code; a changed user flow: the matching e2e spec.
- New test helper or fixture: add it to the lists above.
- Changed message text: update the lookups in tests and specs, not the other way round.
- New env var for the web: the `env` block in `apps/web/vitest.config.ts` and, if the server needs it, in
  `apps/web/playwright.config.ts`.
- Changed how tests are run (scripts, images, ports): this file and the `ops` skill.
