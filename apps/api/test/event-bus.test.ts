import { connect } from 'node:net';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineEvent, type EventBus } from '../src/shared/events/event-bus.js';
import { MemoryEventBus } from '../src/shared/events/memory-event-bus.js';
import { RedisEventBus } from '../src/shared/events/redis-event-bus.js';

const schema = z.object({ id: z.string() });
let sequence = 0;
/** A new event name per test keeps the tests independent on the shared Redis. */
const newEvent = () => defineEvent(`test.event.${Date.now()}.${(sequence += 1)}`, schema);

async function waitFor(condition: () => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for the event');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

let redis: StartedRedisContainer;
const redisBuses: RedisEventBus[] = [];

/** Whether something accepts connections on that port of this machine. */
function accepts(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const settle = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.once('connect', () => settle(true));
    socket.once('error', () => settle(false));
    socket.setTimeout(1000, () => settle(false));
  });
}

/** How many containers are tried before giving up, and how long each is given to be reachable. */
const START_ATTEMPTS = 3;
const REACHABLE_WITHIN_MS = 5000;

/**
 * Starts Redis and makes sure the port Docker publishes for it can be reached.
 *
 * The container counts as started when Redis logs that it is ready, which says nothing about that
 * port. Docker Desktop on WSL2 takes the port from the same range the system gives to a server
 * that asks for "any free port", and when a process of this machine happens to be listening on it
 * at that moment (the HTTP servers of the other test files do, for an instant each), Docker
 * reports the port as published and never forwards it: the container runs, Redis answers inside
 * it, and the port refuses every connection for good. Seen twice on 2026-12-02 and reproduced by
 * hand that day (a listener held on a port, then `docker run -p` on it). Waiting does not help,
 * so such a container is thrown away and another one, which gets another port, is started.
 */
async function startReachableRedis(): Promise<StartedRedisContainer> {
  for (let attempt = 1; ; attempt += 1) {
    const container = await new RedisContainer('redis:8-alpine').start();
    const [host, port] = [container.getHost(), container.getPort()];
    const deadline = Date.now() + REACHABLE_WITHIN_MS;
    while (Date.now() < deadline) {
      if (await accepts(host, port)) return container;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const id = container.getId();
    await container.stop();
    if (attempt === START_ATTEMPTS) {
      throw new Error(
        `${START_ATTEMPTS} Redis containers in a row ran without their published port accepting ` +
          `a connection (the last one ${id} on ${host}:${port}). This is Docker on this machine, ` +
          'not the event bus.',
      );
    }
    console.warn(`Redis container ${id}: ${host}:${port} was never forwarded; starting another.`);
  }
}

beforeAll(async () => {
  redis = await startReachableRedis();
});

afterAll(async () => {
  await Promise.all(redisBuses.map((bus) => bus.close()));
  await redis.stop();
});

function redisBus(): RedisEventBus {
  const bus = new RedisEventBus(redis.getConnectionUrl(), { retryAfterMs: 200, blockMs: 100 });
  redisBuses.push(bus);
  return bus;
}

const drivers: [name: string, create: () => EventBus][] = [
  ['memory', () => new MemoryEventBus(new EventEmitter2())],
  ['redis', redisBus],
];

describe.each(drivers)('EventBus contract: %s driver', (_name, create) => {
  it('delivers a published event to every subscriber', async () => {
    const bus = create();
    const event = newEvent();
    const received: string[] = [];
    bus.subscribe(event, 'gifts', async ({ id }) => void received.push(`gifts:${id}`));
    bus.subscribe(event, 'media', async ({ id }) => void received.push(`media:${id}`));

    await bus.publish(event, { id: 'order-1' });
    await waitFor(() => received.length === 2);
    expect(received.sort()).toEqual(['gifts:order-1', 'media:order-1']);
  });

  it('does not deliver other events', async () => {
    const bus = create();
    const [wanted, other] = [newEvent(), newEvent()];
    const received: string[] = [];
    bus.subscribe(wanted, 'gifts', async ({ id }) => void received.push(id));

    await bus.publish(other, { id: 'ignored' });
    await bus.publish(wanted, { id: 'wanted' });
    await waitFor(() => received.length === 1);
    expect(received).toEqual(['wanted']);
  });

  it('refuses to publish a payload that breaks the contract', async () => {
    const bus = create();
    await expect(
      bus.publish(newEvent(), { id: 42 } as unknown as { id: string }),
    ).rejects.toThrow();
  });
});

describe('memory driver', () => {
  it('fails the publish when a handler fails, so the publisher can retry', async () => {
    const bus = new MemoryEventBus(new EventEmitter2());
    const event = newEvent();
    bus.subscribe(event, 'gifts', async () => {
      throw new Error('database is down');
    });
    await expect(bus.publish(event, { id: 'order-1' })).rejects.toThrow('database is down');
  });
});

describe('redis driver', () => {
  it('redelivers an event until its handler succeeds', async () => {
    const bus = redisBus();
    const event = newEvent();
    let attempts = 0;
    bus.subscribe(event, 'gifts', async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('not yet');
    });

    await bus.publish(event, { id: 'order-1' });
    await waitFor(() => attempts === 3);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(attempts).toBe(3);
  });

  it('delivers events published before the subscriber connected', async () => {
    const event = newEvent();
    await redisBus().publish(event, { id: 'early' });

    const received: string[] = [];
    redisBus().subscribe(event, 'gifts', async ({ id }) => void received.push(id));
    await waitFor(() => received.length === 1);
    expect(received).toEqual(['early']);
  });

  it('shares events between instances of the same subscriber', async () => {
    const event = newEvent();
    const received: string[] = [];
    redisBus().subscribe(event, 'gifts', async ({ id }) => void received.push(id));
    redisBus().subscribe(event, 'gifts', async ({ id }) => void received.push(id));

    const publisher = redisBus();
    for (const id of ['a', 'b', 'c', 'd']) await publisher.publish(event, { id });
    await waitFor(() => received.length >= 4);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(received.sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});
