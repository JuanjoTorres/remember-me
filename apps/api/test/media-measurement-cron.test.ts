import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/config/env.js';
import { MediaMeasurementCron } from '../src/modules/media/media-measurement.cron.js';
import type { MediaMeasurementService } from '../src/modules/media/media-measurement.service.js';

function cron(scheduledJobs: boolean, measurement: Partial<MediaMeasurementService>) {
  return new MediaMeasurementCron(
    measurement as MediaMeasurementService,
    { SCHEDULED_JOBS: scheduledJobs } as Env,
  );
}

describe('media measurement cron', () => {
  it('queues the unmeasured files when scheduled jobs are on', async () => {
    const measurement = { repair: vi.fn().mockResolvedValue(2) };
    await cron(true, measurement).repair();
    expect(measurement.repair).toHaveBeenCalledTimes(1);
  });

  it('does nothing when scheduled jobs are off', async () => {
    const measurement = { repair: vi.fn() };
    await cron(false, measurement).repair();
    expect(measurement.repair).not.toHaveBeenCalled();
  });

  it('survives a failed run', async () => {
    const measurement = { repair: vi.fn().mockRejectedValue(new Error('database is down')) };
    await expect(cron(true, measurement).repair()).resolves.toBeUndefined();
  });
});
