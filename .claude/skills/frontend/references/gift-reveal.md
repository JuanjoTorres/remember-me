# The surprise (`gift-reveal`)

Read this before touching what happens at the last card of a gift: the four surprises, the prize, the
scratch surface, the confetti.

## Files

| File                                                    | Role                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| `apps/web/src/features/gift-reveal/StageSurprise.tsx`   | The surprise on the stage: the four kinds, the prize, the gestures          |
| `apps/web/src/features/gift-reveal/surprise-machine.ts` | Steps, timings, classes, the split-flap word, the scratched share; no React |

`StageSurprise` is rendered by `StageExperience` on the `reveal` memory. The look comes from the ported
stylesheet `apps/web/src/features/art-directions/shared/surprises.css` and from the kit of the gift's
direction (`surprise` in `apps/web/src/features/art-directions/kit.ts`): the backdrop, the frame of the
prize photo, the surface to scratch, the heading of the boarding pass, what the letter says.

## The four kinds (`SURPRISE_KIND`)

| Template       | Kind   | Gesture                                                                               |
| -------------- | ------ | ------------------------------------------------------------------------------------- |
| `BASIC`        | `env`  | One tap on the envelope: the seal, the flap, the letter, then the prize               |
| `GIFT_BOX`     | `box`  | Three taps, each one answered                                                         |
| `SCRATCH_CARD` | `scr`  | Rub the surface; at `SCRATCH_DONE_PERCENT` the rest gives way                         |
| `TICKET`       | `pass` | Drag the stub past `STUB_TEAR_DISTANCE`, or tap it; the letters flip and spell a word |

- The state is `SurpriseState` (`step`, `done`, `tick`, `percent`) and reaches the stylesheets as classes
  of the stage (`surpriseClasses`: `xm-box s1 s2 done tk nf`).
- Timings are `SURPRISE_TIMINGS`, from the design's `Sorpresas` board. Timers are cleared on unmount.
- The link under the surprise opens it at once for whoever cannot or does not want to make the gesture,
  and wraps it again once open. Every drag has a tap alternative.
- The split-flap spells the last word of the headline when it has 3 to 8 letters (`flapWord`), in the
  capitals of the gift's language; otherwise a generic word.
- The scratch surface is a canvas the kit paints; a mask records what was rubbed and
  `scratchedPercent` measures it every tenth stroke. It keeps `data-testid="scratch-surface"`.
- The prize (`.xp`) is in the page from the start, hidden; a `role="status"` paragraph says it to screen
  readers when it comes out. It is fitted to its place like every text of the creator, also inside the
  fixed card under the scratch surface (`data-kd-fit-box`), so nothing of it shows before scratching.
- Confetti is the eight CSS pieces of the design (`.xcf`), not `canvas-confetti`.
- A stray tap on the stage does not leave an unopened surprise; that rule is in `StageExperience`.

## Watermark

A free gift (`gift.watermark`) ends with a link to the home page on the closing screen, after the
surprise, with `data-testid="watermark"`. It is rendered by `StageExperience` and placed by the kit.

## Decisions

- 2026-12-02: the reveal templates that existed before the Design System (`Reveal`, the four template
  components, `RevealContent`, `scratch.ts`) were removed with the rest of the previous experience.

## Change checklist

- A timing, a step or a class: `surprise-machine.ts` with
  `apps/web/src/features/gift-reveal/surprise-machine.test.ts`.
- The gestures and the fit of the prize can only be seen in a browser: `apps/web/e2e/stage.spec.ts`
  (scratching, the stub, the longest prize) and `apps/web/e2e/premium-flow.spec.ts` (scratching by touch).
- A new reveal template: `RevealTemplateSchema` and the plan rules in `packages/shared-types`, a kind in
  `SURPRISE_KIND`, its markup in `StageSurprise.tsx`, its rules in a hand-written stylesheet, the editor's
  picker (`.claude/skills/frontend/references/gift-creator.md`).
- A text: `SurpriseLabels` in `StageSurprise.tsx`, `buildExperienceLabels`, both message files.
