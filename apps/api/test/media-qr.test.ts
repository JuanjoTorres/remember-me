import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import {
  type GiftEditorView,
  GiftEditorViewSchema,
  MEDIA_LIMITS,
  MediaUploadResponseSchema,
} from '@remember-me/shared-types';
import jsqrModule from 'jsqr';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  MAX_ATTEMPTS,
  MAX_WAITING,
  MediaMeasurementService,
  REPAIR_AFTER_MS,
  RETRY_BASE_MS,
  retryAt,
} from '../src/modules/media/media-measurement.service.js';
import { MAX_ASSETS_PER_GIFT } from '../src/modules/media/media.service.js';
import { ObjectStorage } from '../src/modules/media/object-storage.js';
import {
  GiftMediaUsedEvent,
  MediaMeasuredEvent,
  type MediaMeasuredPayload,
  PaymentSucceededEvent,
} from '../src/shared/events/contracts.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { EventBus } from '../src/shared/events/event-bus.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { createTestApp } from './create-test-app.js';
import { createGift, customLinkOf, editor, freeName, makePremium, photoCard } from './helpers.js';

// jsqr is CommonJS with a `default` export; its typings and Node's ESM interop disagree.
const jsQR = ((jsqrModule as unknown as { default?: typeof jsqrModule }).default ??
  jsqrModule) as unknown as typeof import('jsqr').default;

/** Two consecutive 128 kbps / 44.1 kHz MPEG-1 Layer III frames (417 bytes each), silent. */
const MP3_FRAMES = Buffer.concat(
  [0, 1].map(() => Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(413)])),
);
const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, 0]), MP3_FRAMES]);

function box(type: string, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length + 8);
  return Buffer.concat([size, Buffer.from(type, 'latin1'), body]);
}

/** Minimal ISO media file with one track of the given handler type. */
function mp4(brand: string, handler: 'soun' | 'vide'): Buffer {
  const hdlr = box('hdlr', Buffer.alloc(8), Buffer.from(handler), Buffer.alloc(12));
  return Buffer.concat([
    box('ftyp', Buffer.from(brand), Buffer.alloc(4), Buffer.from('isom')),
    box('moov', box('trak', box('mdia', hdlr))),
  ]);
}
const M4A = mp4('M4A ', 'soun');

function jpeg(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#e8553d' } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'secret-location-metadata' } })
    .toBuffer();
}

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

