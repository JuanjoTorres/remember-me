# The recipient Design System and its integration plan

Read this before working on the redesign of what a recipient sees after scanning the QR code: art
directions, the stage, phases, compositions, the voice visual, trivia skins and the surprises.

**Status (2026-12-01): phases 0 and 1 done. Nothing a recipient or a creator sees has changed.** The
foundations listed in "Built so far" exist and are tested, but no route renders them yet: the recipient
still gets the experience described in `.claude/skills/frontend/references/gift-experience.md` and
`.claude/skills/frontend/references/gift-reveal.md`, which stay the truth for it until a phase replaces a
part. Everything else under "Target architecture" and "Technical choices" is still a plan. Each phase
updates this file: what it built moves from plan to fact, with real file paths.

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
`WINTER_NOTEBOOK`, the other two paid), `imageMeta` on photo payloads, `voiceCurve` on voice notes.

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
| `apps/web/src/features/gift-creator/voice-curve.ts`             | Editor: measures the loudness curve of a recording when it is uploaded                                 |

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
- The direction stylesheets (`a.css`, `b.css`, `c.css`) are not ported yet; each comes with its phase.
  Their keyframe names must be passed to the port together with the shared ones.
- Measured with a temporary page (2026-12-01): tokens, aliases, motion and stage compile in the Next.js
  build into one separate stylesheet of about 7 KB gzip, loaded only where `Stage` is used.

Things that only a browser shows (jsdom cannot):

- The stage must be centred with absolute positioning. Centring it with grid or flex let a stage larger
  than the frame overflow on one side: on a 375 × 667 screen the bottom was cut. Checked on six screen
  sizes with a temporary page; phase 2 must add a browser test of it, because unit tests cannot see it.
- Before hydration the stage is drawn at scale 1 (the layout needs a measurement). Phase 2 decides
  whether that flash needs an inline script, once a real route shows it.

Known gaps to close before a route renders the stage (second review of phase 1, 2026-12-01):

- The first paint is unscaled, and the correction can land a frame late: measure synchronously in the
  layout effect or scale with CSS, and cover it with a browser test.
- `motion.css` plays `a4b` on exit without the `kd-` prefix, because that keyframe is defined in
  direction A's stylesheet, which is not ported; today the rule animates nothing. Porting `a.css` with
  the shared names must port `motion.css` again; check that the name ends up prefixed.
- `pickCompositions` breaks an equal hash with `localeCompare`, which depends on the runtime's locale;
  use a plain comparison of the ids.
- `useStagePhases` does not clamp its index when `count` shrinks (the editor's preview after a card is
  deleted).
- The API validates only the ranges of `imageMeta` and `voiceCurve`, not that they belong to the file
  of the card; a client can send a stale one. The effect is cosmetic.
- The size the editor reports can differ from the stored image by a pixel, and would be swapped on a
  browser that ignores the EXIF orientation when decoding. Only the orientation is read from it.

Left out of phase 1 on purpose:

- **Fonts.** Loading only the fonts of the gift's direction cannot be checked until a route uses a
  direction, so each direction brings its fonts in its own phase.
- **Face detection.** See "Choosing a composition": measured, too heavy, waiting for the owner.
- **Auto-advance rules** (`auto.ts` in the plan). The prototype's auto mode lives in its control strip,
  which is not product; whether the product advances by itself like stories is not decided.
- `Chrome`, the interaction hooks and the memory shells: they come with the first direction.

## Starting point

- The current recipient experience is simple and generic: stories with a progress bar, tap zones,
  `AnimatePresence`, three card components and four reveal templates with `canvas-confetti`, about 1,400
  lines in `apps/web/src/features/gift-experience` and `apps/web/src/features/gift-reveal`.
- `PublicGiftSchema` (`packages/shared-types/src/gifts.ts`) has no art direction, theme, focal point,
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
- **D3 · Stories chrome.** The progress bar and the stories-style tap zones stay, but subtle: they must
  not break the moment of the memory or of the surprise.
- **D4 · Animation technique.** The lightest one with the best result. The analysis below picks ported
  CSS.
- **D5 · Sizes.** "The best of both worlds": uniform scaling in three bands and adaptive layout for the
  rest, so it looks right on every device. The owner confirmed the interpretation in "Scaling in three
  bands" on 2026-12-01.
- **D6 · Branch.** Work on `feat/design-system`, created from `main` after pull request 7 was merged.
- **Order.** First one complete journey in Papel Recortado, verified; then B and C on the same
  architecture.
