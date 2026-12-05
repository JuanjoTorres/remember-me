# Recipient Design System: technical record (2026-12-01 to 2026-12-02)

What was built for the redesign of the recipient experience, how each part was verified, and what
nobody has checked. The plan and the decisions are in
`.claude/skills/frontend/references/design-system.md`; this file is the evidence. It is updated when a
phase is merged.

Every code change below was reviewed by a fresh `reviewer` agent that ran the whole `pnpm verify`
(format, docs, lint, typecheck, build, every unit and integration test three times, the browser flows),
and `pnpm verify:infra` where the change reached the Docker images (`CLAUDE.md`, section 7).

## Pull requests

| PR  | What                                                           | Last code commit | State on 2026-12-02 |
| --- | -------------------------------------------------------------- | ---------------- | ------------------- |
| #8  | Phases 0 and 1: design, contract, foundations, API measurement | `70403c7`        | Merged, deployed    |
| #9  | Measurement hardening: worker thread, repair job, retries      | `12bebbe`        | Merged, deployed    |
| #10 | Phase 2: Papel Recortado on the stage                          | `00a746f`        | Open, CI green      |
| #11 | What the review of phase 2 left open                           | `1cbea8a`        | Open, CI green      |

## Phases 0 and 1 (#8)

- Built: the design documents and the living plan; `artDirection` on the gift (`WINTER_NOTEBOOK` free,
  the other two paid), `imageMeta` and `voiceCurve` on card payloads; the `art-directions` feature with
  tokens and stylesheets ported by program; the phase machine, the composition picker, the three-band
  scaling and `Stage`; and the measurement of uploaded files in the API, in the background (faces with
  YuNet, voice curve with ffmpeg). Face detection was removed on 2026-12-03: only the size of a photo is
  kept, from its upload.
- Reviews: three. The last, on `70403c7`: **pass**.
  - `pnpm verify`: tests 3 times, identical: shared-types 27, web 212, api 216. Browser flows 3 of 3.
  - `pnpm verify:infra`: three images built, stack started, smoke test passed with a recording and a
    portrait measured inside the API image.
- Face detector: YuNet found every face in five sample photos of the owner (5, 1, 1, 2 and 1 faces; a dog
  not counted) at about 60 ms a photo; UltraFace missed the far one. The photos are not in the
  repository.
- arm64: the API image was built under emulation on the development machine; ffmpeg and the detector
  gave the right result inside it.
- After merging: CI of `main` and the deploy workflow green on `630e808`; `scripts/smoke.sh` passed
  against staging (an arm64 host), measurement included.

## Measurement hardening (#9)

- Built: face detection in a worker thread that is let go when idle; a repair job every ten minutes for
  files left unmeasured; six spaced attempts per file; partial measurements stored and completed later;
  stale stored measurements measured again; `SMOKE_FACES=off` for hosts without face detection. All of
  it about photos (the worker, partial measurements, `SMOKE_FACES`) went with face detection on
  2026-12-03; the queue, the attempts and the repair job remain for voice notes.
- Reviews: three. The first found a race (a photo arriving while the previous thread ended) and the
  second a committed migration that had been edited; both fixed. The third, on `12bebbe`: **pass**.
  - `pnpm verify`: tests 3 times, identical: shared-types 27, web 212, api 230. Browser flows 3 of 3.
  - `pnpm verify:infra`: passed, the face found by the worker inside the API image.
- Unexplained: in one of five test runs of the first review, the five redis tests of
  `apps/api/test/event-bus.test.ts` timed out because the port Docker published for their container
  refused connections while the container ran. The change does not touch that file; it did not
  reproduce in eleven later runs; the cause was not established. A check added to that file makes it
  fail at once, with a message, if it happens again.
- After merging: CI of `main` and the deploy workflow green on `20d897c`; the smoke test passed against
  staging. Not seen: the repair job running on the server (no access to its logs).

## Phase 2: Papel Recortado (#10 and #11)

- Built: a gift whose `artDirection` is `PAPER_CUT` is shown on the stage: cover, arch, paper layers
  and postcard, the "paper sun" voice note, trivia tiles, the four surprises and a closing screen, with
  the prototype's markup and its ported stylesheets. Navigation by tap only (owner decision,
  2026-12-02). The other two directions keep the current experience.
- Reviews of #10: two, both **pass**; the second on `00a746f`.
  - `pnpm verify`: tests 3 times, identical: shared-types 27, web 234, api 230. Browser flows 6 of 6.
  - By hand on the build: the direction is one script chunk (about 10 KB gzip), one stylesheet chunk
    (about 15 KB gzip) and three fonts; the stylesheets reach the page in the prototype's order; the
    kit's markup matches the prototype class by class.
