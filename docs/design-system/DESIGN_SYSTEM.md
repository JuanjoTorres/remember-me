# Kardoo Design System

Visual and technical reference for the recipient experience of kardoo.me: what a person sees after
scanning the QR code. It consolidates the decisions of the art-direction prototype (iterations 1 to 6).
It does not cover the editor or the rest of the site, and it is not production code.

## Files in this folder

| File                 | Content                                                                      |
| -------------------- | ---------------------------------------------------------------------------- |
| `DESIGN_SYSTEM.md`   | This document: principles, the three art directions, legibility, limitations |
| `design-tokens.json` | Every token, shared and per direction, as data                               |
| `design-tokens.css`  | The same tokens as CSS custom properties, one block per direction            |
| `MOTION_SYSTEM.md`   | Phases, entrances, exits, ambient motion, voice signal, surprises, clean-up  |
| `COMPONENTS.md`      | Data, states and interactions of each component                              |
| `reference/*.css`    | The prototype stylesheets, formatted. Exact keyframes and geometry live here |

The interactive prototypes themselves (the journeys, the boards such as `Sorpresas`, the identity sheets
and the iteration 2 library that these documents mention) are not in this repository; the owner keeps
them.

Precedence: the prototype stylesheets in `reference/` are the source of truth. Where an earlier iteration
said something different, iteration 4 and its later fixes win.

## 1. Model

A memory is **composition × animation × theme**, three independent axes.

- **Composition** places six layers, back to front: background, back decoration, frame or figure, subject
  or photo, front decoration, text. It knows nothing about colour or season.
- **Animation** gives every layer an entrance, a resting behaviour and an exit (`MOTION_SYSTEM.md`).
- **Theme** is a swappable package: palette, two or three typefaces, textures and a set of motifs that
  play the same role in each layer. Christmas is the first theme; changing theme replaces the package,
  not the composition.

### Shared between the three directions

- The six-layer model and the composition container.
- Token names (not values).
- The ON → VISIBLE → OFF phase machine, the cut and the navigation contract.
- The catalogues of entrances, ambient motion and photo masks.
- The state machines of voice note, trivia and the four surprises.
- The voice signal (three smoothed levels and progress).
- Mobile, legibility and reduced-motion rules.
- Functional copy: "Toca para empezar", "Casi. Prueba otra vez.", "Enséñame la sorpresa", "Ver otra vez".

### Decided by each direction

- Token values: colour, type, easing and durations.
- Materials: hard shadow (A), soft shadow and tape (B), gold line and no shadow (C).
- Preferred photo shapes and the treatment of the cut-out.
- Decorative motifs.
- How text enters and how everything leaves.
- Which pieces carry ambient motion in each composition.
- The reading of voice and trivia, the material of each surprise, the confetti shape.

### Token names

`design-tokens.css` uses long names; the prototype stylesheets use short ones.

| Prototype                          | Token                                                               |
| ---------------------------------- | ------------------------------------------------------------------- |
| `--bg` `--fg`                      | `--k-bg` `--k-text`                                                 |
| `--acc` `--onacc`                  | `--k-accent` `--k-on-accent`                                        |
| `--c2` `--c3`                      | `--k-secondary` `--k-tertiary`                                      |
| `--pap` `--pfg` `--pap2`           | `--k-surface` `--k-on-surface` `--k-surface-alt`                    |
| `--cutl` `--cutw`                  | `--k-cutout-stroke` `--k-cutout-stroke-width`                       |
| `--line`                           | `--k-line`                                                          |
| `--disp` `--body` `--mono`         | `--k-font-display` `--k-font-body` `--k-font-label`                 |
| `--ease` `--dur`                   | `--k-enter-easing` `--k-enter-duration`                             |
| `--oease` `--odur` `--o`           | `--k-exit-easing` `--k-exit-duration` `--k-exit-gesture`            |
| `--env` `--env2` `--env3` `--seal` | `--k-envelope` `--k-envelope-inside` `--k-envelope-flap` `--k-seal` |
| `--box` `--box2` `--rib` `--glow`  | `--k-box` `--k-box-lid` `--k-ribbon` `--k-glow`                     |
| `--foil` `--foil2`                 | `--k-scratch-surface` `--k-scratch-pattern`                         |
| `--ph1` `--ph2` `--phl`            | Photo placeholders of the prototype. Not for production             |

