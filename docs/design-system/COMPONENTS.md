# Kardoo component map

Components of the recipient experience as built in the art-direction prototype, iteration 6. Each one
lists the data it needs, its states and its interactions, and what is shared between the three art
directions against what each direction decides. Data fields use the names of the existing contracts in
`packages/shared-types/src/gifts.ts`; no component needs data that the editor does not already collect.

Motion values are in `MOTION_SYSTEM.md`; colours, type and materials are in `DESIGN_SYSTEM.md` and
`design-tokens.json`.

## 1. Stage

The container of one memory at a time.

| Needs             | Source                                                       |
| ----------------- | ------------------------------------------------------------ |
| Art direction     | `paper-cut`, `winter-notebook` or `midnight-post`            |
| Phase             | `on`, `vis`, `off`, `cut`; plus `hid` when the tab is hidden |
| Current memory    | Index in the ordered list: cover, cards, surprise, end       |
| Photo orientation | Derived from the image: portrait, landscape or square        |

- Shared: reference size 390 × 844, clips overflow, owns the phase machine, the navigation lock and the
  timers. Exposes pointer or gyroscope position as `--px` / `--py` (−1 to 1) for parallax.
- Per direction: background (flat paper, grid paper or dotted night sky) and every token.

## 2. Cover and end screen

| Field          | Source                         |
| -------------- | ------------------------------ |
| Recipient name | gift `recipientName`           |
| Sender name    | gift `senderName`              |
| Prompt         | fixed copy "Toca para empezar" |

- States: phases only. The whole cover is one button that advances.
- End screen: closing line with the recipient name, the sender line and a "Ver otra vez" button that
  returns to the cover through OFF.
- Per direction: A arch with sun and star; B paper luggage tag with string and ink stamp; C seal inside a
  ring of rays.

## 3. Photo card (`PHOTO_TEXT`)

| Field      | Contract                                           |
| ---------- | -------------------------------------------------- |
| `imageUrl` | optional; at least one of image or text is present |
| `text`     | up to 280 characters                               |

No title field exists. Compositions that show a large word use the recipient name or the first line of
the text.

Variants every composition must support:

| Variant            | Behaviour                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Photo orientation  | The frame and its mask stay; the image covers it (`object-fit: cover`, focus 50 % / 24 %) |
| Focal point        | Vertical focus adjustable per photo (`--fy`, 0–64 % in the prototype control)             |
| Long text          | Close to 280 characters: 15 px / 1.38 instead of 17 px / 1.45                             |
| No subject cut-out | Pop-out compositions fall back to the whole photo inside the frame                        |
| Text only          | Not designed in the prototype (see limitations in `DESIGN_SYSTEM.md`)                     |

Compositions in the walkthrough (`reference` prototype, one photo unless noted):

| Direction | Composition              | Photo treatment                                                      | Notes                     |
| --------- | ------------------------ | -------------------------------------------------------------------- | ------------------------- |
| A         | Arch · pop out           | Arch frame; cut-out subject rises above it                           | Needs a subject cut-out   |
| A         | Paper layers             | Full photo behind three organic paper layers                         |                           |
| A         | Trio                     | Clean arch + square stamp with circular window + asymmetric corners  | 3 photos, future          |
| A         | Postcard                 | Captioned stamp frame overlapping a paper-cut landscape card         |                           |
| B         | Polaroid · pop out       | Polaroid; cut-out subject leaves it                                  | Needs a subject cut-out   |
| B         | Torn window              | Full photo seen through an organic hole torn in kraft                |                           |
| B         | Album page               | Polaroid + captioned stamp with oval window + torn-corner print      | 3 photos, future          |
| B         | Postcard                 | Captioned perforated stamp taped to a handwritten postcard           | Text shown as handwriting |
| C         | Arch with rays · pop out | Arch with gold line; duotone subject rises above it                  | Needs a subject cut-out   |
| C         | Iris                     | Circle that opens, two drawn rings                                   |                           |
| C         | Constellation of three   | Arch-window frame + linen stamp with circular window + notched frame | 3 photos, future          |
| C         | Midnight postcard        | Oval with double fillet inside an airmail card                       |                           |

The iteration-2 library holds six more single-photo compositions per direction (half moon, triptych,
ornament, name behind, photo-booth strip, clip and note, photo pocket, full moon, full page, single
constellation, medallion…) plus two-photo and four-photo ones. They are designed but do not yet run the
phase system.