- **Fidelity first.** Do not simplify the design or replace it with generic components.
- **Prototypes are kept** until the owner validates the result, outside Git (see "Where the design
  lives").

- **Voice curve.** Computed in the editor when the audio is uploaded, provided the result looks good;
  the recipient's phone does not analyse audio. The owner's priority is fluidity and the recipient's
  experience (2026-12-01).

- **Photo analysis in the editor.** Confirmed on one condition: it never delays or blocks the upload
  (2026-12-01). A result that arrives after the photo or the card was removed is discarded. The owner
  asked to be told before going on if the download turned out excessive, and it did: see "Choosing a
  composition". **Face detection is not built and waits for the owner's choice.**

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
4. Fonts come from `next/font/local` (Fraunces, Outfit, Caveat, Libre Caslon Text, Special Elite, Bodoni
   Moda, Jost; OFL licence), loading only those of the gift's direction. No network during the Docker / CI
   build.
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

- Each direction declares its compositions as `CompositionSpec`: how well each suits every shot and
  orientation, the longest text it holds, and whether it needs a photo.
- A card is scored by shot (when the photo has a `subject`), orientation and text length; text that does
  not fit outweighs everything else.
- Two cards in a row never get the same composition when another fits. Ties are settled by a hash of the
  card id, so the result is the same on the server and in the browser, whatever the order of the specs.
- A photo without `imageMeta` (older cards) takes its turn in a plain rotation. A card without a photo
  only gets a composition declared for text; no direction has one designed yet.
- Example for A (not built): close-up of one person → arch; panorama or group → paper layers; medium
  shot → postcard. Without a subject cut-out, the pop-out shows the whole photo inside the frame.

What the editor stores today: `imageMeta = { width, height, subject: null }`. The size is free (the photo
is decoded to compress it, `apps/web/src/features/gift-creator/compress-image.ts`) and gives the
orientation. `subject` (`faces`, `shot`, `focusX`, `focusY`) stays `null`: nobody looks for faces.

**Face detection: measured, not built (2026-12-01).** MediaPipe Face Detector (`@mediapipe/tasks-vision`
1.2.3) needs about 4.5 MB gzip in the creator's browser: 4.15 MB of WebAssembly, about 126 KB of
JavaScript and a model of about 230 KB. That is far more than the rest of the editor, on a phone
connection. Options put to the owner:

1. No detection: compositions follow orientation and text, and the focal point is the design's default
   (24 % from the top), later with a manual control in the editor like the prototype's. No download.
2. A small cascade detector (frontal faces only, about 250 KB): lighter, less accurate, untested here.
3. MediaPipe as planned: best detection, 4.5 MB once per creator session.
4. Detection on the server after the upload: no download, but new work and cost in the API.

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

### Voice with a precomputed curve (confirmed 2026-12-01; editor side built)

Built: `measureVoice` (`apps/web/src/features/gift-creator/voice-curve.ts`) and `levelAt`
(`apps/web/src/features/gift-experience/engine/voice-level.ts`). `AudioInput` starts measuring when the
upload starts, from the file still in memory; the recording is delivered when the upload ends, and the
curve follows when it is ready (`onCurve`), for that recording only. It never throws, gives up after
`VOICE_CURVE_TIMEOUT_MS`, and a recording that cannot be measured is saved without a curve. A level is
the RMS of a stretch of samples × 4.5, limited to 1: the gain is applied when measuring, so the recipient
only smooths. Format in `.claude/skills/backend/references/contracts.md`.

Measured in headless Chromium on the development machine (2026-12-01), 15 s of Opus: decoding 80 to
110 ms, off the main thread; computing the levels 1 to 5 ms with the CPU slowed six times. For the two
minutes the recorder allows that is under a second here. Not measured on a real mid-range phone, nor with
AAC or MP3 files.

The recipient side (`useVoiceSignal`, the three smoothed signals) is not built.

The editor decodes the audio in the browser when it is uploaded (the file is still local) and stores about
20 RMS levels per second on the card. The recipient plays the `<audio>` element and reads the curve by
`currentTime`, applying the three-level smoothing (0.42 / 0.14 / 0.055) and the gain of
`docs/design-system/MOTION_SYSTEM.md` section 6. This avoids CORS on R2 with an `AnalyserNode` (the
repository has no CORS configuration for the bucket), the `AudioContext` restrictions on iOS and the cost
of analysing on the phone. It is still the real signal.

### Subtle bar and tap zones (D3)

Segments 2 px high in `--k-line` at about 35 % opacity, inside the top safe area, without invading the
composition's padding (56 px); fainter during ON and during the surprise. Tap zones are invisible, give no
visual response and are disabled during the surprise. A tap during ON is a cut (`cut`). Keyboard arrows
and accessible names stay.

## Current to new

| Current                                                             | New                                          | Action                                                            |
| ------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------- |
| `GiftPage`, `get-public-gift`, `labels`, `build-labels`             | Kept                                         | Pass `artDirection` and new labels (cover, end, hints) in en / es |
| `stories.ts`                                                        | Timeline module in the engine                | Reuse; add an `end` step; an unsolved trivia still blocks         |
| `usePreloadMedia.ts`                                                | Same                                         | Kept                                                              |
| `GiftExperience.tsx`                                                | `Stage` + `useStagePhases` + `Chrome`        | Rewrite                                                           |
| `PhotoTextCard`                                                     | `PhotoMemory` + compositions per direction   | Replace                                                           |
| `AudioNoteCard`                                                     | `VoiceMemory` + `useVoiceSignal` + visual    | Replace; starts idle with the button pulsing                      |
| `TriviaCard`                                                        | `TriviaMemory` + skin                        | Replace; keep `onSolved`                                          |
| `Reveal.tsx`                                                        | Orchestrator                                 | Kept; picks through the registry                                  |
| `BasicReveal`, `GiftBoxReveal`, `ScratchCardReveal`, `TicketReveal` | Machines + material per direction            | Replace; reuse `scratch.ts`                                       |
| `RevealContent`                                                     | `PrizeCard`                                  | Replace                                                           |
| `celebrate()` (`canvas-confetti`)                                   | CSS confetti per direction                   | Replace                                                           |
| Watermark and "watch again" in `GiftExperience`                     | `End` screen                                 | Move                                                              |
| `RevealSection.tsx` (editor)                                        | Plus a direction picker with the `PRO` badge | New                                                               |

## Phases

Each phase is one pull request. Phases 1 to 5 are code changes: a fresh `reviewer` agent and the whole
`pnpm verify` (`CLAUDE.md` section 7). Phase 1 touches Prisma migrations and dependencies, so it also
needs `pnpm verify:infra`.

- **Phase 0 · Preparation (done, 2026-12-01).** Prototypes kept on the owner's machine, outside Git; this reference
  created, the owner's decisions recorded.
- **Phase 1 · Foundations, no visible change (done, 2026-12-01).** See "Built so far" for what exists and
  what was left out (fonts, face detection, auto-advance).
- **Phase 2 · Papel Recortado, complete.** Cover, arch (pop-out with fallback), paper layers, postcard,
  "paper sun" voice, trivia tiles, the four surprises in A (from the `Sorpresas` board), end screen,
  reduced motion, accessibility. Visual verification: Playwright screenshots at 390 × 844 of every memory
  and phase, next to the prototype running locally. The `gift-flow` and `premium-flow` browser tests
  updated.
- **Phase 3 · Cuaderno de Invierno.** Only its folder: letter-by-letter writing, tape, stamps, ink-stroke
  voice. From here on the free plan uses the new design.
- **Phase 4 · Correo de Medianoche.** Only its folder: lines that draw themselves, iris, duotone (SVG /
  CSS filter), constellation voice.
- **Phase 5 · Editor and wrap-up.** Direction picker with `PRO`, preview, references updated, the owner's
  local prototypes discarded once they validate.
- **Later.** Subject cut-out, multi-photo compositions, other themes (birthday, anniversary, wedding), the
  iteration 2 library.

Until phase 3, gifts in `WINTER_NOTEBOOK` (and older ones) are shown with the current experience; the
editor only offers the directions that are finished. There is no production, only staging (`CLAUDE.md`
section 1).

## Risks

1. Legibility when scaling on short screens (addressed by the compact band; validate it).
2. Cases that were not designed, with real data: text only, pop-out without a cut-out, 280-character texts
   in every composition, photos without `imageMeta`.
3. Weight: confirm that only the direction in use is downloaded (JavaScript, CSS and fonts).
4. Tests: `apps/web/src/features/gift-experience/GiftExperience.test.tsx` and the browser tests depend on
   the current tap zones, labels and `data-testid="scratch-surface"`; they are rewritten without being
   weakened. jsdom has no `getAnimations`.
5. `apps/web/src/app/globals.css` forces 0.01 ms under reduced motion: the navigation contract must work
   the same.
6. `apps/web/e2e/gift-flow.spec.ts` checks that the scripts served to the recipient do not contain
   certain markers: the face detector and the audio analysis must stay in the editor.
7. Christmas copy and internationalisation: all the prototype's copy moves to en / es.

## Change checklist

- `art-directions` is on the recipient path: the import rule in `apps/web/eslint.config.mjs` and
  `apps/web/test/recipient-boundaries.test.ts` cover it. It imports nothing from other features;
  `gift-experience` and `gift-reveal` import it.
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
