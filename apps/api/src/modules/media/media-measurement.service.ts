import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ImageMeta, MediaKind, PhotoSubject, VoiceCurve } from '@remember-me/shared-types';
import sharp from 'sharp';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { GiftMediaUsedEvent, MediaMeasuredEvent } from '../../shared/events/contracts.js';
import { EventBus } from '../../shared/events/event-bus.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { detectSubject } from './face-detector.js';
import { ObjectStorage } from './object-storage.js';
import { measureVoice } from './voice-curve.js';

/** What is known about a stored file. A file with nothing to tell has both fields `null`. */
export interface Measurement {
  imageMeta: ImageMeta | null;
  voiceCurve: VoiceCurve | null;
}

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
        const { measurement, final } = await this.measure(
          asset,
          body ?? (await this.storage.get(storageKey)),
        );
        // Nothing is written or announced for a file that was deleted meanwhile.
        const count = final
          ? (
              await this.prisma.mediaAsset.updateMany({
                where: { storageKey },
                data: { measurement: { ...measurement } },
              })
            ).count
          : await this.prisma.mediaAsset.count({ where: { storageKey } });
        if (count > 0) await this.announce(asset.giftId, storageKey, measurement);
      } catch (error) {
        // Left unmeasured: it is tried again when a card that uses the file is saved.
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
      if (asset.measurement === null) this.schedule(asset);
      else await this.announce(giftId, storageKey, asset.measurement as unknown as Measurement);
    }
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
