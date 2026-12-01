import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  ImageMetaSchema,
  type MediaKind,
  type PhotoSubject,
  VoiceCurveSchema,
} from '@remember-me/shared-types';
import { z } from 'zod';
import sharp from 'sharp';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { GiftMediaUsedEvent, MediaMeasuredEvent } from '../../shared/events/contracts.js';
import { EventBus } from '../../shared/events/event-bus.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { closeDetector, detectSubject } from './face-detector.js';
import { ObjectStorage } from './object-storage.js';
import { measureVoice } from './voice-curve.js';

/** What is known about a stored file. A file with nothing to tell has both fields `null`. */
const MeasurementSchema = z.object({
  imageMeta: ImageMetaSchema.nullable(),
  voiceCurve: VoiceCurveSchema.nullable(),
});
export type Measurement = z.infer<typeof MeasurementSchema>;

interface Asset {
  giftId: string;
  kind: MediaKind;
  storageKey: string;
}

/**
 * Files that may wait to be measured. One more is left for later: it is measured when a card
 * that uses it is saved. Each waiting upload holds its bytes, so this also bounds memory.
 */
export const MAX_WAITING = 8;

/**
 * Times a file is measured before it is given up. A tool that keeps failing (the model does not
 * load, ffmpeg is stopped for taking too long) must not be run for the same file for ever.
 */
export const MAX_ATTEMPTS = 5;

/** A file this recent may still be in the queue of the process that received it. */
export const REPAIR_AFTER_MS = 2 * 60 * 1000;

/**
 * Measures uploaded files in the background, one at a time, and announces the result. Nothing
 * here is awaited by a request: an upload or a saved card never waits for a measurement.
 */
@Injectable()
export class MediaMeasurementService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('MediaMeasurement');
  private readonly waiting = new Set<string>();
  private queue: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly events: EventBus,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(GiftMediaUsedEvent, 'media', ({ giftId, urls }) =>
      this.answer(giftId, urls),
    );
  }

  /** The file being measured is finished before the application closes; those waiting are not. */
  async onModuleDestroy(): Promise<void> {
    this.closed = true;
    await this.queue;
    await closeDetector();
  }

  /** Resolves when nothing is waiting to be measured. */
  async idle(): Promise<void> {
    let seen: Promise<void>;
    do {
      seen = this.queue;
      await seen;
    } while (seen !== this.queue);
  }

  /**
   * Puts a stored file in the queue. `body` is its content when the caller has it at hand;
   * otherwise it is read from storage. Never throws and never waits.
   */
  schedule(asset: Asset, body?: Buffer): void {
    const { storageKey } = asset;
    if (this.closed || this.waiting.has(storageKey) || this.waiting.size >= MAX_WAITING) return;
    this.waiting.add(storageKey);
    this.queue = this.queue.then(async () => {
      try {
        if (this.closed) return;
        // Nothing is measured for a file that was deleted meanwhile, or tried too many times.
        const row = await this.prisma.mediaAsset.findUnique({ where: { storageKey } });
        if (!row || row.measurement !== null || row.measurementAttempts >= MAX_ATTEMPTS) return;
        const attempts = row.measurementAttempts + 1;
        await this.prisma.mediaAsset.updateMany({
          where: { storageKey },
          data: { measurementAttempts: attempts },
        });
        const { measurement, final } = await this.measure(
          asset,
          body ?? (await this.storage.get(storageKey)),
        );
        // What could only be measured in part is kept as it is once there are no attempts left.
        const count =
          final || attempts >= MAX_ATTEMPTS
            ? (
                await this.prisma.mediaAsset.updateMany({
                  where: { storageKey },
                  data: { measurement: { ...measurement } },
                })
              ).count
            : await this.prisma.mediaAsset.count({ where: { storageKey } });
        if (count > 0) await this.announce(asset.giftId, storageKey, measurement);
      } catch (error) {
        // Left unmeasured: it is tried again when a card that uses the file is saved, and by
        // `repair`, until its attempts run out.
        if (!this.closed)
          this.logger.warn(`Could not measure or announce ${storageKey}: ${String(error)}`);
      } finally {
        this.waiting.delete(storageKey);
      }
    });
  }

  /**
   * Cards were saved with these files and without their measurements. A file already measured is
   * announced again; one that is not is measured now. Idempotent: it only repeats what is known.
   */
  async answer(giftId: string, urls: readonly string[]): Promise<void> {
    const prefix = `${this.env.MEDIA_PUBLIC_URL}/`;
    for (const url of urls) {
      if (!url.startsWith(prefix)) continue;
      const storageKey = url.slice(prefix.length);
      // The gift must be the one the file was uploaded for.
      const asset = await this.prisma.mediaAsset.findFirst({ where: { storageKey, giftId } });
      if (!asset) continue;
      if (asset.measurement === null) {
        this.schedule(asset);
        continue;
      }
      const stored = MeasurementSchema.safeParse(asset.measurement);
      if (stored.success) {
        await this.announce(giftId, storageKey, stored.data);
        continue;
      }
      // Stored under a contract that has changed since: forgotten and measured again.
      await this.prisma.mediaAsset.updateMany({
        where: { storageKey },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0 },
      });
      this.schedule(asset);
    }
  }

  /**
   * Queues the oldest files that were never measured: those dropped by a full queue, by a restart
   * or by a tool that was failing. Returns how many were queued. Safe to run at any time and on
   * several instances: a file is measured once more at worst, and never beyond its attempts.
   */
  async repair(now = new Date()): Promise<number> {
    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        measurement: { equals: Prisma.DbNull },
        measurementAttempts: { lt: MAX_ATTEMPTS },
        createdAt: { lt: new Date(now.getTime() - REPAIR_AFTER_MS) },
      },
      orderBy: { createdAt: 'asc' },
      take: MAX_WAITING,
    });
    for (const asset of assets) this.schedule(asset);
    return assets.length;
  }

  /**
   * `final` is false when part of the measurement failed for a reason that is not the file: what
   * was found is announced, but nothing is stored, so the file is measured again when asked.
   */
  private async measure(
    asset: Asset,
    body: Buffer,
  ): Promise<{ measurement: Measurement; final: boolean }> {
    if (asset.kind === 'AUDIO') {
      const extension = asset.storageKey.slice(asset.storageKey.lastIndexOf('.') + 1);
      const voiceCurve = await measureVoice(body, extension);
      return { measurement: { imageMeta: null, voiceCurve }, final: true };
    }
    const { width, height } = await sharp(body).metadata();
    if (!width || !height)
      return { measurement: { imageMeta: null, voiceCurve: null }, final: true };
    let subject: PhotoSubject | null = null;
    let final = true;
    if (this.env.MEDIA_FACE_DETECTION) {
      try {
        subject = await detectSubject(body, width, height);
      } catch (error) {
        // The size alone is still useful; the faces are looked for again another time.
        this.logger.warn(`Face detection failed for ${asset.storageKey}: ${String(error)}`);
        final = false;
      }
    }
    return { measurement: { imageMeta: { width, height, subject }, voiceCurve: null }, final };
  }

  private async announce(giftId: string, storageKey: string, found: Measurement): Promise<void> {
    const imageMeta = found.imageMeta ?? null;
    const voiceCurve = found.voiceCurve ?? null;
    if (imageMeta === null && voiceCurve === null) return;
    await this.events.publish(MediaMeasuredEvent, {
      giftId,
      url: `${this.env.MEDIA_PUBLIC_URL}/${storageKey}`,
      imageMeta,
      voiceCurve,
    });
  }
}
