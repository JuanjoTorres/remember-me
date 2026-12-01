# Kardoo motion system

Motion for the recipient experience (the gift a person opens from the QR code). It describes the behaviour
of the art-direction prototype, iteration 6. The exact keyframes are in `reference/k.css` (shared),
`reference/a.css`, `reference/b.css`, `reference/c.css` (one per art direction), `reference/s.css`
(surprises) and `reference/v.css` (voice notes). If this document and those files disagree, the files win.

The three art directions are **A · Papel Recortado** (`paper-cut`), **B · Cuaderno de Invierno**
(`winter-notebook`) and **C · Correo de Medianoche** (`midnight-post`).

## 1. Three layers of motion

| Layer       | Character                       | Where it is used                                        |
| ----------- | ------------------------------- | ------------------------------------------------------- |
| Ambient     | Secondary, slow, partial        | One or two pieces per composition while it is on screen |
| Interaction | Immediate, physical             | Response to a tap, a drag or the voice signal           |
| Narrative   | Theatrical, plays once, has end | The reveal of the surprise. One climax, then stillness  |

## 2. Phases: ON → VISIBLE → OFF

Every memory (cover, photo, voice note, trivia, surprise, end screen) goes through the same phases. The
phase is a class on the stage element.

| Phase        | Stage class | Starts when                    | What happens                                                                                        | Ends when                                                  |
| ------------ | ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| ON           | `on`        | The memory is mounted          | Each piece enters once with its own direction and delay                                             | The longest entrance has finished (`visibleAfter`, see §4) |
| VISIBLE      | `vis`       | ON has finished                | Ambient motion starts; the memory is interactive; auto-advance is armed                             | The person navigates, or auto-advance fires                |
| OFF          | `off`       | Navigation from VISIBLE        | Each piece leaves with the gesture of its art direction, in reverse order; the container fades last | Every exit animation and transition reports `finished`     |
| Clean canvas | none        | OFF has finished               | Only the background of the art direction is on screen for 120 ms                                    | 120 ms later the next memory mounts in ON                  |
| Cut          | `cut`       | Navigation while still in ON   | Everything freezes where it is (`animation-play-state: paused`) and the container fades in 0.28 s   | 420 ms later the next memory mounts                        |
| Hidden       | `hid`       | `document.hidden` becomes true | Every animation is paused; a playing voice note is paused                                           | The tab is visible again                                   |

Rules:

- Order of entrance: background → frame → photo → decoration → text, 0.2 s apart (delay classes `d1` to
  `d9` = 0.2 s to 1.8 s).
- Order of exit is the reverse. Exit delay depends on the entrance delay of the piece: `d8`–`d9` 0 s,
  `d6`–`d7` 0.04 s, `d4`–`d5` 0.09 s, `d2`–`d3` 0.14 s, `d1` 0.19 s, no delay class 0.22 s. The message
  always leaves at 0 s.
- The container fades as a safety net: duration 0.7 × exit duration, delay 0.55 × exit duration + 0.1 s.
- Pieces with their own entrance (iris, wipe, drawn stroke, triptych bars, handwriting) play it reversed.
- No composition knows which one comes before or after it. There are no pair-specific transitions.

### Navigation contract

1. A press while the stage is in `off` or `cut` is ignored. Two exits never overlap and content is never
   duplicated.
2. On navigation: clear every pending timer, stop the voice loop, set the phase.
3. Do **not** rely on a fixed timeout to know that OFF has finished. Collect the running exit animations
   and transitions of the stage subtree and wait for all their `finished` promises:
   `stage.getAnimations({ subtree: true })`, keeping CSS transitions and the animations named `out`,
   `outc`, `cpout`, `iris`, `wipe`, `wipeu`, `dr`, `a4b`, `msgwr`, `hwout`, `b0up`, `b4close`. Then wait the 120 ms clean-canvas gap.
4. Keep one safety timer of exit duration + 0.7 s in case an animation never finishes. Guard both paths
   with a navigation token so only the first one acts.
5. Mounting the next memory resets voice, trivia and surprise state.

In the production stack (Framer Motion) the same contract maps to `AnimatePresence mode="wait"` with
`onExitComplete`; the per-piece gestures become variants.