describe('media and qr', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const upload = (grant: string, kind: 'images' | 'audio', file: Buffer, name = 'file.bin') =>
    http()
      .post(`/media/${kind}`)
      .set('Authorization', `Bearer ${grant}`)
      .attach('file', file, name);

  /** A gift plus a client that always sends a fresh grant. */
  async function setup(options: { premium?: boolean; published?: boolean } = {}) {
    const { gift, editToken } = await createGift(app);
    const client = editor(app, gift.id, editToken);
    if (options.premium) await makePremium(app, gift.id);
    if (options.published) {
      await client.addCard(photoCard()).expect(201);
      await client.update({ recipientName: 'Sarah', reveal: { headline: 'Lisbon' } }).expect(200);
      await client.publish().expect(200);
    }
    const view = (await client.get().expect(200)).body as GiftEditorView;
    return { client, gift: view, grant: view.grant };
  }

  describe('image upload', () => {
    it('stores a JPEG as a resized WebP without metadata and serves it publicly', async () => {
      const { gift, grant, client } = await setup();
      const response = await upload(grant, 'images', await jpeg(3000, 2000), 'photo.jpg').expect(
        201,
      );
      const uploaded = MediaUploadResponseSchema.parse(response.body);
      expect(uploaded).toMatchObject({ kind: 'IMAGE', contentType: 'image/webp' });
      expect(uploaded.url).toMatch(new RegExp(`/gifts/${gift.id}/[0-9a-f-]+\\.webp$`));

      const stored = await fetch(uploaded.url);
      expect(stored.status).toBe(200);
      const body = Buffer.from(await stored.arrayBuffer());
      const metadata = await sharp(body).metadata();
      expect(metadata).toMatchObject({
        format: 'webp',
        width: MEDIA_LIMITS.imageMaxEdge,
        height: 1067,
      });
      expect(metadata.exif).toBeUndefined();
      expect(body.includes('secret-location-metadata')).toBe(false);

      // The returned URL is accepted by the gifts module for a card of the same gift.
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: uploaded.url } }).expect(201);
    });

    it('does not enlarge small images', async () => {
      const { grant } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(400, 300)).expect(201)).body;
      const metadata = await sharp(Buffer.from(await (await fetch(url)).arrayBuffer())).metadata();
      expect(metadata).toMatchObject({ width: 400, height: 300 });
    });

    it('rejects files that are not images, whatever their name', async () => {
      const { grant } = await setup();
      const response = await upload(
        grant,
        'images',
        Buffer.from('<svg onload=alert(1)>'),
        'photo.jpg',
      ).expect(415);
      expect(response.body.code).toBe('UNSUPPORTED_MEDIA');
      await upload(grant, 'images', MP3, 'photo.png').expect(415);
    });

    it('rejects an oversized upload', async () => {
      const { grant } = await setup();
      const response = await upload(
        grant,
        'images',
        Buffer.alloc(MEDIA_LIMITS.imageMaxBytes + 1),
      ).expect(413);
      expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('requires a file and a valid grant', async () => {
      const { grant } = await setup();
      await http().post('/media/images').set('Authorization', `Bearer ${grant}`).expect(400);
      await http()
        .post('/media/images')
        .attach('file', await jpeg(10, 10), 'a.jpg')
        .expect(401);
      await upload(`${grant}x`, 'images', await jpeg(10, 10)).expect(401);
    });
  });

  describe('audio upload', () => {
    it('lets a draft record a voice note before anything is paid', async () => {
      const { grant, client } = await setup();
      const uploaded = (await upload(grant, 'audio', M4A, 'voice.m4a').expect(201)).body;
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: uploaded.url } }).expect(201);
    });

    it('asks a published free gift for premium', async () => {
      const { grant } = await setup({ published: true });
      const response = await upload(grant, 'audio', M4A, 'voice.m4a').expect(402);
      expect(response.body).toMatchObject({
        code: 'PREMIUM_REQUIRED',
        details: { capability: 'AUDIO_UPLOAD' },
      });
    });

    it('stores M4A and MP3 for a premium gift', async () => {
      const { grant, client } = await setup({ premium: true });
      const m4a = (await upload(grant, 'audio', M4A, 'voice.m4a').expect(201)).body;
      const mp3 = (await upload(grant, 'audio', MP3, 'voice.mp3').expect(201)).body;
      expect(m4a).toMatchObject({ kind: 'AUDIO', contentType: 'audio/mp4' });
      expect(m4a.url).toMatch(/\.m4a$/);
      expect(mp3).toMatchObject({ contentType: 'audio/mpeg' });
      expect(Buffer.from(await (await fetch(mp3.url)).arrayBuffer()).equals(MP3)).toBe(true);
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: m4a.url } }).expect(201);
    });

    it('rejects other content even when it is named like audio', async () => {
      const { grant } = await setup({ premium: true });
      const rejected: [string, Buffer][] = [
        ['a WAV file', Buffer.from('RIFF....WAVEfmt ')],
        [
          'an ID3 tag with no audio after it',
          Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200)]),
        ],
        [
          'text with a UTF-16 byte order mark',
          Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.alloc(900)]),
        ],
        [
          'a single stray frame header',
          Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(900)]),
        ],
        ['an MP4 video', mp4('mp42', 'vide')],
        ['a HEIC image', mp4('heic', 'soun')],
        ['an MP4 without tracks', box('ftyp', Buffer.from('M4A '), Buffer.alloc(8))],
      ];
      for (const [what, file] of rejected) {
        const response = await upload(grant, 'audio', file, 'voice.mp3');
        expect(response.status, what).toBe(415);
      }
      // A bare MP3 stream without an ID3 tag is fine.
      await upload(grant, 'audio', MP3_FRAMES, 'voice.mp3').expect(201);
    });
  });

  describe('measurement', () => {
    const measuring = () => app.get(MediaMeasurementService);
    const payloadsOf = async (client: Awaited<ReturnType<typeof setup>>['client']) =>
      GiftEditorViewSchema.parse((await client.get().expect(200)).body).cards.map(
        (card) => card.payload,
      );
    const keyOf = (url: string) => url.slice(url.indexOf('gifts/'));
    const storedMeasurement = async (url: string) =>
      (
        await app
          .get(PrismaService)
          .mediaAsset.findFirstOrThrow({ where: { storageKey: keyOf(url) } })
      ).measurement;

    it('measures a photo after the upload and gives it to the card saved later', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', fixture('portrait.jpg')).expect(201)).body;
      await measuring().idle();
      const saved = await client
        .addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } })
        .expect(201);
      // Known by the time the card is answered: the editor's preview already has it.
      expect(saved.body.cards[0].payload.imageMeta).toMatchObject({
        width: 330,
        height: 492,
        subject: { faces: 1, shot: 'medium' },
      });
      const { focusX, focusY } = saved.body.cards[0].payload.imageMeta.subject;
      expect(focusX).toBeGreaterThan(0.3);
      expect(focusX).toBeLessThan(0.7);
      expect(focusY).toBeLessThan(0.45);
    });

    it('finds no face where there is none', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(900, 600)).expect(201)).body;
      await measuring().idle();
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      expect((await payloadsOf(client))[0]).toMatchObject({
        imageMeta: { width: 900, height: 600, subject: { faces: 0, shot: 'none' } },
      });
    });

    it('measures the voice of M4A and MP3 recordings', async () => {
      const { grant, client } = await setup();
      for (const name of ['voice.m4a', 'voice.mp3']) {
        const { url } = (await upload(grant, 'audio', fixture(name), name).expect(201)).body;
        await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: url } }).expect(201);
      }
      await measuring().idle();
      for (const payload of await payloadsOf(client)) {
        const { voiceCurve } = payload as { voiceCurve: { rate: number; levels: string } };
        expect(voiceCurve.rate).toBe(20);
        // Two seconds: one of silence, one of a steady tone. Encoders pad a little.
        expect(voiceCurve.levels.length).toBeGreaterThanOrEqual(40);
        expect(voiceCurve.levels.length).toBeLessThanOrEqual(44);
        expect(voiceCurve.levels.slice(0, 18)).toMatch(/^0+$/);
        expect(voiceCurve.levels.slice(24, 38)).toMatch(/^z+$/);
      }
    });

    /**
     * Holds the queue on a first file of the gift until the returned function is called, so that
     * what a test does meanwhile certainly happens before anything else is measured.
     */
    async function holdQueue(grant: string, giftId: string) {
      const storage = app.get(ObjectStorage);
      const original = storage.get.bind(storage);
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      const read = vi.spyOn(storage, 'get').mockImplementation(async (key) => {
        await held;
        return original(key);
      });
      const url = (await upload(grant, 'images', await jpeg(64, 48)).expect(201)).body
        .url as string;
      await measuring().idle();
      const storageKey = keyOf(url);
      await app.get(PrismaService).mediaAsset.updateMany({
        where: { storageKey },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0 },
      });
      measuring().schedule({ giftId, kind: 'IMAGE', storageKey });
      return {
        url,
        release: async () => {
          release();
          await measuring().idle();
          read.mockRestore();
        },
      };
    }

    it('reaches a card that was saved before the measurement finished', async () => {
      const { grant, gift, client } = await setup();
      const queue = await holdQueue(grant, gift.id);
      const { url } = (await upload(grant, 'audio', fixture('voice.m4a')).expect(201)).body;
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: url } }).expect(201);
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: url } }).expect(201);
      // Both cards are saved and nothing has been measured yet.
      expect(await storedMeasurement(url)).toBeNull();
      for (const payload of await payloadsOf(client)) {
        expect(payload).toMatchObject({ voiceCurve: null });
      }
      await queue.release();
      const payloads = await payloadsOf(client);
      expect(payloads).toHaveLength(2);
      for (const payload of payloads) expect(payload).toMatchObject({ voiceCurve: { rate: 20 } });
    });

    it('measures again from storage a file whose measurement was lost', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', fixture('portrait.jpg')).expect(201)).body;
      await measuring().idle();
      // As after a restart in the middle of the queue.
      await app.get(PrismaService).mediaAsset.updateMany({
        where: { storageKey: url.slice(url.indexOf('gifts/')) },
        data: { measurement: Prisma.DbNull },
      });
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      await measuring().idle();
      expect((await payloadsOf(client))[0]).toMatchObject({
        imageMeta: { width: 330, height: 492, subject: { faces: 1 } },
      });
    });

    it('saves a recording it cannot decode without a curve, and does not try again', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'audio', M4A, 'voice.m4a').expect(201)).body;
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: url } }).expect(201);
      await measuring().idle();
      expect((await payloadsOf(client))[0]).toMatchObject({ voiceCurve: null });
      expect(await storedMeasurement(url)).toEqual({ imageMeta: null, voiceCurve: null });
      const read = vi.spyOn(app.get(ObjectStorage), 'get');
      await client.addCard({ type: 'AUDIO_NOTE', payload: { audioUrl: url } }).expect(201);
      await measuring().idle();
      expect(read).not.toHaveBeenCalled();
      read.mockRestore();
    });

    it('answers only for files of the gift that asks', async () => {
      const { grant, gift } = await setup();
      const other = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(40, 30)).expect(201)).body;
      await measuring().idle();
      const announced: MediaMeasuredPayload[] = [];
      const bus = app.get(EventBus);
      bus.subscribe(MediaMeasuredEvent, 'test', async (payload) => void announced.push(payload));
      const elsewhere = 'https://example.com/gifts/x/y.webp';
      await bus.publish(GiftMediaUsedEvent, { giftId: other.gift.id, urls: [url, elsewhere] });
      await measuring().idle();
      expect(announced).toEqual([]);
      // Asked twice by its own gift: the same answer twice, nothing measured again.
      await bus.publish(GiftMediaUsedEvent, { giftId: gift.id, urls: [url] });
      await bus.publish(GiftMediaUsedEvent, { giftId: gift.id, urls: [url] });
      expect(announced).toHaveLength(2);
      expect(announced[0]).toEqual(announced[1]);
      expect(announced[0]).toMatchObject({ giftId: gift.id, url, imageMeta: { width: 40 } });
    });

    it('leaves for later what does not fit in the queue, and still measures it when used', async () => {
      const { grant, gift, client } = await setup();
      const queue = await holdQueue(grant, gift.id);
      const first = queue.url;
      const image = await jpeg(64, 48);
      const assets = app.get(PrismaService).mediaAsset;

      const urls = [first];
      for (let index = 0; index < MAX_WAITING + 2; index += 1) {
        urls.push((await upload(grant, 'images', image).expect(201)).body.url);
      }
      await queue.release();
      // The held file and those that fitted behind it were measured; the last three were not queued.
      const unmeasured = () =>
        assets.count({ where: { giftId: gift.id, measurement: { equals: Prisma.DbNull } } });
      expect(await unmeasured()).toBe(3);

      for (const url of urls) {
        await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      }
      await measuring().idle();
      expect(await unmeasured()).toBe(0);
      const payloads = await payloadsOf(client);
      expect(payloads).toHaveLength(urls.length);
      for (const payload of payloads) {
        expect(payload).toMatchObject({ imageMeta: { width: 64, height: 48 } });
      }
    });

    it('saves the card even when asking for its measurements fails', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(64, 48)).expect(201)).body;
      await measuring().idle();
      const answer = vi
        .spyOn(measuring(), 'answer')
        .mockRejectedValue(new Error('the media module is down'));
      const saved = await client
        .addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } })
        .expect(201);
      expect(answer).toHaveBeenCalled();
      expect(saved.body.cards[0].payload).toMatchObject({ imageUrl: url, imageMeta: null });
      const edited = await client
        .updateCard(saved.body.cards[0].id, {
          type: 'PHOTO_TEXT',
          payload: { imageUrl: url, text: 'Still saved' },
        })
        .expect(200);
      expect(edited.body.cards[0].payload).toMatchObject({ text: 'Still saved', imageMeta: null });
      answer.mockRestore();
      // The next save asks again and gets it.
      await client
        .updateCard(saved.body.cards[0].id, { type: 'PHOTO_TEXT', payload: { imageUrl: url } })
        .expect(200);
      expect((await payloadsOf(client))[0]).toMatchObject({ imageMeta: { width: 64 } });
    });

    it('accepts the upload and tries again later when the file cannot be read back', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(64, 48)).expect(201)).body;
      await measuring().idle();
      await app.get(PrismaService).mediaAsset.updateMany({
        where: { storageKey: keyOf(url) },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0 },
      });
      const read = vi
        .spyOn(app.get(ObjectStorage), 'get')
        .mockRejectedValueOnce(new Error('storage is down'));
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      await measuring().idle();
      expect(read).toHaveBeenCalledTimes(1);
      // Nothing was stored as if it were the answer.
      expect(await storedMeasurement(url)).toBeNull();
      expect((await payloadsOf(client))[0]).toMatchObject({ imageMeta: null });
      const [card] = GiftEditorViewSchema.parse((await client.get().expect(200)).body).cards;
      const save = () =>
        client.updateCard(card!.id, { type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(200);
      // Saved again straight away: still saved, and the file is not read again so soon.
      await save();
      await measuring().idle();
      expect(read).toHaveBeenCalledTimes(1);
      await makeDue(url);
      await save();
      await measuring().idle();
      read.mockRestore();
      expect((await payloadsOf(client))[0]).toMatchObject({ imageMeta: { width: 64, height: 48 } });
    });

    /** Lets the next attempt of a file be due now, as if its wait had passed. */
    const makeDue = (url: string) =>
      app.get(PrismaService).mediaAsset.updateMany({
        where: { storageKey: keyOf(url), measurementRetryAt: { not: null } },
        data: { measurementRetryAt: new Date(0) },
      });
    const attemptsOf = async (url: string) =>
      (
        await app
          .get(PrismaService)
          .mediaAsset.findFirstOrThrow({ where: { storageKey: keyOf(url) } })
      ).measurementAttempts;

    it('repairs by itself a file that was left unmeasured, and its cards with it', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', fixture('portrait.jpg')).expect(201)).body;
      await measuring().idle();
      const assets = app.get(PrismaService).mediaAsset;
      // What earlier tests left unmeasured is not this test's business: the repair takes the
      // oldest files first, so they are put out of its reach.
      await assets.updateMany({
        where: { measurement: { equals: Prisma.DbNull } },
        data: { measurementAttempts: MAX_ATTEMPTS },
      });
      // As when the card was saved while the queue was full or the process restarted.
      const answer = vi.spyOn(measuring(), 'answer').mockResolvedValue();
      await assets.updateMany({
        where: { storageKey: keyOf(url) },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0 },
      });
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      answer.mockRestore();
      expect((await payloadsOf(client))[0]).toMatchObject({ imageMeta: null });

      // A file this recent may still be waiting in its queue: it is left alone.
      expect(await measuring().repair()).toBe(0);
      await measuring().idle();
      expect(await storedMeasurement(url)).toBeNull();
      // Nobody saves the card again: the repair alone brings the measurement to it.
      expect(await measuring().repair(new Date(Date.now() + REPAIR_AFTER_MS + 1000))).toBe(1);
      await measuring().idle();
      expect((await payloadsOf(client))[0]).toMatchObject({
        imageMeta: { width: 330, height: 492, subject: { faces: 1 } },
      });
      // Measured: the next run has nothing to do.
      expect(await measuring().repair(new Date(Date.now() + REPAIR_AFTER_MS + 1000))).toBe(0);
    });

    it('waits longer after each failed attempt', () => {
      const now = new Date('2026-12-02T10:00:00Z');
      expect(retryAt(1, now).getTime() - now.getTime()).toBe(RETRY_BASE_MS);
      expect(retryAt(2, now).getTime() - now.getTime()).toBe(2 * RETRY_BASE_MS);
      expect(retryAt(5, now).getTime() - now.getTime()).toBe(16 * RETRY_BASE_MS);
    });

    it('tries a failing file again only when its wait has passed, and gives up in the end', async () => {
      const { grant, gift } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(64, 48)).expect(201)).body;
      await measuring().idle();
      const storageKey = keyOf(url);
      const assets = app.get(PrismaService).mediaAsset;
      await assets.updateMany({
        where: { storageKey },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0 },
      });
      const read = vi
        .spyOn(app.get(ObjectStorage), 'get')
        .mockRejectedValue(new Error('storage is down'));
      const ask = async () => {
        await measuring().answer(gift.id, [url]);
        await measuring().idle();
      };
      await ask();
      expect(read).toHaveBeenCalledTimes(1);
      // Asked again at once, by a card or by the repair: its wait has not passed.
      await ask();
      const soon = new Date(Date.now() + REPAIR_AFTER_MS + 1000);
      await measuring().repair(soon);
      await measuring().idle();
      expect(read).toHaveBeenCalledTimes(1);
      expect(await attemptsOf(url)).toBe(1);
      // Once it has, the repair takes it.
      await makeDue(url);
      expect(await measuring().repair(soon)).toBeGreaterThanOrEqual(1);
      await measuring().idle();
      expect(read).toHaveBeenCalledTimes(2);

      for (let attempt = 0; attempt < MAX_ATTEMPTS + 3; attempt += 1) {
        await makeDue(url);
        await ask();
      }
      expect(read).toHaveBeenCalledTimes(MAX_ATTEMPTS);
      expect(await attemptsOf(url)).toBe(MAX_ATTEMPTS);
      // Out of attempts: neither a card nor the repair, however late, measures it again.
      await makeDue(url);
      await measuring().repair(new Date(Date.now() + 365 * 24 * 60 * 60 * 1000));
      await measuring().idle();
      expect(read).toHaveBeenCalledTimes(MAX_ATTEMPTS);
      read.mockRestore();
      expect(await storedMeasurement(url)).toBeNull();
    });

    it('measures again a file whose stored measurement no longer fits the contract', async () => {
      const { grant, client } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(64, 48)).expect(201)).body;
      await measuring().idle();
      await app.get(PrismaService).mediaAsset.updateMany({
        where: { storageKey: keyOf(url) },
        data: { measurement: { imageMeta: { width: 'wide' }, voiceCurve: null } },
      });
      await client.addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } }).expect(201);
      await measuring().idle();
      expect(await storedMeasurement(url)).toMatchObject({ imageMeta: { width: 64, height: 48 } });
      expect((await payloadsOf(client))[0]).toMatchObject({ imageMeta: { width: 64, height: 48 } });
    });

    it('measures only the size of a photo when faces are not looked for', async () => {
      process.env['MEDIA_FACE_DETECTION'] = 'off';
      const plain = await createTestApp();
      delete process.env['MEDIA_FACE_DETECTION'];
      try {
        const { gift, editToken } = await createGift(plain);
        const client = editor(plain, gift.id, editToken);
        const { grant } = (await client.get().expect(200)).body as GiftEditorView;
        const { url } = (
          await request(plain.getHttpServer())
            .post('/media/images')
            .set('Authorization', `Bearer ${grant}`)
            .attach('file', fixture('portrait.jpg'), 'photo.jpg')
            .expect(201)
        ).body;
        await plain.get(MediaMeasurementService).idle();
        const saved = await client
          .addCard({ type: 'PHOTO_TEXT', payload: { imageUrl: url } })
          .expect(201);
        expect(saved.body.cards[0].payload.imageMeta).toEqual({
          width: 330,
          height: 492,
          subject: null,
        });
      } finally {
        await plain.close();
      }
    });
  });

  describe('storage ceiling', () => {
    it('holds under parallel uploads', async () => {
      const { gift, grant } = await setup();
      const prisma = app.get(PrismaService);
      await prisma.mediaAsset.createMany({
        data: Array.from({ length: MAX_ASSETS_PER_GIFT - 2 }, (_, i) => ({
          giftId: gift.id,
          kind: 'IMAGE' as const,
          storageKey: `gifts/${gift.id}/filler-${i}.webp`,
          contentType: 'image/webp',
          bytes: 1,
        })),
      });
      const image = await jpeg(20, 20);
      const statuses = (
        await Promise.all(Array.from({ length: 5 }, () => upload(grant, 'images', image)))
      ).map((response) => response.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(2);
      expect(statuses.filter((status) => status === 409)).toHaveLength(3);
      expect(await prisma.mediaAsset.count({ where: { giftId: gift.id } })).toBe(
        MAX_ASSETS_PER_GIFT,
      );
    });

    it('does not keep a record of a file that could not be stored', async () => {
      const { gift, grant } = await setup();
      const storage = app.get(ObjectStorage);
      const put = vi.spyOn(storage, 'put').mockRejectedValueOnce(new Error('storage is down'));
      await upload(grant, 'images', await jpeg(20, 20)).expect(500);
      put.mockRestore();
      expect(await app.get(PrismaService).mediaAsset.count({ where: { giftId: gift.id } })).toBe(0);
    });
  });

  describe('gift deletion', () => {
    it('keeps the gift when its files cannot be removed, so that deleting can be retried', async () => {
      const { gift, grant, client } = await setup();
      const first = (await upload(grant, 'images', await jpeg(50, 50)).expect(201)).body
        .url as string;
      const second = (await upload(grant, 'images', await jpeg(60, 60)).expect(201)).body
        .url as string;

      const storage = app.get(ObjectStorage);
      const realDelete = storage.delete.bind(storage);
      let calls = 0;
      const remove = vi.spyOn(storage, 'delete').mockImplementation(async (keys) => {
        calls += 1;
        if (calls === 2) throw new Error('storage is down');
        return realDelete(keys);
      });

      await client.remove().expect(500);
      await client.get().expect(200);
      expect(await app.get(PrismaService).mediaAsset.count({ where: { giftId: gift.id } })).toBe(1);

      remove.mockRestore();
      await client.remove().expect(204);
      for (const url of [first, second]) expect((await fetch(url)).status).toBe(404);
      expect(await app.get(PrismaService).mediaAsset.count({ where: { giftId: gift.id } })).toBe(0);
    });

    it('removes the stored files of the gift', async () => {
      const { gift, grant, client } = await setup();
      const { url } = (await upload(grant, 'images', await jpeg(50, 50)).expect(201)).body;
      expect((await fetch(url)).status).toBe(200);

      await client.remove().expect(204);
      expect((await fetch(url)).status).toBe(404);
      expect(await app.get(PrismaService).mediaAsset.count({ where: { giftId: gift.id } })).toBe(0);
    });
  });

  describe('qr', () => {
    const qr = (grant: string, format?: string) =>
      http()
        .get('/qr')
        .query(format ? { format } : {})
        .set('Authorization', `Bearer ${grant}`);

    async function decodePng(
      response: request.Response,
    ): Promise<{ text: string | undefined; width: number }> {
      const png = PNG.sync.read(response.body as Buffer);
      const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
      return { text: decoded?.data, width: png.width };
    }

    it('gives a free published gift a PNG that decodes to its public link', async () => {
      const { gift, grant } = await setup({ published: true });
      const response = await qr(grant)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('image/png');
      expect(response.headers['content-disposition']).toContain(`remember-me-${gift.slug}.png`);
      expect(await decodePng(response)).toEqual({
        text: `http://localhost:3000/${gift.slug}`,
        width: 512,
      });
      expect(gift.publicUrl).toBe(`http://localhost:3000/${gift.slug}`);
    });

    it('keeps SVG for premium gifts', async () => {
      const free = await setup({ published: true });
      const refused = await qr(free.grant, 'svg').expect(402);
      expect(refused.body).toMatchObject({
        code: 'PREMIUM_REQUIRED',
        details: { capability: 'QR_FORMAT' },
      });

      const premium = await setup({ published: true, premium: true });
      const svg = await qr(premium.grant, 'svg')
        .buffer(true)
        .parse((res, done) => {
          let text = '';
          res.on('data', (chunk: Buffer) => (text += chunk.toString()));
          res.on('end', () => done(null, text));
        });
      expect(svg.status).toBe(200);
      expect(svg.headers['content-type']).toBe('image/svg+xml');
      expect(String(svg.body)).toMatch(/^<svg/);
    });

    it('gives premium gifts a high resolution PNG', async () => {
      const { grant } = await setup({ published: true, premium: true });
      const response = await qr(grant, 'png')
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });
      expect((await decodePng(response)).width).toBe(2048);
    });

    it('never encodes a dead link: a link replaced after publication keeps working', async () => {
      const { gift, grant, client } = await setup({ published: true });
      const name = freeName('para-sarah');
      await app.get(EventBus).publish(PaymentSucceededEvent, {
        orderId: `order-${gift.id}`,
        giftId: gift.id,
        customSlug: name,
      });
      const custom = ((await client.get()).body as GiftEditorView).slug;
      expect(custom).toMatch(customLinkOf(name));

      // A grant issued before the payment still names the old link.
      const response = await qr(grant)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });
      const { text } = await decodePng(response);
      expect(text).toBe(`http://localhost:3000/${gift.slug}`);
      for (const slug of [gift.slug, custom]) {
        expect((await http().get(`/public/gifts/${slug}`).expect(200)).body.slug).toBe(custom);
      }
      // The old link stays reserved for this gift: no new gift is ever given it.
      expect(
        await app.get(PrismaService).giftSlugAlias.findUnique({ where: { slug: gift.slug } }),
      ).toMatchObject({ giftId: gift.id });
    });

    it('refuses drafts, unknown formats and missing grants', async () => {
      const draft = await setup();
      expect((await qr(draft.grant).expect(409)).body.code).toBe('CONFLICT');
      const published = await setup({ published: true });
      await qr(published.grant, 'gif').expect(400);
      await http().get('/qr').expect(401);
    });
  });
});
