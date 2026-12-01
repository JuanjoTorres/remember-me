import { Injectable, type OnModuleInit } from '@nestjs/common';
import { MediaMeasuredEvent } from '../../shared/events/contracts.js';
import { EventBus } from '../../shared/events/event-bus.js';
import { GiftsService } from './gifts.service.js';

/** Writes into the cards what the media module measured in the files they use. */
@Injectable()
export class MediaMeasuredSubscriber implements OnModuleInit {
  constructor(
    private readonly events: EventBus,
    private readonly gifts: GiftsService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(MediaMeasuredEvent, 'gifts', ({ giftId, url, imageMeta, voiceCurve }) =>
      this.gifts.applyMeasurement(giftId, url, imageMeta, voiceCurve),
    );
  }
}