## 2. Photo shapes and masks

Masks crop the frame, not the image, so they work with portrait, landscape and square photos. The image
covers the frame with its focus at 50 % / 24 %. A shape is chosen because the composition needs it, not
for variety; plain rectangles stay where they are the most elegant option. Use at most one stamp frame per composition. The vertical focal point of each photo is adjustable (`--fy`, default 24 %); circular and oval windows need it most.

| Shape                       | Definition                                                              | Used by                                                            |
| --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Arch                        | radius 999 px on top, 0 below                                           | A, C; the pop-out frame                                            |
| Circle, oval                | radius 50 %                                                             | A, C; voice-note photo                                             |
| Organic                     | radii 47/53/44/56 % by 52/45/55/48 %                                    | A paper layers, B torn window                                      |
| Asymmetric corners          | two opposite corners of 64 px                                           | A                                                                  |
| Notched                     | octagon with 16 px cuts                                                 | C                                                                  |
| Torn corner                 | polygon with the bottom-right corner torn off                           | B                                                                  |
| Deckle edge                 | 12 px white border ending in 12 px semicircles                          | Available; not used in the walkthroughs                            |
| Stamp frame                 | scalloped outer edge: 14 px scallops (fine 10 px, wavy 24 px)           | A postcard and trio, B album page, C constellation (fine)          |
| Perforated stamp            | 13 px frame with 12 px perforation bites                                | B, postcard                                                        |
| Stamp window                | rectangle, circle, oval or arch, chosen independently of the outer edge | circle: A trio, C constellation; oval: B album page; arch: A prize |
| Stamp caption               | one 12 px line under the window: memory number or a name                | A postcard, B album page and postcard                              |
| Straight frame, arch window | 9 px frame with a gold line and an arched photo                         | C constellation                                                    |
| Polaroid                    | padding 12 / 12 / 46 px, soft shadow                                    | B                                                                  |
| Bordered rectangle          | 8 px border, slight rotation                                            | B prize photo, A and B collages                                    |
| Pop out                     | cut-out subject overflows the frame on top and sides, never below       | A, B, C. Needs a subject cut-out                                   |

## 3. A · Papel Recortado (`paper-cut`)

**Philosophy.** Matte card, scissors and glue. Flat geometric shapes (arch, circle, half moon) from which
the person stands out like a paper cut-out. Mid-century, optimistic, no gloss. The most graphic and
recognisable at thumbnail size, and the cheapest to produce because everything is a one-colour vector
shape. Its risk: it depends on a good cut-out of the subject.

| Colour         | HEX       | Use                                                          |
| -------------- | --------- | ------------------------------------------------------------ |
| Paper          | `#EEDDC1` | Stage background; ticket stub                                |
| Light paper    | `#F6EBD6` | Cards, prize, text on burgundy or pine, cut-out stroke       |
| Burgundy       | `#77353D` | Main figure, envelope, box, italic word, prize detail        |
| Dark burgundy  | `#5E2630` | Envelope inside, box lid                                     |
| Light burgundy | `#8A4048` | Envelope flap                                                |
| Pine           | `#35594A` | Ribbon, sprigs, alternate background, second trivia tile     |
| Dark pine      | `#2A483B` | Back hill of the postcard                                    |
| Card tan       | `#D3AD77` | Sun, stars, box ribbon, scratch surface, postcard background |
| ink (brand)    | `#1D1326` | Text                                                         |
| ember (brand)  | `#E8553D` | Minimal accent: the berries                                  |
| Warm white     | `#FFFAF0` | Photo borders, scalloped frame, snow                         |

