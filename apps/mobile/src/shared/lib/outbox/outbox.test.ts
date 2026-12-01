import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-community/netinfo', () => ({
  default: {
    addEventListener: vi.fn(() => () => {}),
  },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
  },
}));

import { InMemoryOutboxStorage, OutboxSyncEngine } from './index';

describe('OutboxSyncEngine', () => {
  it('deduplicates mutations by idempotencyKey and flushes in FIFO order', async () => {
    const storage = new InMemoryOutboxStorage();
    const engine = new OutboxSyncEngine({ storage, now: () => 1000 });
    const order: string[] = [];

    engine.registerHandler<{ text: string }>('chat.send', async (m) => {
      order.push(m.payload.text);
    });

    await engine.enqueue('chat.send', { text: 'first' }, 'key-1');
    await engine.enqueue('chat.send', { text: 'first-dup' }, 'key-1');
    await engine.enqueue('chat.send', { text: 'second' }, 'key-2');

    expect(await engine.getPending()).toHaveLength(2);

    const result = await engine.flush();
    expect(result).toEqual({ processed: 2, failed: 0 });
    expect(order).toEqual(['first', 'second']);
    expect(await engine.getPending()).toHaveLength(0);
  });

  it('retries with exponential backoff and moves to failed after maxRetries', async () => {
    let time = 1000;
    const storage = new InMemoryOutboxStorage();
    const engine = new OutboxSyncEngine({
      storage,
      maxRetries: 2,
      baseDelayMs: 500,
      now: () => time,
    });

    const handler = vi.fn().mockRejectedValue(new Error('network timeout'));
    engine.registerHandler('post.create', handler);

    await engine.enqueue('post.create', { body: 'hello' }, 'post-1');

    // Attempt 1 fails -> scheduled for +500ms
    await engine.flush();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await engine.getPending()).toHaveLength(1);
    expect(await engine.getFailed()).toHaveLength(0);

    // Before backoff elapses, flush skips it
    time = 1200;
    await engine.flush();
    expect(handler).toHaveBeenCalledTimes(1);

    // After backoff elapses, attempt 2 fails -> dead-lettered
    time = 1600;
    const res2 = await engine.flush();
    expect(res2).toEqual({ processed: 0, failed: 1 });
    expect(await engine.getPending()).toHaveLength(0);
    expect(await engine.getFailed()).toHaveLength(1);
  });

  it('skips flushing while offline and flushes when back online', async () => {
    const storage = new InMemoryOutboxStorage();
    const engine = new OutboxSyncEngine({ storage, now: () => 1000 });
    const handler = vi.fn().mockResolvedValue(undefined);
    engine.registerHandler('chat.react', handler);

    engine.setOnline(false);
    await engine.enqueue('chat.react', { emoji: '🔥' }, 'react-1');

    const offlineRes = await engine.flush();
    expect(offlineRes).toEqual({ processed: 0, failed: 0 });
    expect(handler).not.toHaveBeenCalled();

    engine.setOnline(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
