import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ImageMetaSchema, type MediaKind, VoiceCurveSchema } from '@remember-me/shared-types';
import { z } from 'zod';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { GiftMediaUsedEvent, MediaMeasuredEvent } from '../../shared/events/contracts.js';
import { EventBus } from '../../shared/events/event-bus.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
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
 * Times a file is measured before it is given up. A tool that keeps failing (ffmpeg missing or
 * stopped for taking too long) must not be run for the same file for ever.
 */
export const MAX_ATTEMPTS = 6;

/**
 * Wait after a first failed attempt; it doubles with each one. With `MAX_ATTEMPTS` a file is
 * tried over about five hours before it is given up, so a tool that fails for a while (ffmpeg,
 * storage) does not cost the files uploaded meanwhile.
 */
export const RETRY_BASE_MS = 10 * 60 * 1000;

/** Whether a recording still has to be measured and attempts left to do it. */
function unfinished(row: { measurement: unknown; measurementAttempts: number }): boolean {
  return row.measurementAttempts < MAX_ATTEMPTS && row.measurement === null;
}

/** When a file that has been measured `attempts` times without result may be measured again. */
export function retryAt(attempts: number, now: Date): Date {
  return new Date(now.getTime() + RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1));
}

/** A file this recent may still be in the queue of the process that received it. */
export const REPAIR_AFTER_MS = 2 * 60 * 1000;

/**
 * Measures uploaded recordings in the background, one at a time, and announces the result; also
 * announces the size of a photo, which is stored when it is uploaded (nothing else is measured in
 * a photo). Nothing here is awaited by a request: an upload or a saved card never waits for it.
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
   * Puts a stored recording in the queue. `body` is its content when the caller has it at hand;
   * otherwise it is read from storage. Never throws and never waits. Returns whether it was
   * queued: not when it is a photo (nothing is measured in one), already waiting or the queue is
   * full.
   */
  schedule(asset: Asset, body?: Buffer): boolean {
    const { storageKey } = asset;
    if (
      asset.kind !== 'AUDIO' ||
      this.closed ||
      this.waiting.has(storageKey) ||
      this.waiting.size >= MAX_WAITING
    ) {
      return false;
    }
    this.waiting.add(storageKey);
    this.queue = this.queue.then(async () => {
      try {
        if (this.closed) return;
        const now = new Date();
        // Nothing is measured for a file that was deleted meanwhile, that has no attempts left
        // or whose next attempt is not due yet.
        const row = await this.prisma.mediaAsset.findUnique({ where: { storageKey } });
        if (!row || !unfinished(row)) return;
        if (row.measurementRetryAt && row.measurementRetryAt > now) return;
        const attempts = row.measurementAttempts + 1;
        // Counted before measuring, and only by whoever read that count: of two instances that
        // pick the same file, one measures it.
        const taken = await this.prisma.mediaAsset.updateMany({
          where: { storageKey, measurementAttempts: row.measurementAttempts },
          data: { measurementAttempts: attempts, measurementRetryAt: retryAt(attempts, now) },
        });
        if (taken.count === 0) return;
        const extension = storageKey.slice(storageKey.lastIndexOf('.') + 1);
        const voiceCurve = await measureVoice(
          body ?? (await this.storage.get(storageKey)),
          extension,
        );
        // Checked like anything else that is stored: what does not fit the contract would be
        // forgotten and measured again on every request.
        const measurement = MeasurementSchema.parse({ imageMeta: null, voiceCurve });
        const { count } = await this.prisma.mediaAsset.updateMany({
          where: { storageKey },
          data: { measurement: { ...measurement }, measurementRetryAt: null },
        });
        if (count > 0) await this.announce(asset.giftId, storageKey, measurement);
      } catch (error) {
        // Left unmeasured: it is tried again, after a wait that grows, when a card that uses
        // the file is saved and by `repair`, until its attempts run out.
        if (!this.closed)
          this.logger.warn(`Could not measure or announce ${storageKey}: ${String(error)}`);
      } finally {
        this.waiting.delete(storageKey);
      }
    });
    return true;
  }

  /**
   * Cards were saved with these files and without their measurements. A file already measured
   * (every photo uploaded since sizes are stored on upload) is announced again; a recording that
   * is not is measured now. Idempotent: it only repeats what is known.
   */
  async answer(giftId: string, urls: readonly string[]): Promise<void> {
    const prefix = `${this.env.MEDIA_PUBLIC_URL}/`;
    for (const url of urls) {
      if (!url.startsWith(prefix)) continue;
      const storageKey = url.slice(prefix.length);
      // The gift must be the one the file was uploaded for.
      const asset = await this.prisma.mediaAsset.findFirst({ where: { storageKey, giftId } });
      if (!asset) continue;
      // A recording is measured now. A photo uploaded before its size was stored on upload
      // stays without it: `schedule` does not take photos.
      if (asset.measurement === null) {
        this.schedule(asset);
        continue;
      }
      const stored = MeasurementSchema.safeParse(asset.measurement);
      if (stored.success) {
        await this.announce(giftId, storageKey, stored.data);
        continue;
      }
      // A photo is never measured again: it keeps what it has.
      if (asset.kind !== 'AUDIO') continue;
      // Stored under a contract that has changed since: forgotten and measured again.
      await this.prisma.mediaAsset.updateMany({
        where: { storageKey },
        data: { measurement: Prisma.DbNull, measurementAttempts: 0, measurementRetryAt: null },
      });
      this.schedule(asset);
    }
  }

  /**
   * Queues the oldest recordings whose measurement is not finished: those dropped by a full queue
   * or a restart, and those a failing tool left unmeasured, once they are due. Returns how many
   * were queued. Safe to run at any time and on several instances: a file is measured once more
   * at worst, and never beyond its attempts.
   */
  async repair(now = new Date()): Promise<number> {
    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        kind: 'AUDIO',
        measurement: { equals: Prisma.DbNull },
        measurementAttempts: { lt: MAX_ATTEMPTS },
        createdAt: { lt: new Date(now.getTime() - REPAIR_AFTER_MS) },
        OR: [
          // Never tried.
          { measurementRetryAt: null },
          // Tried and failed, and due again.
          { measurementRetryAt: { lte: now } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: MAX_WAITING,
    });
    return assets.filter((asset) => this.schedule(asset)).length;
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