That was the prototype's suggestion. The integration ports the CSS instead and takes Framer Motion out of
the recipient path (owner decision D4, 2026-12-01; see
`.claude/skills/frontend/references/design-system.md`).

## 3. Entrance catalogue (shared)

All entrances animate from a start transform (`--f`) and opacity 0 to a rest transform (`--t`, default
none) and opacity 1, with the duration and easing of the art direction.

| Class         | Start state                      | Notes                           |
| ------------- | -------------------------------- | ------------------------------- |
| `k`           | 40 px below                      | Default                         |
| `up`          | 140 px below                     | Shapes, subject rising in frame |
| `dn`          | 220 px above, rotated −12°       | Pieces dropped on the page      |
| `lf` / `rt`   | 240 px to the side, rotated ∓8°  | Ribbons, side pieces            |
| `pp`          | scale 0.2, rotated −30°          | Stars, stamps                   |
| `zo`          | scale 1.6                        | Stamp thump                     |
| `fd`          | opacity only                     |                                 |
| `r2 r5 n3 n6` | rest rotation +2°, +5°, −3°, −6° | Set `--t`                       |

In direction C the travel is shorter: `up` 70 px, `dn` 90 px, `lf`/`rt` 60 px, `pp` scale 0.7.

Mask reveals: `wipe` and `wipeu` (clip-path inset, 1.1 s, ease-in-out), `iris` (clip-path circle 0 % to
75 %, 1.5 s), `dr` (stroke-dashoffset 1500 to 0, 1.8 s).

Text entrance, per art direction:

| Direction | Start → end                                              | Duration                                  |
| --------- | -------------------------------------------------------- | ----------------------------------------- |
| A         | 20 px below and fully clipped from the bottom → in place | 0.9 s, direction easing                   |
| B         | written letter by letter (each character fades in)       | from 1 s, 28 ms per letter, 1.6 s at most |
| B, lines  | each line clipped from the right → shown                 | 0.6 s each, 0.28 s apart, from 1 s        |
| C         | opacity 0 with 7 px blur → sharp                         | 1.6 s                                     |

On OFF, B erases the text right to left in 0.4 s (0.35 s per line); A and C use their general exit.

## 4. Values per art direction

| Value          | A · paper-cut                                                                                        | B · winter-notebook                      | C · midnight-post                                          |
| -------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| Enter duration | 0.9 s                                                                                                | 0.9 s                                    | 1.3 s                                                      |
| Enter easing   | `cubic-bezier(.2,1.25,.4,1)`                                                                         | `cubic-bezier(.3,1.1,.4,1)`              | `cubic-bezier(.4,0,.2,1)`                                  |
| VISIBLE after  | 2.4 s                                                                                                | 3.0 s                                    | 3.2 s                                                      |
| Exit duration  | 0.45 s                                                                                               | 0.55 s                                   | 0.9 s                                                      |
| Exit easing    | `cubic-bezier(.6,0,.85,.3)`                                                                          | `cubic-bezier(.45,0,1,.55)`              | `cubic-bezier(.4,0,.6,1)`                                  |
| Exit gesture   | "Picked up": up 70 px, −4°, scale .95                                                                | "Unstuck": down 110 px, +7°              | "Dissolves": 5 px blur, scale 1.05                         |
| Even pieces    | up 84 px, +5°                                                                                        | down 130 px, −9°                         | same                                                       |
| Special exits  | side pieces leave 170 px sideways ±7°; popped pieces shrink to 0.3 rotating 25°; message drops 26 px | tape drops 60 px, rotates 30°, scale 0.8 | rays fade in 0.6 s, twinkles in 0.4 s; message drops 10 px |
| Character      | Rigid paper: translate and rotate only                                                               | A hand assembles the page                | Slow and continuous, nothing bounces                       |

## 5. Ambient motion (VISIBLE only)

