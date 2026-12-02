import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { MediaMeasurementService } from './media-measurement.service.js';

/** Schedules the repair of files that were never measured. The work is in the service. */
@Injectable()
export class MediaMeasurementCron {
  private readonly logger = new Logger('MediaMeasurement');

  constructor(
    private readonly measurement: MediaMeasurementService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Cron('*/10 * * * *', { name: 'repair-media-measurements', timeZone: 'UTC' })
  async repair(): Promise<void> {
    // Off in automated tests, which call the service themselves.
    if (!this.env.SCHEDULED_JOBS) return;
    try {
      const queued = await this.measurement.repair();
      if (queued > 0) this.logger.log(`Unmeasured files queued again: ${queued}`);
    } catch (error) {
      // A failed run must not take the process down; the next one picks up what was left.
      this.logger.error(`Unmeasured files queued again: failed. ${String(error)}`);
    }
  }
}