At most four colours per card. No gradients, no gloss. Text pairs: ink on paper or tan; light paper on
burgundy or pine; burgundy on paper from 24 px up.

**Type.** Fraunces 600 for titles with one word in italic 400; Outfit 400/500 for messages, dates and
labels. Cover title 60/1, question 30/1.15, success message 22 italic, prize title 34/1.05, labels 12 px
with 0.2–0.3 em tracking in capitals.

**Materials.** Hard shadow without blur (`0 3px 0 rgba(29,19,38,.22)`, `0 4px 0 … .3` on prize, envelope
and ticket). 8 px warm-white photo border in collages. 5 px light-paper stroke around the cut-out, like a
sticker. Textures: plain card, laid paper, dot grid. No rounded rectangles.

**Composition rule.** One large figure leads; one decoration behind, two in front, one of them covering
part of the subject. Motifs: sun, four-point star, mistletoe sprig, ribbon, hills, fir trees, moon. All
are one-colour silhouettes recoloured from the palette.

**Motion.** Rigid paper: translate and rotate only. Enter 0.9 s with a short spring; exit "picked up" in
0.45 s. Text rises behind a mask.

**Voice, trivia, surprises.** Voice "Paper sun": concentric discs and rays around a circular photo. Trivia:
paper tiles in four shapes (arch, circle, square, half moon). Envelope: flat burgundy card with a
star-shaped seal. Box: burgundy body with polka dots, tan ribbon, two-loop bow with a knot and two tails, cream inside. Scratch: tan card with
die-cut burgundy stars. Boarding pass: burgundy header band, tan letter tiles, star stamp. Confetti:
24 px stars in three colours.

## 4. B · Cuaderno de Invierno (`winter-notebook`)

**Philosophy.** The album someone made by hand one afternoon: printed photos, tape, torn kraft paper and
handwriting you recognise. Tactile, imperfect, intimate. The most emotional and the most forgiving with
poor photos, because it needs no cut-out. Its risk: scrapbook is a familiar language, so restraint
matters.

| Colour         | HEX                 | Use                                                        |
| -------------- | ------------------- | ---------------------------------------------------------- |
| paper (brand)  | `#FBF6EF`           | Grid-paper background (lines `#E3D6C3` every 18 px)        |
| Photo white    | `#FFFDF8`           | Polaroid, notes, prize, cut-out stroke                     |
| Cream          | `#F4EBDD`           | Text on cranberry or fir; ticket tiles                     |
| Kraft          | `#C3A36B`           | Alternate backgrounds, torn paper, envelope, parcel, tape  |
| Dark kraft     | `#A98B55` `#B4955C` | Envelope inside and flap, parcel lid                       |
| Cranberry      | `#A62B36`           | Wax seal, stamp, twine, signature, prize title, "NO" stamp |
| Dark cranberry | `#8A2330`           | Inner ring of the seal; typed labels on paper              |
| Fir            | `#214E38`           | Postmark, "SÍ" stamp, postcard background                  |
| Sage           | `#637D69`           | Green tape (75 %), dried sprigs                            |
| ink (brand)    | `#1D1326`           | Text, pen and pencil strokes                               |
| Graphite       | `#6B6470` `#4B3F57` | Scratch surface and its hatching; paper clip               |
| Sepia          | `#8C7B6B` `#5E5248` | Warm photo toning; pop-out frame background                |

Text pairs: ink on paper, photo white or kraft; cream on cranberry or fir; cranberry and fir on photo
white, never directly on kraft.

**Type.** Caveat 500/600 is the voice of the giver (titles, captions, annotations); Libre Caslon Text
regular and italic for the long message; Special Elite for dates, labels and documents. Cover title
76/0.95, question 38/1.02, handwritten message 30 px on 28 px ruled lines, postcard lines 25/31, success
message 34, prize title 44 in cranberry.

**Materials.** Soft short shadow (`0 2px 7px rgba(29,19,38,.28)`): pieces are glued, they do not float.
Polaroid padding 12 / 12 / 46 px. Photo borders of 8–12 px. Tape of 92 × 26 px in kraft 80 %, cranberry
70 % or sage 75 %. Textures: kraft with fibre, grid paper, ruled sheet (line every 28 px), torn edge.