| Name              | Motion                                                                  | Cycle              |
| ----------------- | ----------------------------------------------------------------------- | ------------------ |
| `sw` / `swb`      | sway ±4° from the top or the bottom                                     | 4.5 s / 5 s        |
| `tw`              | twinkle: opacity 0.4–1, scale 0.75–1.05                                 | 2.8 s              |
| `sp`              | continuous rotation                                                     | 40 s (C rays 80 s) |
| `fl` / `bob`      | float ±5 px                                                             | 6 s                |
| `br`              | breathe: scale 1–1.03                                                   | 5.5 s              |
| `dft`             | drift 5–7 px                                                            | 9 s                |
| `gli`             | glint crossing the surface                                              | 8 s                |
| `pz`              | parallax with pointer or gyroscope, 2–7 px                              | follows in 0.7 s   |
| `kfl` `ksw` `kbr` | float 5 px, sway ±1.4°, breathe 1.025, starting from the rest transform | 5–11 s             |
| `kpulse`          | idle play button, scale 1–1.07                                          | 2.6 s              |
| `snw`             | foreground snow                                                         | 11–19 s            |

Rules:

- One or two pieces per composition, never everything at once. The main photo and the text do not move.
  A secondary photo may float up to 5 px.
- Cycles of 4 to 11 s; amplitudes of 3–7 px or 1–4°.
- Within one phase, ambient motion lives on a wrapper, not on the node that carries the entrance. A node
  may switch from its entrance to an ambient animation only when the stage is in VISIBLE, and only with
  keyframes that start and end at its rest transform (`kfl`, `ksw`, `kbr`, `kpulse`).
- Ambient motion stops when the memory unmounts and pauses when the tab is hidden.

Which pieces move in each memory of the walkthrough:

| Memory       | A                                                | B                                        | C                                                    |
| ------------ | ------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------- |
| Cover, end   | sun breathes; star rotates                       | ink stamp breathes                       | rays rotate; seal breathes and glints                |
| Pop out      | sun breathes, star twinkles, sprig sways         | polaroid floats (8 s); one tape flutters | rays rotate; hanging piece sways                     |
| Second photo | inner layer breathes 6 s, outer 9 s reversed     | torn hole breathes 8 s; label sways 7 s  | stars twinkle, out of phase                          |
| Three photos | round photo floats 7 s; asymmetric one sways 9 s | ink stamp breathes                       | two photos drift 5 px (9 s and 11 s)                 |
| Postcard     | moon floats 8 s; snow                            | photo floats 8 s                         | moon floats 10 s; seal glint; postmark rotates; snow |
| Voice (idle) | play button pulses                               | play button pulses                       | play button pulses; rays; dust                       |
| Trivia       | sun breathes 6 s                                 | tape of even notes flutters 4.5 s        | one wax seal glints every 1.5 s (6 s cycle)          |

## 6. Voice notes

The visualisation is driven by three smoothed copies of one amplitude signal, written to the stage as
custom properties on every animation frame.

| Property | Meaning              | Update per frame                   |
| -------- | -------------------- | ---------------------------------- |
| `--a`    | fast: the syllable   | `a += (level − a) × 0.42`          |
| `--a2`   | medium: the word     | `a2 += (level − a2) × 0.14`        |
| `--a3`   | slow: the phrase     | `a3 += (level − a3) × 0.055`       |
| `--p`    | progress, 0 to 1     | `currentTime / duration`           |
| `--rot`  | accumulated rotation | `rot += a3 × 1.4 + 0.05` (degrees) |

`level` is the RMS of the time-domain data of an `AnalyserNode` (fft size 1024), multiplied by 4.5 and
clamped to 1. The prototype also has a simulated envelope with three profiles; production uses the real
signal only.

States: `st-idle` (still, only the play button pulses), `st-play`, `st-pause` (frozen, reactive layers at
55 % opacity), `st-end` (signal at 0, progress complete, replay icon).

Auto-advance on a voice note:

- There is no fixed wait. Entering the memory in auto mode starts playback.
- The single exit point is "playback ended": the `ended` event of the audio source, or the end of the
  simulation. It waits 0.9 s and then starts OFF, if auto mode is still on and the memory is still the
  current one.
- Pausing the audio leaves nothing armed, so auto-advance stays paused with it. Resuming continues to the
  same exit point.
- Manual navigation is always allowed: it clears the timers, stops the loop and resets the signal.

Clean-up when leaving the memory: cancel the animation frame, stop the buffer source or media element,
stop microphone tracks if any, set the three signals and progress to 0. Close the `AudioContext` on
unmount.

How each direction reads the signal:

