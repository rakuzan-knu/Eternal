import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutboxMutation, OutboxStorage } from './types';

const DEFAULT_STORAGE_KEY = 'eternal.mobile.outbox.v1';

export class AsyncStorageOutboxStorage implements OutboxStorage {
  private userId: string | null = null;

  constructor(private readonly baseKey: string = DEFAULT_STORAGE_KEY) {}

  private get key(): string {
    return this.userId
      ? `${this.baseKey}.${this.userId.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      : this.baseKey;
  }

  setUserId(userId: string | null): void {
    this.userId = userId;
  }

  async load(): Promise<OutboxMutation[]> {
    const raw = await AsyncStorage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OutboxMutation[]) : [];
    } catch {
      return [];
    }
  }

  async save(items: OutboxMutation[]): Promise<void> {
    await AsyncStorage.setItem(this.key, JSON.stringify(items));
  }

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(this.key);
  }
}

export class InMemoryOutboxStorage implements OutboxStorage {
  private items: OutboxMutation[] = [];

  async load(): Promise<OutboxMutation[]> {
    return [...this.items];
  }

  async save(items: OutboxMutation[]): Promise<void> {
    this.items = [...items];
  }
}
