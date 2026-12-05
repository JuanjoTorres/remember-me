# Media and QR modules

Read this before changing uploads, media processing, object storage, or QR code generation.

## Media: files

| File                                                      | Role                                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `apps/api/src/modules/media/media.controller.ts`          | Two upload routes, grant guard, per-route size limit                                   |
| `apps/api/src/modules/media/media.service.ts`             | `upload`, `deleteAllOf`, the `gift.deleted` subscription                               |
| `apps/api/src/modules/media/media-processing.ts`          | `processImage` (also gives the size of the stored image), `processAudio`, the sniffers |
| `apps/api/src/modules/media/object-storage.ts`            | `ObjectStorage` abstraction (`get`, `put`, `delete`)                                   |
| `apps/api/src/modules/media/media-measurement.service.ts` | The background queue that measures recordings, and the answer to `gift.media-used`     |
| `apps/api/src/modules/media/voice-curve.ts`               | `measureVoice`: ffmpeg decodes a recording, then levels and encoding                   |
| `apps/api/src/modules/media/media-measurement.cron.ts`    | Every ten minutes: `repair`                                                            |
| `apps/api/src/modules/media/s3-object-storage.ts`         | The only implementation: S3 API (Cloudflare R2, S3Mock locally)                        |
| `apps/api/src/modules/media/media.module.ts`              | Binds `ObjectStorage` to `S3ObjectStorage`                                             |

## Upload flow (`MediaService.upload`)

1. `GiftGrantGuard` runs before the body is read. The gift id and plan come from the grant claims; the
   module never reads the `gifts` tables.
2. The file interceptor accepts one file in field `file`, kept in memory, and enforces
   `MEDIA_LIMITS.imageMaxBytes` or `MEDIA_LIMITS.audioMaxBytes` (shared with the web so it can check before
   sending). Over the limit is `PAYLOAD_TOO_LARGE`; no file is `VALIDATION_ERROR`.