- Reviews of #11: two. The first asked for changes (the voice test also passed against the old code);
  the second, on `1cbea8a`: **pass**.
  - `pnpm verify`: tests 3 times, identical: shared-types 27, web 238, api 230. Browser flows 8 of 8.
  - The reviewer put the old voice hook back and confirmed the test fails without the fix.
- Seen in a real browser by the author, from screenshots: every memory at 390 × 844; the four surprises
  from wrapped to prize; a 375 × 667 phone; a tablet; reduced motion. No screenshot is stored or
  compared by a test.
- CI: both pull requests green (`verify` and `e2e`).

## Phase 3: Cuaderno de Invierno

- Built: the free, default direction on the stage (tag cover, polaroid, torn window, handwritten
  postcard, "ink strokes" voice, sticky-note trivia, the four surprises, closing screen). From here on
  every gift made in the editor is shown with the new design.
- The recipient parts of the two existing browser flows were rewritten for the stage; the unit tests of
  the old experience now run through `MIDNIGHT_POST`.
- Reviews: the first two asked for changes, all fixed. The first: a long handwritten postcard wrote
  its signature before its greeting and lingered on leaving, and a rewritten browser assertion was
  weaker than the one it replaced. The second: the line breaks a creator types were no longer shown
  (a regression for every default gift), emoji of several code points were split, and long names ran
  out of the cover. The third: a text-only card of sixteen short lines was written off the postcard;
  texts are now measured in the browser and shrunk to fit instead of estimated. The fourth and the
  fifth: the same for a poem under a photo on a short phone and for a trivia and a prize filled to the
  lengths the contract allows; the fit now covers every text a creator writes, in both directions. The sixth: that last change had
  made every voice caption unreadable on a short phone, and texts that wrap were shrunk more than
  needed; the fit now tries each scale and measures it. The seventh: the longest prize overflowed the
  fixed card under the scratch surface and could be read in part before scratching; fixed. The owner
  then agreed to limit texts in the editor where that is what keeps them readable (not built yet). The
  eighth: that fix guessed which boxes have a fixed height and so shrank the message of every solved
  trivia in this direction; the box now says so itself.
- The ninth review, on `eaa6a01`, the last code commit: `pnpm verify` green (tests 3 times, identical:
  shared-types 27, web 262, api 230; browser flows 18 of 18) and `pnpm verify:infra` green. Verdict
  "changes needed" for one finding: a voice caption over about 50 characters is shrunk to 7.5 to 9.6
  real pixels on a short screen. It was not fixed in code: the owner had decided the same day that
  texts are to be limited in the editor where fitting is not enough, so the caption joined that list
  and the known limits (a Markdown-only change, not reviewed again). The reviewer found the rewritten
  browser flows not weakened and the documented figures true. The verdict of the
  last review and the CI result are recorded when they exist.

- Owner's decision after the ninth review (2026-12-02): what it and the earlier reviews left open is
  technical debt, listed in the reference under "Technical debt", and the work goes on with phase 4.

## Phase 4: Correo de Medianoche

- Built: the third direction on the stage (seal cover, arch among rays, iris, midnight postcard,
  "constellation" voice, wax-seal trivia, the four surprises, closing screen).
- Removed: the experience that existed before the Design System, which no direction used any more,
  with its tests and four messages. Framer Motion and `canvas-confetti` left the recipient path.
- Review, on `fc3a697`, the last code commit: `pnpm verify` green (tests 3 times, identical:
  shared-types 27, web 257, api 230; browser flows 21 of 21) and `pnpm verify:infra` green. The reviewer
  checked by hand that neither Framer Motion nor `canvas-confetti` is in any chunk of the gift page, and
  the kit's markup against the prototype, class by class. It found no functional defect and no
  regression, and judged the deleted tests legitimate (each tested only removed code). Verdict "changes
  needed" for one thing: sentences of the reference that the change had made false. They were corrected
  in a Markdown-only commit, not reviewed again; its other findings joined the technical debt.

## Not checked by anyone

- Real devices: audio on iOS Safari, scratching and dragging with a finger, safe areas.
- A real screen reader.
- Pixel fidelity with the prototype: markup, stylesheets and their order were compared, not pixels.
- The new events under the redis driver, and two API instances.
- The 30-second limit of a detection, the release of the detector thread by its idle timer, and the
  repair job firing on its schedule.

## Waiting for the owner

- Confirm what the design left open and phase 2 decided: a card without a photo is the postcard without
  its stamp; the split-flap spells the last word of the headline; the Christmas copy became neutral;
  the arch shows the whole photo; a gift of long messages repeats the postcard on every card.
- Whether the privacy text should say that faces are located in the photos.
- Whether the ffmpeg binary downloaded from GitHub at install time is acceptable, or ffmpeg should come
  from the packages of the image.
- Whether the unexplained redis test failure is accepted as it is.
