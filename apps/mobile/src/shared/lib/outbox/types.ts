export type OutboxStatus = 'pending' | 'in_flight' | 'failed';

export interface OutboxMutation<TPayload = unknown> {
  id: string;
  type: string;
  payload: TPayload;
  idempotencyKey: string;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  status: OutboxStatus;
  lastError?: string;
}

export interface OutboxStorage {
  load(): Promise<OutboxMutation[]>;
  save(items: OutboxMutation[]): Promise<void>;
}

export type OutboxHandler<TPayload = unknown> = (
  mutation: OutboxMutation<TPayload>,
) => Promise<void>;

export interface OutboxSyncOptions {
  storage?: OutboxStorage;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  now?: () => number;
}
