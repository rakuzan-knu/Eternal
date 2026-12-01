import { z } from 'zod';

export const UserEventType = {
  LIKE: 'LIKE',
  UNLIKE: 'UNLIKE',
  VIEW: 'VIEW',
  FOLLOW: 'FOLLOW',
  UNFOLLOW: 'UNFOLLOW',
  REPOST: 'REPOST',
  UNREPOST: 'UNREPOST',
  SHARE: 'SHARE',
} as const;
export type UserEventType = (typeof UserEventType)[keyof typeof UserEventType];

const userEventTypeValues = Object.values(UserEventType);

export const recordUserEventSchema = z.object({
  type: z.enum(userEventTypeValues),
  targetPostId: z.string().min(1).max(128).optional(),
  targetUserId: z.string().min(1).max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type RecordUserEventDto = z.infer<typeof recordUserEventSchema>;

export const getUserEventsQuerySchema = z.object({
  type: z.enum(userEventTypeValues).optional(),
  targetPostId: z.string().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  after: z.string().max(128).optional(),
});
export type GetUserEventsQueryDto = z.infer<typeof getUserEventsQuerySchema>;

export const getEventStatsQuerySchema = z.object({
  type: z.enum(userEventTypeValues).optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
});
export type GetEventStatsQueryDto = z.infer<typeof getEventStatsQuerySchema>;

export type UserEventRow = {
  id: string;
  type: UserEventType;
  targetUserId: string | null;
  targetPostId: string | null;
  metadata: unknown;
  createdAt: Date;
};

export class UserEventResponseDto {
  id!: string;
  type!: UserEventType;
  targetUserId!: string | null;
  targetPostId!: string | null;
  metadata!: Record<string, unknown> | null;
  createdAt!: string;

  static fromRow(this: void, row: UserEventRow): UserEventResponseDto {
    return {
      id: row.id,
      type: row.type,
      targetUserId: row.targetUserId,
      targetPostId: row.targetPostId,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}

export class EventStatsResponseDto {
  total!: number;
  byType!: Record<string, number>;
  daily!: { date: string; count: number }[];
  from!: string;
  to!: string;
}