| Direction | Layers                                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A         | Rays rotate with `--rot` and scale up to ×1.3 with `--a3`; green disc ×1.18 with `--a2`; red disc ×1.12 with `--a`; photo ×1.06 and 6 px up; stars 0.55–1.65                              |
| B         | 40 vertical ink strokes written left to right as the note plays, each as tall as its loudness (up to ±74 px); they stay written. Pending slots are 4 px ticks. The polaroid rotates 5°–8° |
| C         | Halo opacity 0.12–0.82 with `--a3`; rings ×1.22 and ×1.3; photo glow 8–54 px; constellation lines opacity 0.18–0.8; each star follows one signal                                          |

## 7. Trivia

| Event        | Shared behaviour                                                        | A                                                               | B                                                               | C                                                                   |
| ------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------- |
| Enter        | Question, then answers one by one                                       | tiles rise 60 px rotating 6°, 0.15 s apart                      | notes drop 160 px rotating −12°, 0.18 s apart                   | cards rise 20 px, 0.25 s apart                                      |
| Wrong answer | Answer becomes inactive; hint "Casi. Prueba otra vez." fades in (0.3 s) | tile tilts −8°, drops 16 px at 7°, 40 % opacity, struck (0.7 s) | round "NO" stamp, scale 2.2 → 1 in 0.35 s; text 50 % and struck | card rotates 18° on Y, scale 0.96, 35 %; wax seal expands and fades |
| Right answer | Other answers dim; 8 confetti pieces; success message after 0.6 s       | tile ×1.05 with a 48 px star; star confetti 1.8 s               | "SÍ" stamp; message is written; dot confetti 1.8 s              | card turns to gold foil with a running glint; star confetti 3.2 s   |

## 8. Surprises

Common to the four: the object enters with the phase system; the prize shows optional photo, headline,
detail and message with its four blocks 0.13 s apart; 8 confetti pieces for 1.9 s and then stillness; a
"Enséñame la sorpresa" link skips the interaction; "Ver otra vez" restarts through OFF.

| Mode          | Idle                                                                  | Interaction                                                        | Sequence                                                                                                                                                 | Prize arrives                                         |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Envelope      | floats (6.5 s); flap lifts 16° every 6 s; glint on the seal every 7 s | one tap; the seal sinks to 0.9 while pressed                       | seal pops off at 0 s → flap opens at 0.32 s (0.7 s) → letter rises at 0.98 s (0.9 s) → prize at 1.75 s                                                   | rises 120 px and unfolds from scaleY 0.3              |
| Gift box      | floats; lid peeks 7 px every 5 s; bow breathes (4 s)                  | three taps; each squashes the box (0.32 s)                         | 1: bow flies off, ribbons retract · 2: lid rattles (0.9 s loop) · 3: lid flies in an arc (0.8 s), body recoils (0.5 s), light grows · prize 0.75 s later | pops from inside, scale 0.5 → 1                       |
| Scratch card  | a sheen crosses the surface every 4.5 s                               | drag; soft brush of 28 px radius; flakes fall from the finger      | at 50 % uncovered the rest fades in 0.9 s                                                                                                                | already underneath; it only settles                   |
| Boarding pass | floats; plane flies the route (9 s); the stub tugs 9 px every 5 s     | drag the stub more than 90 px or tap it; otherwise it springs back | stub tears off (0.8 s) → at 0.52 s split-flap letters, 16 steps of 95 ms → stamp at +0.38 s → prize at +1.25 s                                           | folds down like a departures board (rotateX −82° → 0) |

Material per direction is in `DESIGN_SYSTEM.md`.

## 9. Reduced motion

With `prefers-reduced-motion: reduce`:

- Compositions appear assembled: every animation and transition duration is forced to 0.01 s and one
  iteration.
- Ambient animations, snow, dust, glints and parallax are removed.
- Multi-photo sequences show stacked instead of cycling.
- Navigation, voice playback, trivia and the four surprises keep working. The scratch card stays
  interactive.

## 10. Clean-up checklist

- Clear every timer on navigation, on art-direction change and on unmount.
- Cancel the voice animation frame; release audio nodes and microphone tracks.
- Remove `deviceorientation` and `visibilitychange` listeners on unmount.
- Unmount the previous memory before mounting the next; after 18 consecutive changes the prototype holds
  the same number of animations and nodes as at the start.