**Composition rule.** Nothing is straight: every piece rotates between −6° and +6°. Every photo is held
by something (tape, clip, seal). Pieces overlap by at least 15 %. Handwriting always points at something.
Photos are shown whole with a white border and warm toning; the cut-out is used only in the pop out.

**Motion.** An invisible hand assembles the page. Pieces drop rotating and settle; tape arrives later and
slaps them down (scale 1.8 → 1); stamps thump (scale 2 → 1); handwriting is written left to right. Exit
"unstuck" in 0.55 s; handwriting is erased and stamps lift the way they landed (scale 1 → 2). The cover tag is one piece with its string: it drops in hanging from it, sways ±1.1° while visible and is pulled back up by it. The direction with the least continuous motion.

**Voice, trivia, surprises.** Voice "Ink strokes": the voice is written on a ruled sheet as a row of vertical strokes, left to right; silence
leaves no mark. Trivia: taped paper notes stamped "NO" or "SÍ", or a typed test with boxes. Envelope:
kraft with a cranberry wax seal, a postage stamp and a slowly rotating postmark. Box: kraft parcel tied
with twine and a handwritten "para ti" tag. Scratch: pencil graphite with cross hatching. Boarding pass:
typed ticket with a kraft stub and an ink stamp. Confetti: 14 px paper dots.

## 5. C · Correo de Medianoche (`midnight-post`)

**Philosophy.** A letter that arrives at night. Dark background, fine gold line like an engraving,
duotone photos and ornaments that draw themselves. Slow, ceremonial, an expensive gift. It continues the
current Kardoo identity (night and gold) and best justifies the paid tier. Its risk: it is the coldest,
so it needs the written message to move.

| Colour       | HEX                 | Use                                                          |
| ------------ | ------------------- | ------------------------------------------------------------ |
| Night        | `#192E28`           | Background with a dotted sky (gold dots at 35 % every 22 px) |
| Deep night   | `#10201B`           | Cards, prize, envelope, box; text on gold                    |
| Mid night    | `#162922` `#0B1713` | Stub, box lid; envelope inside                               |
| Old gold     | `#BCA16B`           | Every line, eyebrows, prize detail, ribbon, scratch foil     |
| Light gold   | `#F1DCA0` `#E3CD95` | Foil glint, box light, voice stars, dust                     |
| Linen        | `#E6D9C4`           | Text, moon, letter, snow                                     |
| Moss         | `#2C4A40`           | Photo frame background; dark tone of the duotone             |
| Muted linen  | `#C9C2AE`           | Light tone of the duotone                                    |
| Burgundy     | `#702B36`           | Envelope flap, wax seals of the trivia cards, airmail stripe |
| gold (brand) | `#E9B44C`           | Reserved for the glint of the seal                           |

One filled colour besides the background per composition. Text pairs: linen on night or deep night; old
gold on night from 12 px up; deep night on gold or linen.

**Type.** Bodoni Moda 400, almost always italic, for titles: always large and with air. Jost 400/500 for
the message in lower case and for tracked small capitals. Cover title 62/1 italic, question 34/1.15
italic, success message 26 italic in gold, prize title 36 italic, labels 12 px with 0.14–0.34 em tracking.

**Materials.** No shadows: depth comes from line and opacity. Every frame, fillet and stroke is a 1.5 px
old-gold line. Double fillet: a 5 px gap in the background colour and a 1.5 px line. The cut-out has a
2.5 px gold stroke. Textures: dotted sky, brushed gold foil, airmail stripe.

**Composition rule.** Axial symmetry and a lot of empty space: the photo takes at most 40 % of the
screen. Ornaments hang from the top or grow from the frame; they never float loose. Motifs: rays,
four-point star, thread with hanging pieces, foil seal, postmark, moon, line-drawn hills, fine snow, gold
dust. Photos are duotone moss and linen.

