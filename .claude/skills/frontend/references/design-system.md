# The recipient Design System and its integration plan

Read this before working on the redesign of what a recipient sees after scanning the QR code: art
directions, the stage, phases, compositions, the voice visual, trivia skins and the surprises.

**Status (2026-12-02): phases 0 to 5 built; the wrap-up of phase 5 waits for the owner.** Every gift is shown on the stage of the Design System, in
the look of its direction: `WINTER_NOTEBOOK` (free and default), `PAPER_CUT` and `MIDNIGHT_POST` ("Built
in phase 2", "3" and "4"). The experience that existed before was removed in phase 4. The editor offers
the three directions since phase 5 ("Built in phase 5"). What is under "Target architecture" and "Technical choices" and not listed as built is
still a plan. Each phase updates this file: what it built moves from plan to fact, with real file paths.

## Where the design lives

| Path                                   | Content                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `docs/design-system/DESIGN_SYSTEM.md`  | Model composition × animation × theme, the three directions, frames, legibility     |
| `docs/design-system/MOTION_SYSTEM.md`  | Phases ON → VISIBLE → OFF, navigation contract, catalogues, voice, trivia, surprise |
| `docs/design-system/COMPONENTS.md`     | Data, states and interactions of each component, tied to the real contract          |
| `docs/design-system/design-tokens.css` | Shared and per-direction tokens (`data-kardoo-theme`); the JSON file is a superset  |
| `docs/design-system/reference/k.css`   | Prototype CSS, formatted: `k` shared base, `a` / `b` / `c` directions, `s`, `v`     |

- The stylesheets in `docs/design-system/reference` are the **source of truth** for keyframes and
  geometry. They are the prototype's stylesheets formatted with the repository's Prettier config.
- The design documents do not agree on their iteration number: `docs/design-system/design-tokens.css`
  and the prototype say 7; `docs/design-system/design-tokens.json`,
  `docs/design-system/MOTION_SYSTEM.md` and `docs/design-system/COMPONENTS.md` say 6, and
  `docs/design-system/DESIGN_SYSTEM.md` says it consolidates iterations 1 to 6. Where a document and the
  reference CSS differ, the CSS wins.
- `docs/design-system/design-tokens.json` has five colours the CSS token file lacks (`secondaryDark`,
  `sage`, `sepia`, `sepiaDark`, `duotoneLight`), and `--k-brand-gold` (`brandGold` in the JSON) appears in both token files but only
  in prototype HTML, not in the reference CSS. Phase 1 settles which ones the application needs.
- **The interactive prototypes are not in Git** (owner decision, 2026-12-01: the repository is public
  and they bundle the Claude Design runtime, whose redistribution terms are unknown). They live only on
  the owner's machine, in the ignored folder `docs/design-system/prototype`, with a README that says how
  to open them; a fresh clone and CI do not have them. If the folder is missing, ask the owner for it and
  work from the reference CSS meanwhile. The owner keeps them until the result is validated.
- Their dark control strip under each stage (previous / next, auto, orientation, focus) belongs to the
  prototype, not to the product.
- Prototype format: HTML with `{{ }}` templates, `<sc-if>`, `<sc-for>` and a `Component extends DCLogic`
  class (pseudo-React). The logic for phases, simulated voice, trivia and surprises is in that script and
  has to be ported to hooks.

## Built so far (phase 1)

Contract and API (details in `.claude/skills/backend/references/contracts.md` and
`.claude/skills/backend/references/gifts.md`): `artDirection` on the gift (free default
`WINTER_NOTEBOOK`, the other two paid), `imageMeta` on photo payloads, `voiceCurve` on voice notes,
both measured by the API after the upload (`.claude/skills/backend/references/media-qr.md`).

| File                                                            | What it is                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `apps/web/src/features/art-directions/directions.ts`            | Per direction: theme name, stage class, phase timings. No components yet                               |
| `apps/web/src/features/art-directions/shared/tokens.css`        | Copy of `docs/design-system/design-tokens.css`, byte for byte                                          |
| `apps/web/src/features/art-directions/shared/aliases.css`       | Hand-written: the prototype's short variable names as aliases of the tokens, under `.kd`               |
| `apps/web/src/features/art-directions/shared/motion.css`        | Port of reference `k.css`. Also `surprises.css` (`s.css`) and `voice.css` (`v.css`) in the same folder |
| `apps/web/src/features/art-directions/shared/stage.css`         | Hand-written: the frame around the stage and how the stage is centred in it                            |
| `apps/web/test/design-css/port.ts`                              | The program that ports a reference stylesheet                                                          |
| `apps/web/src/features/gift-experience/engine/timeline.ts`      | `memoriesOf`: cover, cards, surprise, end. Navigation rules stay in `stories.ts`, which accepts both   |
| `apps/web/src/features/gift-experience/engine/phases.ts`        | The phase machine: `on`, `vis`, `off`, `cut`, `gap` (clean canvas), with its tokens and deadlines      |
| `apps/web/src/features/gift-experience/engine/compose.ts`       | `pickCompositions`: scores the compositions a direction declares (`CompositionSpec`) for each card     |
| `apps/web/src/features/gift-experience/engine/voice-level.ts`   | `levelAt`: reads a voice curve at a playback time                                                      |
| `apps/web/src/features/gift-experience/stage/layout.ts`         | `stageLayout`: the three scale bands                                                                   |
| `apps/web/src/features/gift-experience/stage/Stage.tsx`         | Frame + scaled stage; carries theme, phase and state classes; imports the shared stylesheets           |
| `apps/web/src/features/gift-experience/stage/useStagePhases.ts` | Runs the phase machine: timers, the wait for exit animations (`exit-animations.ts`), hidden page       |
| `apps/web/src/features/gift-experience/stage/useStageLayout.ts` | Measures the frame with a `ResizeObserver`. `media.ts` next to it: reduced motion and hidden page      |
| `apps/api/src/modules/media/media-measurement.service.ts`       | API: announces the size of each photo (known on upload) and measures voice curves in the background    |

## Built in phase 2: Papel Recortado

| File                                                                      | What it is                                                                                                                                                                        |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/features/art-directions/kit.ts`                             | `DirectionKit`: what a direction gives the stage (compositions, the look of each memory, the surprise's material). Components there only draw                                     |
| `apps/web/src/features/art-directions/paper-cut/index.tsx`                | `paperCutKit`: the prototype's markup for the cover, arch, paper layers, postcard, "paper sun" voice, trivia tiles and end; the scratch surface; and the order of the stylesheets |
| `apps/web/src/features/art-directions/paper-cut/paper-cut.css`            | Port of reference `a.css`                                                                                                                                                         |
| `apps/web/src/features/art-directions/paper-cut/extras.css`               | Hand-written: the typefaces, the rules the prototype pages kept in their own `<style>`, and what a real gift needs                                                                |
| `apps/web/src/features/gift-experience/StageExperience.tsx`               | The experience on the stage: navigation, progress, which memory is on, and the state classes of the stage                                                                         |
| `apps/web/src/features/gift-experience/directions/PaperCutExperience.tsx` | `StageExperience` with the kit of the direction: the one piece a `PAPER_CUT` gift downloads                                                                                       |
| `apps/web/src/features/gift-experience/interactions/useVoice.ts`          | Plays the voice note and writes `--a`, `--a2`, `--a3`, `--p`, `--rot` on the stage from the measured curve                                                                        |
| `apps/web/src/features/gift-experience/stage/labels.ts`                   | `StageLabels`: the texts only the stage uses                                                                                                                                      |
| `apps/web/src/features/gift-reveal/StageSurprise.tsx`                     | The four surprises and the prize, markup of the `Sorpresas` board                                                                                                                 |
| `apps/web/src/features/gift-reveal/surprise-machine.ts`                   | Steps, timings, classes, the split-flap word and the scratched share, without React                                                                                               |

How it fits together:

- `GiftExperience` picks by `gift.artDirection`: each direction, in its `DIRECTIONS` table, is loaded
  with `next/dynamic`. Recipient page and editor preview share it. (In phase 2 the table held one
  direction and the others got the previous experience, which no longer exists.)
- **Navigation is by tap only** (owner decision, 2026-12-02): nothing advances by itself. A click on the
  left third of the frame goes back, anywhere else forward; arrow keys and two buttons (`kd-nav`, visible
  only on keyboard focus) do the same. A click on a button, link or canvas is not a tap, and neither is
  the click that ends a gesture begun on one (a scratch can end on the bare frame), nor a drag of more
  than 10 px across the bare frame (scratching on with a mouse after the surface gave way). A trivia
  holds the
  way forward until solved, the surprise until opened. A tap while a memory comes in is a cut.
- The memory on stage tells its state as classes of the stage (`st-play`, `ta v0 hasno won`,
  `xm-box s1 s2 done`, `nf`), which is what the ported stylesheets read. The classes belong to one mount.
- **Stylesheet order matters**: the prototype loads k, a, s, v, and equally specific rules rely on it.
  The kit (`apps/web/src/features/art-directions/paper-cut/index.tsx`) imports them in that order and `PaperCutExperience` imports the kit first. Loaded
  the other way round, the message of the paper layers lands off the stage.
- **Compositions**: `arch` (portraits), `layers` (a portrait after another), `postcard` (landscapes and
  square photos, and the only one for long text or no photo). The trio needs three photos and is not built.
- **The stage is hidden until measured**, so it is never seen at the wrong scale; the HTML the server
  sends shows the direction's background alone. `useStageLayout` measures before paint.
- Fonts: `@font-face` in `extras.css` with files in the repository (Fraunces, Outfit; OFL, latin subset),
  named as the reference names them. They load with the direction's stylesheet. This replaces the plan
  to use `next/font/local`, which would have renamed the families the ported rules ask for.
- Measured in the browser tests: a gift in the default direction downloads no stylesheet, script or
  font of Papel Recortado.
- Consequence of hiding the stage until it is measured: its entrance animations run meanwhile. On a
  slow phone the cover can appear part of the way through its entrance, and the `on` phase, which is
  timed from hydration, then outlasts it (a tap in that stretch counts as a cut). Without scripts the
  page is the background alone.
- The surprise holds the recipient only until it is opened once in a visit; coming back to it from the
  end wraps it again but leaves both ways out open.

Decisions the design left open, taken here and for the owner to confirm:

- A card without a photo is the postcard without its stamp.
- The split-flap of the boarding pass spells the last word of the headline when it has 3 to 8 letters
  ("We are going to Lisbon" → LISBON), otherwise a generic word. Gate and seat are decoration.
- The Christmas copy of the prototype became neutral: the end says "With love, {name}".
- The arch shows the whole photo in its frame: there is no subject cut-out.
- Messages over 150 characters step their type down to the smallest readable size.

What the second review of phase 2 left open was closed on 2026-12-02: a resumed voice note goes on
from where its rays were; a composition that holds the text is chosen before avoiding a repeat, so long
messages stay in the postcard; the prize is said to screen readers when it comes out; and the browser
tests rub the scratch card and pull the stub of the boarding pass (with a mouse: what only a finger
does, such as the browser taking the gesture for a scroll, is still tried by hand).

Not built in phase 2:

- Parallax (`--px`, `--py` from the pointer or the tilt of the phone) and the subject cut-out.
- The adaptive rules of the compact band beyond the scale: on a 375 × 667 phone every memory was
  checked by eye and fits, but nothing is rearranged.
- An audit of contrast and of 44 px targets; live regions, names and the one-tap alternatives are in.
  A change of memory is not announced to screen readers, and a focused "Next" button loses focus when
  a trivia or the surprise disables it.
- The scratch surface is painted once: if Outfit has not loaded by then, its label stays in the
  fallback face. The fonts are the latin subset; other letters fall back glyph by glyph.
- The browser tests walk the envelope, the scratch card, the boarding pass and one photo composition;
  the gift box, the voice and the other compositions are tested without stylesheets (jsdom) and were
  checked by eye.
- (Closed in phase 4: Framer Motion and `canvas-confetti` left the recipient path with the previous
  experience.)
- The visual comparison with the prototype was done by eye from screenshots at 390 × 844, 375 × 667,
  a tablet and reduced motion; no screenshot is stored or compared by a test.

## Built in phase 3: Cuaderno de Invierno

| File                                                                            | What it is                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/features/art-directions/winter-notebook/index.tsx`                | `winterNotebookKit`: the prototype's markup for the tag of the cover, polaroid, torn window, handwritten postcard, "ink strokes" voice, sticky-note trivia and end; the scratch surface; the order of the stylesheets |
| `apps/web/src/features/art-directions/winter-notebook/winter-notebook.css`      | Port of reference `b.css`                                                                                                                                                                                             |
| `apps/web/src/features/art-directions/winter-notebook/extras.css`               | Hand-written: typefaces (Caveat, Libre Caslon Text, Special Elite), the prototype pages' own rules, and what a real gift needs                                                                                        |
| `apps/web/src/features/gift-experience/directions/WinterNotebookExperience.tsx` | `StageExperience` with this kit                                                                                                                                                                                       |

It reuses everything of phase 2 (`StageExperience`, `StageSurprise`, the machine, `useVoice`). What the
direction needed and the kit contract (`apps/web/src/features/art-directions/kit.ts`) gained:

- **Messages written letter by letter**: each letter is a span with its own delay, hidden from screen
  readers; the sentence is in the paragraph once, whole, in a visually hidden span, so a reader, a live
  region and a test all find it as text.
- **The lines of the postcard**: the shared stylesheet times the first six; later ones and the
  signature get `--kd-line-delay` and a rule in `extras.css` that applies only while the memory is on.
  A delay written on the line itself would outlive the rule that erases every line at once on leaving.
- **The voice is drawn by the kit**: `onVoiceFrame` gets the level and the progress on every frame and
  writes the strokes of the sheet (`voiceStrokes`); `useVoice` calls it.
- **Words the stylesheets write** (`content: 'para ti'`, the `SÍ` / `NO` stamps of the trivia): the stage
  hands them over as `--kd-for-you`, `--kd-yes`, `--kd-no` in the gift's language and `extras.css` uses
  them. `DirectionTexts` carries these and the other texts only some directions print.
- **The letter in the envelope** and **the heading of the boarding pass** are the kit's to word.
- **What a creator really writes** (`apps/web/src/features/art-directions/text.ts`, used by both kits):
  line breaks are kept (a `<br>` among the letters, a new handwritten line on the postcard,
  `white-space: pre-line` on plain messages and on the message of the prize); a message is split by
  grapheme, so an emoji made of several code points stays in one piece (`graphemes`); and a long name
  steps the titles down (`titleSize`) and takes the lines it needs in the greeting and the signature of
  the postcard. The design was drawn with short names and one-line texts.
- **A text always ends inside its place** (`apps/web/src/features/gift-experience/stage/fit-text.ts`):
  a kit marks a text with `data-kd-fit` (empty: inside the stage; a selector: inside that ancestor, as
  the card of the postcard). When a memory is laid out, and again when its typefaces load,
  `StageExperience` measures each marked text and, only if it runs past its place, shrinks it with
  `zoom` by what it needs, never below `MIN_FIT`. "Just what it needs" is found by trying: a
  smaller text has more room for each line and wraps into fewer, so each candidate scale is laid out at
  the width the text will have and read there (`largestScale`, `heightAt`); computing it once from the
  full-size height shrank wrapping texts too much. Nothing guesses how much fits: the handwriting
  sizes are a first choice and this is what decides the result. It is close, not exact: the trial lays
  the text out unzoomed at a wider width, and the browser's real layout under `zoom` can break a
  borderline line once more (seen: a column 18 px over its room by the fit's own measure, absorbed by
  the padding, nothing cut on screen). Measuring again after applying the zoom would close it. A line break also counts as a line of
  text when a composition is chosen (`weightOf`), so a poem does not get a composition for a caption;
  a text no composition holds goes to the one with the most room. In a centred column the whole column
  is fitted, not only where the text ends, since what does not fit is cut at both ends. A text placed by
  the design keeps its corner and its column while it shrinks. The fit is redone when the stage changes
  size and when the memory changes what it shows (a solved trivia writes its message). Every text of
  the creator is marked, in both kits: the message of a photo card, the writing of the postcard, the
  question, answers and message of a trivia (which share a column and give a little each), the caption
  of a voice note (which only has to end inside the stage: it sits at its foot), and the card of the prize
  (under a scratch surface that card has a fixed height: there its content is fitted to the card, so
  nothing of the prize shows around the surface before it is scratched; the card says it is such a box
  with `data-kd-fit-box`, because guessing it from sizes mistook a line of large handwriting for one), which must end above the link under it
  (`data-kd-fit-margin`). Measured: a 16-line poem under a photo is whole at 13.7 real pixels on a 375 × 667 phone and
  unshrunk on a Pixel 7.
- `b0stay` joined the exit animations the stage waits for.

Compositions: `polaroid` (portraits, and the one for long text), `window` (a portrait after another),
`postcard` (landscapes; short text written by hand beside the photo as a stamp, and any card without
a photo). Decisions taken where the design said nothing, for the owner to confirm:

- A card without a photo is the handwritten postcard without its stamp; its right half stays the side
  of the address.
- The postcard is written at the size of the design while the message fits its lines, and in two
  smaller sizes when it does not (`handwriting`). It opens with "For {name}:" instead of the prototype's
  gendered greeting.
- The three-photo composition and the subject cut-out are not built, as in phase 2.

Known limits: the caption of a voice note over about 50 characters is too small to read comfortably on
a short screen (7.5 to 9.6 real pixels), and it is the only place the whole caption is; it waits for
the limits of "Decisions". The browser test of the caption only asserts 8 pixels for the longest one,
so its title ("reads") says more than it proves. On a short screen a two-line end title (a very long
name) is drawn over the "handmade" stamp. A browser without `Intl.Segmenter` (Firefox before 125)
splits an emoji of several code points differently from the server, which React repairs on the client.
The watermark of a free gift is in English also on a Spanish gift (as on `main`). Emoji were not seen on a phone (the development machine has no colour emoji font); the
steps of `titleSize` were chosen by eye, not measured against every name; a text of very many lines is
shrunk down to `MIN_FIT` (45 %) and past that would still run out; a poem on a card without a photo is
written in the left half of the postcard only and ends at 9.6 real pixels on a 375 × 667 phone, and on
a postcard of 280 characters the postmark is drawn over the end of some lines (both wait for the limits
the owner agreed to, see "Decisions"); `zoom` is ignored by Firefox before
version 126, where a long text overflows as it would without the fit; blank lines are dropped on the
postcard and kept under a photo; line breaks are kept in the message of a card and of the prize, not in
a trivia or a caption (single-line fields in the editor); the caption written as the heading of the
voice sheet keeps to three lines, and is whole under the sheet; the handwriting is first sized by an estimate of letters per line, not measured, so a line of
wide letters can run long (a word longer than a line is broken); its smallest size is 16 px, which is
under the 15 real pixels asked of other messages on a compact screen; the rewritten browser flows use
forced clicks on the trivia and the envelope, which move while they come in.

**Existing tests moved with the default direction.** `GiftExperience.test.tsx` now runs the old
experience through `MIDNIGHT_POST`, the one direction that still uses it. The recipient parts of
`gift-flow.spec.ts` and `premium-flow.spec.ts` were rewritten for the stage: taps instead of the Next and
Back buttons, the envelope by its name, the watermark on the closing screen. What they asserted is still
asserted, and the touch scratching of `premium-flow.spec.ts` now exercises the new scratch card with a
finger.

Seen in a browser by the author, from screenshots at 390 × 844: every memory, the four surprises from
wrapped to prize, the end. Not seen: a 375 × 667 phone, a tablet and reduced motion in this direction.

## Built in phase 4: Correo de Medianoche, and the end of the previous experience

| File                                                                          | What it is                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/features/art-directions/midnight-post/index.tsx`                | `midnightPostKit`: the prototype's markup for the seal of the cover, the arch among rays, the iris, the midnight postcard, the "constellation" voice, wax-seal trivia and end; the scratch surface |
| `apps/web/src/features/art-directions/midnight-post/midnight-post.css`        | Port of reference `c.css`                                                                                                                                                                          |
| `apps/web/src/features/art-directions/midnight-post/extras.css`               | Hand-written: typefaces (Bodoni Moda, Jost), the prototype pages' own rules, and what a real gift needs                                                                                            |
| `apps/web/src/features/gift-experience/directions/MidnightPostExperience.tsx` | `StageExperience` with this kit                                                                                                                                                                    |

- It reuses everything: the stage, the surprises, the voice hook, the text fitting, the title steps. Its
  voice needs no drawing of its own (the constellation moves from the custom properties alone), its
  stylesheets write no words, and its messages are plain text.
- Compositions: `arch` (portraits), `iris` (landscapes and square photos), `postcard` (any, long
  text, and a card without a photo, which is the postcard without its photo).
- The kit contract gained `shineColour` (the shine of the scratch surface is gold here) and the heading
  of the boarding pass (`ticketNight`). `c8un` joined the exit animations the stage waits for.
- **The previous experience was removed**: no direction used it any more. Gone: the stories body of
  `GiftExperience`, the three card components, `Reveal` and its four templates, `RevealContent`,
  `scratch.ts`, with the tests of that code (`GiftExperience.test.tsx`, `scratch.test.ts`) and the four
  messages only it used. `GiftExperience` is now only the choice of direction. Framer Motion and
  `canvas-confetti` are no longer on the recipient path (the editor's sheet and the payment return
  still use them).
- The browser test that walked the previous experience through this direction now walks Correo de
  Medianoche; the isolation test compares the three directions; the tests of full-length texts run in
  the three.
- Seen in a browser by the author, from screenshots at 390 × 844: every memory, the boarding pass from
  wrapped to prize, the scratch surface, the end. Not seen: a short phone, a tablet and reduced motion
  in this direction (the full-length tests run it on a 375 × 667 phone).

How the ported stylesheets work:

- `apps/web/test/design-css.test.ts` fails if a ported file differs from the port of its reference, if a
  selector escapes `.kd`, if a keyframe lacks the `kd-` prefix, or if an alias gives a direction a value
  other than the one in its prototype stylesheet. Port again with
  `UPDATE_DESIGN_CSS=1 pnpm --filter web test design-css`. Never edit a ported file by hand; a deliberate
  difference goes in a hand-written stylesheet next to it.
- Scope: every selector is prefixed with `.kd`, the class of the frame that wraps the stage, so it matches
  the stage itself and everything in it. The prototype's class names are untouched (`.stage`, `.k`, `.cp`,
  `.on`, `.th-a`…).
- Keyframes are renamed with the `kd-` prefix (`kd-out`, `kd-spin`…) so they cannot collide with the
  site's (Tailwind has its own `spin`). The exit names of the navigation contract carry the prefix too
  (`EXIT_ANIMATION_NAMES`); the same test fails if a ported stylesheet plays on exit a keyframe that is
  not in that list, so porting a direction's stylesheet cannot leave an exit unwaited.
- The stage element gets the classes the prototype puts on it: `stage fo`, `pV` / `pH` / `pS` (photo
  orientation), the direction class, the phase, `hid`, and the state classes of the memory.
- The three direction stylesheets are ported: `a.css` (phase 2), `b.css` (phase 3), `c.css` (phase 4).
  Their keyframe names must be passed to the port together with the shared ones.
- Measured with a temporary page (2026-12-01): tokens, aliases, motion and stage compile in the Next.js
  build into one separate stylesheet of about 7 KB gzip, loaded only where `Stage` is used.

Things that only a browser shows (jsdom cannot):

- The stage must be centred with absolute positioning. Centring it with grid or flex let a stage larger
  than the frame overflow on one side: on a 375 × 667 screen the bottom was cut. Checked on six screen
  sizes with a temporary page; phase 2 must add a browser test of it, because unit tests cannot see it.
- Before hydration the stage would be drawn at scale 1, so it is hidden until it has been measured
  (phase 2).

The gaps the second review of phase 1 listed were closed in phase 2: the stage is not seen unscaled
(browser test), `a4b` carries its prefix now that `a.css` is ported, equal hashes are settled by a plain
comparison, and `StageExperience` never points past the last memory.

Left out of phase 1 on purpose:

- **Fonts.** Loading only the fonts of the gift's direction cannot be checked until a route uses a
  direction, so each direction brings its fonts in its own phase.
- **Auto-advance** is not built and will not be: the owner chose navigation by tap only (2026-12-02).

## Built in phase 5: the direction picker in the editor

- `DirectionSection` (`apps/web/src/features/gift-creator/components/DirectionSection.tsx`) is section 4
  of the editor, "The look": the three directions, the free one first, the paid ones with the `PRO`
  badge. How it saves and what it raises is in `.claude/skills/frontend/references/gift-creator.md`
  ("The look") and `.claude/skills/frontend/references/checkout.md` (`PICK_ART_DIRECTION`).
- Nothing changed in the API or the contracts: `artDirection` on `PATCH /gifts/:id`, the plan check and
  `PREMIUM_ART_DIRECTION` exist since phase 1.
- Each direction's `swatch` (`apps/web/src/features/art-directions/directions.ts`) holds its four main
  colours for places where its stylesheets are not loaded; `directions.test.ts` checks them against
  `apps/web/src/features/art-directions/shared/tokens.css`.
- The preview needed no change: it already rendered the gift in `gift.artDirection`.
- The names and one-line descriptions of the looks in the editor (`creator.look.*`,
  `creator.lookDescription.*`) were written by the implementation; the owner has not validated them.
- Not done, waiting for the owner: discarding the local prototypes (only once the owner validates the
  result).

## Technical debt (owner's decision, 2026-12-02)

Known, measured, and left for later on purpose. Each item says what a recipient sees today.

1. **Limits in the editor for what a creator writes.** Not built. They belong in
   `packages/shared-types`, applied to what is saved from then on, never to what is already stored
   (a stored card is validated again on every read). The cases that need them, on a 375 × 667 phone:
   - lines of a card: a 16-line poem on a card without a photo is written at 9.6 real pixels;
   - the prize: with headline, detail and message at their maxima (60, 60 and 500 characters) it is
     shrunk to between 9.8 and 12.7 real pixels;
   - the caption of a voice note: over about 50 characters it is shrunk to between 7.5 and 9.6 real
     pixels, and under the player is the only place it is whole (up to 45 characters it is left at 13
     pixels or more).
2. **The fit is close, not exact.** Its trial lays a text out unzoomed at a wider width; the browser's
   real layout under `zoom` can break a borderline line once more. Seen: a column 18 px over its room,
   absorbed by the padding. To do: measure again after applying the zoom and step down once.
3. **The postcard without a photo writes in its left half only**, so long texts get small there, and on
   a 280-character postcard the postmark is drawn over the end of some lines. To decide: whether the
   address side may be given up when there is no stamp.
4. **A very long name on a short screen**: the two-line end title is drawn over the "handmade" stamp.
5. **Only Chromium has run any of this.** The fit relies on `zoom` (ignored by Firefox before 126);
   Safari, real phones, colour emoji, reduced motion and a tablet were not seen in Cuaderno de Invierno.
6. **Browser tests that say more than they prove**: the caption test asserts 8 pixels for the longest
   caption under a title that says it "reads"; clicks on pieces that are still moving are forced.
7. **A browser without `Intl.Segmenter`** (Firefox before 125) splits an emoji of several code points
   differently from the server; React repairs it on the client.
8. From the review of phase 4:
   - nothing asserts any more that the experience is the `main` landmark of the recipient page and a
     plain `div` when `embedded` in the preview (the removed tests did; the behaviour is in
     `StageExperience`);
   - nothing enforces that Framer Motion and `canvas-confetti` stay off the recipient path: it was
     checked by hand on the build, and the shared `Sheet` imports Framer Motion;
   - the caption of a voice note now uses the whole foot of the stage (its margin went from 4 px to
     none, in the three directions, so that an ordinary caption is not shrunk in Correo de Medianoche):
     on a short phone a long one ends flush with the bottom of the screen;
   - in Correo de Medianoche a wrong answer and the answers not picked are not dimmed: the entrance
     animation of the reference holds them at full opacity. Ported as it is; the owner decides whether
     to depart from the reference;
   - (closed 2026-12-03: a photo's size is known from its upload, so the composition it gets no longer
     depends on when a measurement arrived);
   - small leftovers in code comments and one dead rule (a comment of the kit contract on the wrong
     field, an example path in the boundaries test, a rule that hides an element never rendered).
9. From phase 2, still open: parallax, the subject cut-out, the three-photo compositions, an audit of
   contrast and 44 px targets, and the prize being in the accessibility tree twice once revealed.

## Starting point

- The current recipient experience is simple and generic: stories with a progress bar, tap zones,
  `AnimatePresence`, three card components and four reveal templates with `canvas-confetti`, about 1,400
  lines in `apps/web/src/features/gift-experience` and `apps/web/src/features/gift-reveal`.
- Before phase 1, `PublicGiftSchema` (`packages/shared-types/src/gifts.ts`) had no art direction, theme, focal point,
  photo orientation or subject cut-out.

## Gaps in the design

- Text-only card: not designed. Card without a photo in pop-out compositions: not designed.
- The stage is fixed at 390 × 844; other sizes, safe areas and desktop are not designed (see D5).
- Subject cut-out, duotone and warm toning are specified but were never produced.
- The copy is Christmas-themed and Spanish ("UN REGALO PARA TI", "Feliz Navidad, Ana"); there is no
  occasion field. All of it becomes en/es messages; the theme is not data.
- The ticket's split-flap writes a fixed word: it must derive from `headline` or reveal the headline.
- Three-photo compositions (trio, album, constellation): the contract has one photo per card. Later.
- The real audio path was never exercised in the prototype (the voice signal is simulated).

## Decisions

Owner decisions, 2026-12-01:

- **D1 · Plans.** B · Cuaderno de Invierno (`WINTER_NOTEBOOK`) is free; A · Papel Recortado (`PAPER_CUT`)
  and C · Correo de Medianoche (`MIDNIGHT_POST`) are paid.
- **D2 · Composition.** Chosen by automatic, deterministic rotation that looks at the photo (close-up,
  panorama, number of people…). The method is left to the implementation (see "Choosing a composition").
  Since 2026-12-03 only the orientation of the photo is looked at: faces are not.
- **D3 · Stories chrome.** The progress bar and the stories-style tap zones stay, but subtle: they must
  not break the moment of the memory or of the surprise.
- **D4 · Animation technique.** The lightest one with the best result. The analysis below picks ported
  CSS.
- **D5 · Sizes.** "The best of both worlds": uniform scaling in three bands and adaptive layout for the
  rest, so it looks right on every device. The owner confirmed the interpretation in "Scaling in three
  bands" on 2026-12-01.
- **D6 · Branch.** Work on `feat/design-system`, created from `main` after pull request 7 was merged.
- **Texts may be limited so that they read well** (2026-12-02). The owner prefers a limit in the
  editor to a text shrunk until it is hard to read.
- **Those limits, and the rest of what the reviews of phase 3 left open, are technical debt**
  (2026-12-02): the owner chose to go on with the next phase and come back to them. They are listed
  under "Technical debt"; nothing there blocks a phase.
- **Navigation by tap only** (2026-12-02): the gift never advances by itself, unlike stories. The
  prototype's auto mode is not product.
- **Order.** First one complete journey in Papel Recortado, verified; then B and C on the same
  architecture.
- **Fidelity first.** Do not simplify the design or replace it with generic components.
- **Prototypes are kept** until the owner validates the result, outside Git (see "Where the design
  lives").

- **Measurements are made by the API, in the background** (2026-12-01; replaces the two decisions of the
  same day to compute the voice curve and analyse the photo in the editor). The owner's priority is
  fluidity and the recipient's experience: neither an upload nor saving a card waits for a measurement,
  and a card saved before its file was measured receives the result afterwards. The editor measures
  nothing and the recipient's phone analyses nothing.
- **Faces are not looked for; photo frames follow the photo** (2026-12-03; replaces the face detection
  of 2026-12-01). The detector was too slow and was removed whole, with the background work on photos:
  the API only knows a photo's size, from its upload. Each photo frame takes the proportion of its photo
  and fits the room the stage gives it (see "Photo frames"). Whether to look for faces again is for
  later.
- **What a frame may do with its photo** (2026-12-03, the owner on the review of the frames): a
  rectangular frame fits its photo; a round frame (the iris, the round photo of a voice note) or a
  photo that fills a hole or the stage (the torn window, the full page) may cut part of the photo away;
  no frame ever leaves an empty margin around its photo (every photo covers its frame,
  `object-fit: cover`). The photo of the prize, rectangular in the three directions, therefore follows
  its photo too.
- **No range for the proportion of a frame** (2026-12-04): a rectangular frame follows its photo
  whatever its proportion, inside the box its design gave it; it is no longer held between 3:4 and
  4:3, which cropped a 9:16 phone photo by about a quarter of its height.

## Target architecture (planned)

The model of the Design System is **composition × animation × theme**, with engine, interactions and
presentation kept apart. "Built so far" lists the parts of this tree that exist; the rest is the plan,
and where the two differ (file names, what phase 1 left out) "Built so far" is right.

```
packages/shared-types
  ArtDirectionSchema = PAPER_CUT | WINTER_NOTEBOOK | MIDNIGHT_POST
  gift.artDirection (default WINTER_NOTEBOOK, the free one)
  imageMeta on payloads with a photo; voice curve on AUDIO_NOTE
  plans.ts: PLAN_CAPABILITIES.artDirections + paid feature PREMIUM_ART_DIRECTION

apps/web/src/features/
  gift-experience/
    engine/        pure TypeScript, no React, no styles
      timeline.ts  stepsOf → memories: cover, cards…, reveal, end (evolves stories.ts)
      phases.ts    machine on → vis → off → clean canvas (120 ms) / cut / hid
      compose.ts   picks a composition per card
      auto.ts      auto-advance rules; a voice note advances when playback ends
    stage/
      Stage.tsx    data-kardoo-theme, phase as a class, scale bands
      useStagePhases  navigation contract: getAnimations({subtree:true}).finished, ignoring
                      transitions and exit animations; navigation token; safety timer
      Piece / Ambient  entrance + delay dN; ambient motion on a wrapper, never on the entrance node
      Chrome       subtle progress bar and tap zones (D3), outside the scaled stage
    interactions/  useVoiceSignal (--a --a2 --a3 --p --rot), useParallax (--px / --py),
                   useVisibilityPause, trivia machine
    memories/      shells without aesthetics: Cover, PhotoMemory, VoiceMemory, TriviaMemory, End
  gift-reveal/
    machines/      envelope, box, scratch, ticket: steps s1–s3 / done and timings, pure and tested
    Reveal.tsx     orchestrator (kept): registry[dir].surprises[template]; idempotent onReveal;
                   "show me the surprise" link on the gesture-based ones
    PrizeCard      photo, headline, detail, message
  art-directions/  part of the recipient import boundary (add it to the eslint rule and to
                   apps/web/test/recipient-boundaries.test.ts)
    registry.ts    ArtDirection → { compositions[], cover, end, voiceViz, triviaSkin,
                                    surprises{BASIC,SCRATCH_CARD,TICKET,GIFT_BOX}, confetti, fonts }
    shared/        tokens.css (from design-tokens.css), motion.css (from reference k.css),
                   surprises.css (s.css), voice.css (v.css), mask and frame primitives
                   (Arch, Circle, Blob, Leaf, Notch, TornCorner, Stamp*, Polaroid…), SVG motifs
    paper-cut/     paper-cut.css (from a.css) + A's compositions and skins
    winter-notebook/
    midnight-post/
```

Rules:

1. The reference CSS is ported almost literally. The prototype's short variables are defined as aliases
   of the long tokens (`--acc: var(--k-accent)`; table in `docs/design-system/DESIGN_SYSTEM.md` section 1)
   and the prototype's class names are kept, scoped under `.kd-stage` so they cannot collide with
   Tailwind. Every difference from the reference can then be reviewed line by line.
2. A new direction is a folder plus a registry entry. A new composition is a component that declares its
   six layers (background, back decoration, frame, subject / photo, front decoration, text) and which
   pieces have ambient motion. Engine, interactions and machines do not change.
3. No composition knows the previous or the next one: there are no per-pair transitions.
4. Fonts (Fraunces, Outfit, Caveat, Libre Caslon Text, Special Elite, Bodoni Moda, Jost; OFL licence)
   are files in the repository declared with `@font-face` in each direction's own stylesheet, so only
   those of the gift's direction load and the Docker / CI build needs no network (see "Built in phase
   2" for why not `next/font/local`).
5. Only the components and CSS of the gift's direction are downloaded (the server knows `artDirection`).
   Verify that Next.js splits the CSS too.
6. Texts go in both message files (`experience` namespace) and are resolved on the server
   (`apps/web/src/features/gift-experience/build-labels.ts`). No `useTranslations` on the recipient path.
7. Accessibility: real buttons with a name, live regions in trivia and surprise, a one-tap alternative
   for every drag, contrast 4.5:1 (3:1 from 24 px), 44 px targets, reduced motion = composition mounted
   without ambient motion and everything usable.

## Technical choices

### Animation: ported CSS (D4)

Measured with `pnpm build` on `main` (2026-12-01): the gift route loads about 66 KB gzip of its own
JavaScript, of which **about 48 KB is Framer Motion**. The reference CSS, minified and gzipped, weighs
k 5.4 KB, s 5.1 KB, v 1.6 KB, a 3.3 KB, b 4.8 KB, c 3.9 KB, so a whole direction is about 16 KB.

| Criterion | Ported CSS                                                       | Framer Motion                                        |
| --------- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| Weight    | 0 KB of animation JavaScript; about 16 KB of CSS                 | About 48 KB of JavaScript plus the material CSS      |
| Start     | Animates from the server HTML, before hydration                  | Waits for the JavaScript to download and run         |
| Fluidity  | transform / opacity on the compositor                            | More work on the main thread                         |
| Fidelity  | Literal copy of the reference                                    | Rewrite hundreds of keyframes, clip-path, dashoffset |
| Own cost  | Exit with `getAnimations()`, a drag hook, simulating it in jsdom | —                                                    |

Choice: CSS. Framer Motion stays in the editor and leaves the recipient path; confetti becomes the
design's eight CSS pieces and `canvas-confetti` leaves that route (`PaymentSuccess` keeps using it). This
departs from the `AnimatePresence` suggestion in `docs/design-system/MOTION_SYSTEM.md` section 2.

### Choosing a composition (D2)

Built: `pickCompositions` in `apps/web/src/features/gift-experience/engine/compose.ts`, a pure function.

- Each direction declares its compositions as `CompositionSpec`: how well each suits every photo
  orientation, the longest text it holds, and whether it needs a photo.
- A card is scored by orientation and text length; text that does not fit outweighs everything else.
- Compositions that hold the card's text are considered first. Among them, two cards in a row never
  get the same one when another fits. Ties are settled by a hash of the
  card id, so the result is the same on the server and in the browser, whatever the order of the specs.
- A photo without `imageMeta` (older cards) takes its turn in a plain rotation. A card without a photo
  only gets a composition declared for text; in Papel Recortado that is the postcard without its stamp.
- Without a subject cut-out, the pop-out shows the whole photo inside the frame.

What the API stores (`.claude/skills/backend/references/media-qr.md`): `imageMeta = { width, height }`,
the exact size of the stored image, known from the upload. A `subject` stored while faces were looked
for (2026-12-01 to 2026-12-03) is dropped by the contract when a card is read.

**Face detection, tried and removed.** In the browser it was measured and rejected (2026-12-01):
MediaPipe Face Detector needs about 4.5 MB gzip in the creator's phone. On the server, YuNet with
`onnxruntime-web` in a worker thread found the right faces in the owner's sample photos, but took about
200 MB of memory and was too slow in practice; the owner removed it on 2026-12-03. The code is in the
history of the repository (the media module before that date, `face-detector.ts`).

### Photo frames (2026-12-03)

Every rectangular frame that holds a photo takes the proportion of that photo, so it is shown whole
and nothing needs to know where the faces are.

- `frameRatio` (`apps/web/src/features/gift-experience/stage/frame.ts`): width over height of the
  photo, whatever it is (no range: owner decision, 2026-12-04); a photo without a known size gets 3:4.
  `StageExperience` writes it on the stage as `--ar`. Each frame is held inside its designed box, so a
  very tall photo gives a narrow frame and a very wide one a low frame.
- `apps/web/src/features/art-directions/shared/frames.css` (hand-written) makes the stage a size
  container and gives the frames its height as `--kd-h` (the designed 844 px on a browser without
  container query units, Safari before 16, where frames keep their designed size); each direction's `extras.css` (section 4) fits its frames inside the box the design gave
  them, which also shrinks with the height of the stage (`cqh`) on short screens: the arch of Papel
  Recortado and of Correo de Medianoche (260 × 300 at most), the polaroid (photo 236 × 300), the hole
  of the paper layers and its three sheets (photo 252 × 332), the stamps of the postcards (Papel
  Recortado 124 × 154, Cuaderno de Invierno 200 × 144), the oval window of the midnight postcard
  (150 × 190, centred where the design put it), and the small polaroid of a voice note (100 × 112,
  pinned to its right edge). The iris is a
  circle whatever the photo and only gives up size on a short stage. A square photo keeps the designed
  frame.
- The photo of the prize: the API stores the size of the surprise's photo like that of a card's
  (`reveal.imageMeta`), `StageExperience` writes it as `--ar` during the surprise, and each direction
  fits the frame inside its designed box: the polaroid of Cuaderno de Invierno (270 × 164 inside its
  border), the stamp of Papel Recortado (176 × 200 at most; its window about 121 × 145 inside the wavy edge) and the arch of Correo de Medianoche
  (150 × 170).
- Not changed, by the rule in "Decisions": compositions where the photo fills a hole or the stage (the
  torn window, the full page), the round photos of the voice notes of Papel Recortado and Correo de
  Medianoche, and the iris. They cover their frame, so they cut the photo but never leave a margin.
- `apps/web/e2e/stage.spec.ts` checks, for each direction on a short phone and on a laptop, that each
  frame has the proportion of its photo and stays on the stage; that the photo of the prize has the
  proportion and the size the designed box allows for a tall (9:16), a very tall (1:6) and a wide
  (2:1) photo and stays on its card; and, on a short phone, that
  the longest message each composition of the paid directions is chosen for still fits beside a
  portrait frame.

### Scaling in three bands (D5, confirmed 2026-12-01)

Built: `stageLayout` in `apps/web/src/features/gift-experience/stage/layout.ts`. Factor
`s = min(width / 390, available height / 844)`, measured on the frame, not the window:

1. **Standard** (0.85 ≤ s ≤ 1.15; from 360 × 780 to 430 × 932): uniform scaling of the 390 × 844 stage.
   Maximum fidelity.
2. **Compact** (s < 0.85, for example iPhone SE at 375 × 667): the scale stays at 0.85 and the stage
   gives up the pixels that do not fit (390 × 784 on that phone). `Stage` exposes the band as
   `data-kd-band` and the smallest font size that still measures 15 real pixels as `--kd-min-message`.
   The adaptive rules of each composition (smaller frames, less decoration) are not written yet.
3. **Large** (s > 1.15): stage at up to 1.25, centred; the direction's background fills the frame.

In all three, the progress bar, the tap zones and the safe areas sit outside the scaled stage. The
editor's preview (`embedded`) uses the same mechanism inside its container.

### Voice with a precomputed curve (confirmed 2026-12-01; measured by the API)

Built: `measureVoice` in `apps/api/src/modules/media/voice-curve.ts` (ffmpeg decodes the stored
recording) and `levelAt` (`apps/web/src/features/gift-experience/engine/voice-level.ts`). A level is the
RMS of a stretch of samples × 4.5, limited to 1: the gain is applied when measuring, so the recipient
only smooths. A recording that cannot be decoded is saved without a curve. Format in
`.claude/skills/backend/references/contracts.md`.

The recipient side is `useVoice` (`apps/web/src/features/gift-experience/interactions/useVoice.ts`):
the three smoothed signals, written on the stage while the recording plays.

The API decodes the stored recording after the upload and writes about 20 RMS levels per second on
the card. The recipient plays the `<audio>` element and reads the curve by
`currentTime`, applying the three-level smoothing (0.42 / 0.14 / 0.055) and the gain of
`docs/design-system/MOTION_SYSTEM.md` section 6. This avoids CORS on R2 with an `AnalyserNode` (the
repository has no CORS configuration for the bucket), the `AudioContext` restrictions on iOS and the cost
of analysing on the phone. It is still the real signal.

### Subtle bar and tap zones (D3)

Segments 2 px high in `--k-line` at about 35 % opacity, inside the top safe area, without invading the
composition's padding (56 px); fainter during ON and during the surprise. Tap zones are invisible, give no
visual response and are disabled during the surprise. A tap during ON is a cut (`cut`). Keyboard arrows
and accessible names stay.

## Current to new (done: the left column no longer exists)

| Current                                                             | New                                        | Action                                                            |
| ------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| `GiftPage`, `get-public-gift`, `labels`, `build-labels`             | Kept                                       | Pass `artDirection` and new labels (cover, end, hints) in en / es |
| `stories.ts`                                                        | Timeline module in the engine              | Reuse; add an `end` step; an unsolved trivia still blocks         |
| `usePreloadMedia.ts`                                                | Same                                       | Kept                                                              |
| `GiftExperience.tsx`                                                | `Stage` + `useStagePhases` + `Chrome`      | Rewrite                                                           |
| `PhotoTextCard`                                                     | `PhotoMemory` + compositions per direction | Replace                                                           |
| `AudioNoteCard`                                                     | `VoiceMemory` + `useVoiceSignal` + visual  | Replace; starts idle with the button pulsing                      |
| `TriviaCard`                                                        | `TriviaMemory` + skin                      | Replace; keep `onSolved`                                          |
| `Reveal.tsx`                                                        | Orchestrator                               | Kept; picks through the registry                                  |
| `BasicReveal`, `GiftBoxReveal`, `ScratchCardReveal`, `TicketReveal` | Machines + material per direction          | Replace; reuse `scratch.ts`                                       |
| `RevealContent`                                                     | `PrizeCard`                                | Replace                                                           |
| `celebrate()` (`canvas-confetti`)                                   | CSS confetti per direction                 | Replace                                                           |
| Watermark and "watch again" in `GiftExperience`                     | `End` screen                               | Move                                                              |
| Editor                                                              | `DirectionSection`, a picker with `PRO`    | New                                                               |

## Phases

Each phase is one pull request. Phases 1 to 5 are code changes: a fresh `reviewer` agent and the whole
`pnpm verify` (`CLAUDE.md` section 7). Phase 1 touches Prisma migrations and dependencies, so it also
needs `pnpm verify:infra`.

- **Phase 0 · Preparation (done, 2026-12-01).** Prototypes kept on the owner's machine, outside Git; this reference
  created, the owner's decisions recorded.
- **Phase 1 · Foundations, no visible change (done, 2026-12-01).** See "Built so far" for what exists and
  what was left out (fonts, auto-advance). Measuring moved from the editor to the API in the same pull
  request.
- **Phase 2 · Papel Recortado (done, 2026-12-02).** See "Built in phase 2". As planned: cover, arch (pop-out with fallback), paper layers, postcard,
  "paper sun" voice, trivia tiles, the four surprises in A (from the `Sorpresas` board), end screen,
  reduced motion, accessibility. Visual verification: Playwright screenshots at 390 × 844 of every memory
  and phase, next to the prototype running locally (done by eye; nothing is stored). The existing
  browser tests were left as they were, since they cover the other directions, and
  `apps/web/e2e/stage.spec.ts` was added.
- **Phase 3 · Cuaderno de Invierno (done, 2026-12-02).** See "Built in phase 3". As planned: only its folder: letter-by-letter writing, tape, stamps, ink-stroke
  voice. From here on the free plan uses the new design.
- **Phase 4 · Correo de Medianoche (done, 2026-12-02).** See "Built in phase 4"; it also removed the
  previous experience. As planned: only its folder: lines that draw themselves, iris, duotone (SVG /
  CSS filter), constellation voice.
- **Phase 5 · Editor and wrap-up (built, 2026-12-02).** See "Built in phase 5". Direction picker with
  `PRO`, preview, references updated. Left: the owner's local prototypes are discarded once they
  validate.
- **Later.** Subject cut-out, multi-photo compositions, other themes (birthday, anniversary, wedding), the
  iteration 2 library.

Since phase 3, gifts in `WINTER_NOTEBOOK` (and older ones) are shown on the stage. The editor offers
the three directions. There is no production, only staging (`CLAUDE.md`
section 1).

## Risks

1. Legibility when scaling on short screens (addressed by the compact band; validate it).
2. Cases that were not designed, with real data: text only, pop-out without a cut-out, 280-character texts
   in every composition, photos without `imageMeta`.
3. Weight: confirm that only the direction in use is downloaded (JavaScript, CSS and fonts).
4. Tests: the unit and browser tests of the previous experience depended on its tap zones, labels and
   `data-testid="scratch-surface"`; they were rewritten for the stage as each direction moved to it,
   and the last of the old ones went with the code they tested (phase 4). jsdom has no `getAnimations`.
5. `apps/web/src/app/globals.css` forces 0.01 ms under reduced motion: the navigation contract must work
   the same.
6. `apps/web/e2e/gift-flow.spec.ts` checks that the scripts served to the recipient do not contain
   certain markers. Audio analysis runs in the API, so it never reaches a browser.
7. Christmas copy and internationalisation: all the prototype's copy moves to en / es.

## Change checklist

- `art-directions` is on the recipient path: the import rule in `apps/web/eslint.config.mjs` and
  `apps/web/test/recipient-boundaries.test.ts` cover it. It imports nothing from other features;
  `gift-experience` and `gift-reveal` import it.
- A new direction: a folder with its kit, its port in `PORTED`, an entry in `DIRECTIONS`
  (`apps/web/src/features/gift-experience/GiftExperience.tsx`) and a file in the `directions` folder of
  `gift-experience`. Its stylesheets are imported by the kit, in the prototype's order.
- A reference stylesheet changed or a new one is ported: add it to `PORTED` in
  `apps/web/test/design-css.test.ts` and port again; never edit the ported file.
- The comparison with the prototypes stays manual: they need `cdn.jsdelivr.net` and Google Fonts, so an
  automated test must not depend on them.
- A phase that builds something described here rewrites that part of this file as fact, with file paths,
  and updates `.claude/skills/frontend/references/gift-experience.md` or
  `.claude/skills/frontend/references/gift-reveal.md` for what it replaced.
- A new owner decision goes under "Decisions" with its date; a global one also goes in `CLAUDE.md`.
- A deviation from the reference CSS is deliberate and explained next to the ported rule.
- Never reformat or edit the local prototypes, and never add them to Git.
