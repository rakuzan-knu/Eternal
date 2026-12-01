import NetInfo from '@react-native-community/netinfo';
import { AsyncStorageOutboxStorage } from './storage';
import type { OutboxHandler, OutboxMutation, OutboxStorage, OutboxSyncOptions } from './types';

export class OutboxSyncEngine {
  private readonly storage: OutboxStorage;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly now: () => number;
  private readonly handlers = new Map<string, OutboxHandler>();

  private queue: OutboxMutation[] = [];
  private loaded = false;
  private flushing = false;
  private isOnline = true;
  private unsubscribeNetInfo: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: OutboxSyncOptions = {}) {
    this.storage = options.storage ?? new AsyncStorageOutboxStorage();
    this.maxRetries = options.maxRetries ?? 5;
    this.baseDelayMs = options.baseDelayMs ?? 1000;
    this.maxDelayMs = options.maxDelayMs ?? 60_000;
    this.now = options.now ?? (() => Date.now());
  }

  registerHandler<TPayload = unknown>(type: string, handler: OutboxHandler<TPayload>): void {
    this.handlers.set(type, handler as OutboxHandler);
  }

  start(): () => void {
    if (!this.unsubscribeNetInfo) {
      this.unsubscribeNetInfo = NetInfo.addEventListener((state) => {
        const online = Boolean(state.isConnected && state.isInternetReachable !== false);
        const becameOnline = !this.isOnline && online;
        this.isOnline = online;
        if (becameOnline) {
          void this.flush();
        }
      });
    }
    return () => this.stop();
  }

  stop(): void {
    this.unsubscribeNetInfo?.();
    this.unsubscribeNetInfo = null;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  async setUserId(userId: string | null): Promise<void> {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (
      'setUserId' in this.storage &&
      typeof (this.storage as AsyncStorageOutboxStorage).setUserId === 'function'
    ) {
      (this.storage as AsyncStorageOutboxStorage).setUserId(userId);
    }
    this.queue = [];
    this.loaded = false;
    await this.ensureLoaded();
  }

  async clear(): Promise<void> {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.queue = [];
    this.loaded = true;
    await this.storage.save([]);
  }

  private scheduleRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!this.isOnline) return;
    const now = this.now();
    let minNext: number | null = null;
    for (const item of this.queue) {
      if (item.status === 'pending' && item.nextAttemptAt > now) {
        if (minNext === null || item.nextAttemptAt < minNext) {
          minNext = item.nextAttemptAt;
        }
      }
    }
    if (minNext !== null) {
      const delay = Math.max(0, minNext - now);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.flush();
      }, delay);
    }
  }

  setOnline(online: boolean): void {
    const becameOnline = !this.isOnline && online;
    this.isOnline = online;
    if (becameOnline) {
      void this.flush();
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.queue = await this.storage.load();
    this.loaded = true;
  }

  async enqueue<TPayload = unknown>(
    type: string,
    payload: TPayload,
    idempotencyKey: string,
  ): Promise<OutboxMutation<TPayload>> {
    await this.ensureLoaded();

    const existing = this.queue.find((item) => item.idempotencyKey === idempotencyKey);
    if (existing) {
      return existing as OutboxMutation<TPayload>;
    }

    const timestamp = this.now();
    const mutation: OutboxMutation<TPayload> = {
      id: `${type}:${idempotencyKey}:${timestamp}`,
      type,
      payload,
      idempotencyKey,
      createdAt: timestamp,
      attempts: 0,
      nextAttemptAt: timestamp,
      status: 'pending',
    };

    this.queue.push(mutation);
    await this.storage.save(this.queue);
    return mutation;
  }

  async getPending(): Promise<OutboxMutation[]> {
    await this.ensureLoaded();
    return this.queue.filter((item) => item.status !== 'failed');
  }

  async getFailed(): Promise<OutboxMutation[]> {
    await this.ensureLoaded();
    return this.queue.filter((item) => item.status === 'failed');
  }

  async flush(): Promise<{ processed: number; failed: number }> {
    await this.ensureLoaded();
    if (this.flushing || !this.isOnline) {
      return { processed: 0, failed: 0 };
    }

    this.flushing = true;
    let processed = 0;
    let failed = 0;

    try {
      const snapshot = [...this.queue];

      for (const item of snapshot) {
        if (item.status === 'failed' || item.nextAttemptAt > this.now()) {
          continue;
        }

        const handler = this.handlers.get(item.type);
        if (!handler) {
          this.queue = this.queue.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'failed' as const,
                  lastError: `No handler registered for mutation type "${item.type}"`,
                }
              : q,
          );
          failed += 1;
          await this.storage.save(this.queue);
          continue;
        }

        try {
          await handler(item);
          this.queue = this.queue.filter((q) => q.id !== item.id);
          processed += 1;
          await this.storage.save(this.queue);
        } catch (err) {
          const attempts = item.attempts + 1;
          const message = err instanceof Error ? err.message : String(err);

          if (attempts >= this.maxRetries) {
            this.queue = this.queue.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    attempts,
                    status: 'failed' as const,
                    lastError: message,
                  }
                : q,
            );
            failed += 1;
          } else {
            const delay = Math.min(this.baseDelayMs * 2 ** (attempts - 1), this.maxDelayMs);
            this.queue = this.queue.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    attempts,
                    status: 'pending' as const,
                    nextAttemptAt: this.now() + delay,
                    lastError: message,
                  }
                : q,
            );
          }
          await this.storage.save(this.queue);
        }
      }

      this.scheduleRetryTimer();
      return { processed, failed };
    } finally {
      this.flushing = false;
    }
  }
}