3. Audio of a published gift (the grant's `published` claim) needs a plan whose `cardTypes` include
   `AUDIO_NOTE`, read from `PLAN_CAPABILITIES`; otherwise `PREMIUM_REQUIRED` with capability
   `AUDIO_UPLOAD`. A draft may upload audio on any plan: the plan is settled when the gift is published.
   Images are allowed on every plan.
4. Processing (below). Failure is `UNSUPPORTED_MEDIA`.
5. A `media_assets` row is reserved inside a transaction that holds a per-gift advisory lock and checks
   the ceiling `MAX_ASSETS_PER_GIFT` (`CONFLICT` when reached). Parallel uploads cannot pass it. A photo's
   row is created with its measurement already final: the size the encoder gave in step 4.
6. The object is written to storage. If that fails the row is deleted and the error propagates, so no row
   exists without an object.
7. A recording is handed to `MediaMeasurementService.schedule` with its bytes. Nothing waits for it.
   A photo is not: there is nothing left to measure in it.
8. The response URL is `MEDIA_PUBLIC_URL` plus the storage key.

## Measurement (owner decisions, 2026-12-01 and 2026-12-03)

What a file tells the recipient page reaches the cards through events. An upload and a card save never
wait for a measurement and never fail because of it.

- **Photos.** Only their size: the width and height of the stored WebP, given by sharp when
  `processImage` encodes it, checked against `ImageMetaSchema` and stored in
  `media_assets.measurement` when the row is created (a size outside the contract leaves the photo
  without one; the upload does not fail). Final from the start: a photo is never queued, read back or measured again. Faces are not looked for (owner
  decision, 2026-12-03: the detector was too slow); the web makes each photo frame take the photo's
  proportion instead. A measurement stored before that with a `subject` still fits the contract: the
  field is dropped when it is read. A photo uploaded before sizes were stored on upload, whose row has
  no measurement, stays without one.
- **Recordings: the queue.** One file at a time, in memory, in the process that received the upload
  (`MediaMeasurementService`). At most `MAX_WAITING` files wait (each holds its bytes); one more is not
  queued. On shutdown the file being measured is finished and those waiting are dropped. `idle()`
  resolves when it is empty (tests use it). `schedule` refuses a photo.
- **Result.** Stored in `media_assets.measurement` and announced with `media.measured`. A recording that
  cannot be decoded is stored with both fields `null`, announced to nobody and not tried again. A
  failure that is not about the file (storage, database, a failing subscriber, ffmpeg missing or stopped
  for taking too long: `decoderFailed`) is logged and leaves the measurement empty. What is stored is
  first checked against the contract.
- **Attempts.** A recording is unfinished while it has no measurement and attempts left (`unfinished`).
  Each attempt first raises `measurement_attempts`, with a write that only one instance wins, and sets
  `measurement_retry_at` with `retryAt`: `RETRY_BASE_MS` after the first failure, doubling each time.
  Nothing measures the file before that moment. After `MAX_ATTEMPTS` (about five hours in all) it is
  given up.
- **Asked by a gift.** `gift.media-used` (a card was saved with files that have nothing measured) is
  answered by `answer`: a measured file (every photo uploaded since sizes are stored on upload) is
  announced again; an unmeasured recording is read from storage and measured, if its next attempt is
  due. Only files of the gift that asks are answered. A stored measurement of a recording that no
  longer fits the contract is forgotten and measured again, never republished; one of a photo is left
  as it is.
- **Repair.** `MediaMeasurementCron` (`apps/api/src/modules/media/media-measurement.cron.ts`) runs
  `repair` every ten minutes unless `SCHEDULED_JOBS=off`: it queues the oldest unfinished recordings
  that are due and older than `REPAIR_AFTER_MS`, and returns how many it queued. This is what reaches a
  card saved while the queue was full, during a restart or while ffmpeg was failing, without anyone
  saving it again, also in a published or locked gift. Safe on several instances: at worst a file is
  measured twice.
- **Voice.** `voiceCurve`: `measureVoice` writes the recording to a temporary file and runs the ffmpeg
  binary of the `ffmpeg-static` package, with the container fixed by the stored extension, the first
  sound track only, mono at 8 kHz, at most `VOICE_MEASURE_MAX_SECONDS`, and a time limit after which it
  is killed. `ffmpeg-static` downloads its binary when installed, which is why it is allowed to run its
  install script in `pnpm-workspace.yaml`; the same binary runs in tests, in CI and in the image.
- Not measured: the reveal photo.

## Processing

- Images (`processImage`): the format is detected by sharp from the content, not from the name or declared
  type. Accepted inputs are in `ACCEPTED_IMAGE_FORMATS`. `MAX_INPUT_PIXELS` guards against decompression
  bombs. The image is rotated upright, resized to fit `MEDIA_LIMITS.imageMaxEdge` without enlarging, and
  always re-encoded as WebP. Metadata (EXIF, location) is dropped by the re-encode.
- Audio (`processAudio`): stored unchanged. Accepted by content only: MP3 needs an optional ID3v2 tag
  followed by two consecutive valid MPEG Layer III frames (`isMp3`); M4A needs an ISO media file with a
  sound track and no video track, and not one of `NON_AUDIO_BRANDS` (`isAudioOnlyMp4`).

## Storage

- Key layout: "gifts/", the gift id, a random UUID, and the extension from processing (webp, mp3 or m4a).
  This layout is a contract with the gifts module: `MediaUrlPolicy` in
  `apps/api/src/modules/gifts/media-url-policy.ts` accepts a URL by its prefix and extension. Changing the
  layout or adding an extension means changing both sides.
- `S3ObjectStorage` builds its client from `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, the two key variables
  and `S3_FORCE_PATH_STYLE`. Optional checksums are disabled because R2 does not implement them. Objects
  are written with an immutable, long-lived cache header: names are unique and never rewritten.
- The bucket must be publicly readable under `MEDIA_PUBLIC_URL`; the API never serves or signs media.
- `media_assets` tracks every stored object (`storageKey` unique, `giftId` indexed, no relation to
  `gifts`).

## Storage ceiling

`MAX_ASSETS_PER_GIFT` counts rows of the gift, and rows are only removed when the whole gift is deleted.
Replacing a photo or deleting a card does not free a slot or delete the object.

## Cleanup on gift deletion

`MediaService` subscribes to `gift.deleted` as subscriber "media" and runs `deleteAllOf`: for each asset,
delete the object, then the row. It is idempotent and resumable: a failure half-way leaves the remaining
rows for the next delivery. With the memory driver the failure reaches `GiftsService.remove`, which then
keeps the gift (see `.claude/skills/backend/references/gifts.md`).

## QR

| File                                       | Role                                   |
| ------------------------------------------ | -------------------------------------- |
| `apps/api/src/modules/qr/qr.controller.ts` | `GET /qr`, grant guard, `format` query |
| `apps/api/src/modules/qr/qr.service.ts`    | `targetUrl`, `render`                  |

- Stateless: everything comes from the grant claims (`slug`, `plan`, `published`) and `WEB_ORIGIN`.
- The code encodes `WEB_ORIGIN` + "/" + slug (`QrService.targetUrl`); the slug is the path of the link.
  The file name replaces the slashes of a custom link with hyphens. The same URL is built
  independently by `publicUrlOf` in `apps/api/src/modules/gifts/gift.mapper.ts`; keep them equal.
- An unpublished gift gets `CONFLICT`: the link is only final after publication.
- Formats per plan come from `checkQrFormat` (`qrFormats` in `PLAN_CAPABILITIES`); a format the plan lacks
  is `PREMIUM_REQUIRED` with `QR_FORMAT`. PNG width is the plan's `qrPngSize`. SVG has no size.
- Error correction level and margin are the `options` constant in `render`.
- The response is a file download, never cached (`private, no-store`), because a grant can go stale.
- A QR downloaded before a custom link was applied still works: the old slug becomes an alias.

### Known limits

- A tool that fails for longer than the attempts last (about five hours) costs the files uploaded
  meanwhile: they stay unmeasured, or with their size only, until `measurement_attempts` is reset by
  hand.
- The repair takes at most `MAX_WAITING` files per run and instance, oldest first: about 48 an hour.
  After the first deploy it works through every file uploaded before measuring existed, and after an
  outage through everything left unfinished; files due again go before newer ones never tried.
- A stored measurement that no longer fits the contract is only measured again when a card that uses
  the file is saved; the repair does not look for them, so a card of a locked gift keeps the old one.
- Not covered by a test: two instances claiming the same file.
- On shutdown the recording in progress is awaited, which can take up to the time limit of ffmpeg.
- A photo uploaded before sizes were stored on upload and never measured keeps no size: its frame takes
  the design's portrait shape. Only staging has such photos.
- No test sees the repair fire on its schedule (the cron class is tested by hand), nor the refused
  upload of `scripts/smoke.sh`. Look for "Unmeasured files queued again" in the logs of a deploy.
- The repair tests give up every other unfinished file of the shared test database to keep their own
  in reach; a later test must not rely on a file an earlier one left unfinished.
- The repair query has no index of its own; it reads `media_assets` every ten minutes on every
  instance. Fine at today's size.
- The ffmpeg binary is GPL and is downloaded from GitHub when dependencies are installed, with no
  checksum in the lockfile (owner's decision pending: keep it, or install ffmpeg from the packages of
  the image).
- The new events were only exercised with the memory driver.

## Decisions

- 2026-12-03: faces are no longer looked for in photos: the detector was too slow. It was removed
  whole (YuNet, `onnxruntime-web`, the worker thread, `MEDIA_FACE_DETECTION`), and with it the
  background work on photos: a photo gets its size on upload and nothing else. The recipient page makes
  each photo frame follow the photo instead (`.claude/skills/frontend/references/design-system.md`).

- 2026-12-02: before anything depends on the measurements, the detector moved to a worker thread, a
  repair job measures what was left behind, and attempts are limited (the owner chose to harden first).

- 2026-12-01: files are measured by the API in the background, not by the editor; faces were looked for
  with YuNet after it proved itself on the owner's sample photos (until 2026-12-03). See "Measurement".

## Change checklist

- Measurement: the pure parts have unit tests next to them (`voice-curve.test.ts` in
  `apps/api/src/modules/media`); the flow is in the "measurement" block of
  `apps/api/test/media-qr.test.ts`, with the files of `apps/api/test/fixtures` (never a photo or a
  recording of a real person: the repository is public). `scripts/smoke.sh` proves it inside the image.
- Limits: `MEDIA_LIMITS` in `packages/shared-types/src/media.ts` (the web reads them too);
  `MAX_ASSETS_PER_GIFT` in `apps/api/src/modules/media/media.service.ts`.
- New accepted format or extension: `apps/api/src/modules/media/media-processing.ts` and
  `apps/api/src/modules/gifts/media-url-policy.ts`, with tests on both sides.
- New storage backend: a class extending `ObjectStorage`, bound in
  `apps/api/src/modules/media/media.module.ts`.
- QR formats or sizes: `PLAN_CAPABILITIES` and `QrFormatSchema` in `packages/shared-types/src/plans.ts`,
  then `apps/api/src/modules/qr/qr.service.ts`.
- Tests: `apps/api/test/media-qr.test.ts` (uploads against a real S3 API, the ceiling under parallel
  uploads, deletion, QR decoding).
- Update this file, and `.claude/skills/backend/references/endpoints.md` if a route or error changed.