**Motion.** Slow and continuous, nothing bounces. Lines draw themselves; the photo fades in; text comes
out of a blur. Exit "dissolves" in 0.9 s. One glint crosses the seal or fillet every 5 s; it is the only
"expensive" effect and it is used once per card.

**Voice, trivia, surprises.** Voice "Breathing constellation": halo, rings and stars around a circular
photo. Trivia: wax-sealed cards that turn to gold foil, or a constellation list. Envelope: deep night with
a gold edge, burgundy flap and foil seal. Box: dark box with gold dots, a gold ribbon, a two-loop bow and a radial light inside.
Scratch: brushed gold foil. Boarding pass: "night passage" with gold edges and a line-drawn plane.
Confetti: 14 px stars that drift away slowly.

## 6. Legibility and mobile

| Criterion              | Rule                                                                       |
| ---------------------- | -------------------------------------------------------------------------- |
| Touch target           | at least 44 × 44 px                                                        |
| Message                | 17 px / 1.45; long text 15 px / 1.38                                       |
| Labels                 | at least 12 px                                                             |
| Contrast               | 4.5:1 for text; 3:1 from 24 px up                                          |
| Text over photo        | never directly; always on a layer of the composition (paper, strip, panel) |
| Decoration behind text | dimmed (the rays of C at 42 %) or kept outside the text box                |
| Gestures               | every drag has a one-tap or link alternative                               |
| Screen readers         | real buttons with names; trivia and surprise feedback in live regions      |
| Reduced motion         | compositions appear assembled, no ambient motion; everything stays usable  |

## 7. Other themes

Each direction keeps its structure and swaps palette and motifs.

| Theme       | A · paper-cut                                   | B · winter-notebook                                 | C · midnight-post                               |
| ----------- | ----------------------------------------------- | --------------------------------------------------- | ----------------------------------------------- |
| Birthday    | arch → balloon, star → candle, ribbon → bunting | ticket → invitation, sprig → streamer, seal → badge | stars → drawn fireworks, bell → candle          |
| Anniversary | arch → two linked circles, mistletoe → rose     | real cinema ticket, train ticket, pressed flower    | constellation joining the key dates             |
| Wedding     | arch → pointed window, mistletoe → olive        | kraft → cotton paper, tape → silk ribbon            | day version: linen background, gold line, olive |
| Other       | birth: sun → moon, fir → cloud                  | travel: torn map, boarding pass, passport stamps    | birth: moon and a crib mobile                   |

Palettes for these themes are listed in the prototype identity sheets; they are proposals, not validated.

## 8. Limitations and pending work

- The prototype uses placeholder silhouettes, not real photographs. Subject cut-out, duotone and warm
  toning are specified but not produced. A portrait photo inside a landscape frame needs its own focal
  point; the 24 % focus is only a default. The prototype has a manual focal-point control. In the
  product faces are not looked for (owner decision, 2026-12-03): each frame takes the proportion of
  its photo instead, so a photo is barely cropped (see `.claude/skills/frontend/references/design-system.md`).
- Voice visualisations are verified with a simulated envelope. The real-audio path exists in the
  prototype (analyser on a decoded file or the microphone) but was not exercised in automated tests.
- The stage is a fixed 390 × 844. Other screen sizes, safe areas and desktop presentation are not
  designed.
- A photo card with text only, and a card without photo in the pop-out compositions, are not designed.
- Texts of 280 characters are tested in the iteration-2 library, not in every walkthrough composition.
- The iteration-2 library does not run the phase system yet.
- Web fonts (Fraunces, Outfit, Caveat, Libre Caslon Text, Special Elite, Bodoni Moda, Jost) are loaded
  from Google Fonts in the prototype. The QR route currently uses system fonts only.
- Haptics and sound on the reveals, and the gyroscope permission on iOS, are ideas only.
- The split-flap row of the boarding pass spells a fixed six-letter word in the prototype; with real data
  it must derive from `headline` or be replaced by a plain reveal of the headline.