- Shared: the six-layer model (background, back decoration, frame, subject or photo, front decoration,
  text), the composition container and the frame widths.
- Per direction: frame shapes, borders, decoration, text entrance and which pieces carry ambient motion.

## 4. Voice note (`AUDIO_NOTE`)

| Field      | Contract                  |
| ---------- | ------------------------- |
| `audioUrl` | required                  |
| `imageUrl` | optional                  |
| `caption`  | optional, up to 140 chars |

| State    | Class      | What the person sees                                         |
| -------- | ---------- | ------------------------------------------------------------ |
| Idle     | `st-idle`  | Still visualisation; the play button pulses                  |
| Playing  | `st-play`  | Visualisation follows the signal; pause icon; time counts up |
| Paused   | `st-pause` | Frozen; reactive layers at 55 % opacity                      |
| Ended    | `st-end`   | Signal at rest; progress full; replay icon                   |
| No photo | `nf`       | Visualisation takes the place of the photo                   |
| No text  | `nt`       | Caption hidden                                               |

Interactions: one play / pause / replay button, 76 px, inside the composition, with an accessible name
that changes with the state. A progress line and a time read-out. In auto mode the memory advances only
after playback ends (see `MOTION_SYSTEM.md` §6).

- Shared: the state machine, the three signals, progress, clean-up.
- Per direction: A "Paper sun" (concentric discs and rays), B "Ink strokes" (the voice writes on a ruled
  sheet), C "Breathing constellation" (halo, rings and stars).

## 5. Trivia (`TRIVIA`)

| Field            | Contract                    |
| ---------------- | --------------------------- |
| `question`       | required, up to 140 chars   |
| `options`        | 2 to 4, up to 60 chars each |
| `correctIndex`   | index into `options`        |
| `successMessage` | optional, up to 140 chars   |

| State   | Class                                | Behaviour                                                                       |
| ------- | ------------------------------------ | ------------------------------------------------------------------------------- |
| Initial | none                                 | Question and answers enter one by one                                           |
| Wrong   | `no` on the answer, `hasno` on stage | The answer is marked and disabled; hint "Casi. Prueba otra vez."; retry allowed |
| Right   | `si` on the answer, `won` on stage   | Correct answer highlighted, others dimmed, confetti, success message            |

Interactions: each answer is a button. Hint and success message are announced in live regions.

- Shared: state machine, copy, confetti count (8).
- Per direction: A paper tiles in four shapes or ribbons; B taped paper notes with ink stamps, or a typed
  test; C wax-sealed cards or a constellation list.

## 6. Surprise (reveal)

| Field      | Contract                                      |
| ---------- | --------------------------------------------- |
| `template` | `BASIC`, `SCRATCH_CARD`, `TICKET`, `GIFT_BOX` |
| `headline` | up to 60 chars                                |
| `message`  | up to 500 chars                               |
| `detail`   | up to 60 chars                                |
| `imageUrl` | optional                                      |

The prototype names map to the contract as: envelope → `BASIC`, scratch card → `SCRATCH_CARD`, boarding
pass → `TICKET`, gift box → `GIFT_BOX`.

| Mode          | Steps                                               | Input                                 | Skippable |
| ------------- | --------------------------------------------------- | ------------------------------------- | --------- |
| Envelope      | `s1` seal → `s2` flap → `s3` letter → `done`        | one tap                               | yes       |
| Gift box      | `s1` bow → `s2` lid loose → `s3` lid off → `done`   | three taps (`tk` marks each tap)      | yes       |
| Scratch card  | progress 0–100 % → `done` at 50 %                   | pointer drag on a canvas              | yes       |
| Boarding pass | `s1` stub torn → `s2` letters → `s3` stamp → `done` | drag the stub more than 90 px, or tap | yes       |

Common parts: a hint line that changes with the step, the prize card (photo, headline, detail, message),
8 confetti pieces, a "Enséñame la sorpresa" link before the reveal and "Ver otra vez" after it. The
boarding pass shows the destination from the headline; the prototype spells a fixed word in its
split-flap row.

- Shared: the four state machines, timings, the prize card structure, the skip and replay links.
- Per direction: materials of each object, confetti shape, prize card styling.

## 7. Prototype controls (not product)

The dark strip under each prototype stage (previous / next, phase indicator, auto, replay, jumps, photo
orientation, art-direction links) exists only to test the prototype. It is not part of the product.
