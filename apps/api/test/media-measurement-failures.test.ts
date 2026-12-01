import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { type GiftEditorView, GiftEditorViewSchema } from '@remember-me/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MediaMeasurementService } from '../src/modules/media/media-measurement.service.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { createTestApp } from './create-test-app.js';
import { createGift, editor } from './helpers.js';

// The tools that measure are broken here: the detector cannot run and ffmpeg cannot do its work.
vi.mock('../src/modules/media/face-detector.js', () => ({
  detectSubject: vi.fn().mockRejectedValue(new Error('the model cannot be loaded')),
  closeDetector: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../src/modules/media/voice-curve.js', () => ({
  measureVoice: vi.fn().mockRejectedValue(new Error('ffmpeg did not finish: timed out')),
}));

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

describe('measurement when its tools fail', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function uploadAndSave(kind: 'images' | 'audio', file: string) {
    const { gift, editToken } = await createGift(app);
    const client = editor(app, gift.id, editToken);
    const { grant } = (await client.get().expect(200)).body as GiftEditorView;
    const { url } = (
      await request(app.getHttpServer())
        .post(`/media/${kind}`)
        .set('Authorization', `Bearer ${grant}`)
        .attach('file', fixture(file), file)
        .expect(201)
    ).body as { url: string };
    const card =
      kind === 'images'
        ? { type: 'PHOTO_TEXT', payload: { imageUrl: url } }
        : { type: 'AUDIO_NOTE', payload: { audioUrl: url } };
    await client.addCard(card).expect(201);
    await app.get(MediaMeasurementService).idle();
    const view = GiftEditorViewSchema.parse((await client.get().expect(200)).body);
    const asset = await app.get(PrismaService).mediaAsset.findFirstOrThrow({
      where: { storageKey: url.slice(url.indexOf('gifts/')) },
    });
    return { payload: view.cards[0]?.payload, stored: asset.measurement, asset };
  }

  it('gives a photo its size without a subject, and keeps it to be completed later', async () => {
    const { payload, stored, asset } = await uploadAndSave('images', 'portrait.jpg');
    expect(payload).toMatchObject({ imageMeta: { width: 330, height: 492, subject: null } });
    // What could be measured is kept, with the moment of the next attempt.
    expect(stored).toEqual({
      imageMeta: { width: 330, height: 492, subject: null },
      voiceCurve: null,
    });
    expect(asset.measurementAttempts).toBe(1);
    expect(asset.measurementRetryAt?.getTime()).toBeGreaterThan(Date.now());
  });

  it('saves a voice note without a curve, and keeps it to be measured again', async () => {
    const { payload, stored, asset } = await uploadAndSave('audio', 'voice.m4a');
    expect(payload).toMatchObject({ voiceCurve: null });
    // Not stored as "nothing to tell": the recording was never judged.
    expect(stored).toBeNull();
    expect(asset.measurementAttempts).toBe(1);
    expect(asset.measurementRetryAt?.getTime()).toBeGreaterThan(Date.now());
  });
});
