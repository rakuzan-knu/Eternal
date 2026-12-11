import type { Permission } from './permissions.js';
import type { RoleOrUser } from './roles.js';

export const RESTRICTION_TYPES = [
  'POST',
  'COMMENT',
  'MESSAGE',
  'REEL',
  'STORY',
  'COMMUNITY_CREATE',
] as const;
export type RestrictionType = (typeof RESTRICTION_TYPES)[number];

export const RESTRICTION_PERMISSION: Readonly<Record<RestrictionType, Permission>> = {
  POST: 'user.restrict.post',
  COMMENT: 'user.restrict.comment',
  MESSAGE: 'user.restrict.message',
  REEL: 'user.restrict.reel',
  STORY: 'user.restrict.story',
  COMMUNITY_CREATE: 'user.restrict.community',
};

export const RESTRICTION_DURATIONS = ['1h', '24h', '7d', '30d', 'permanent'] as const;
export type RestrictionDuration = (typeof RESTRICTION_DURATIONS)[number];

const HOUR = 3_600;
const DAY = 24 * HOUR;

export const RESTRICTION_DURATION_SECONDS: Readonly<Record<RestrictionDuration, number | null>> = {
  '1h': HOUR,
  '24h': DAY,
  '7d': 7 * DAY,
  '30d': 30 * DAY,
  permanent: null,
};

const MAX_RESTRICTION_SECONDS: Readonly<Record<RoleOrUser, number>> = {
  user: 0,
  investor: 0,
  security: 0,
  junior_moderator: DAY,
  moderator: 30 * DAY,
  admin: Number.POSITIVE_INFINITY,
  owner: Number.POSITIVE_INFINITY,
};

const MAX_BAN_SECONDS: Readonly<Record<RoleOrUser, number>> = {
  user: 0,
  investor: 0,
  security: 0,
  junior_moderator: 0,
  moderator: 30 * DAY,
  admin: Number.POSITIVE_INFINITY,
  owner: Number.POSITIVE_INFINITY,
};

function durationAllowed(limit: number, duration: RestrictionDuration): boolean {
  const seconds = RESTRICTION_DURATION_SECONDS[duration];
  if (seconds === null) return limit === Number.POSITIVE_INFINITY;
  return seconds <= limit;
}

export function canRestrictFor(role: RoleOrUser, duration: RestrictionDuration): boolean {
  return durationAllowed(MAX_RESTRICTION_SECONDS[role], duration);
}

export function canBanFor(role: RoleOrUser, duration: RestrictionDuration): boolean {
  return durationAllowed(MAX_BAN_SECONDS[role], duration);
}

export function allowedRestrictionDurations(role: RoleOrUser): RestrictionDuration[] {
  return RESTRICTION_DURATIONS.filter((duration) => canRestrictFor(role, duration));
}

export function allowedBanDurations(role: RoleOrUser): RestrictionDuration[] {
  return RESTRICTION_DURATIONS.filter((duration) => canBanFor(role, duration));
}

export function restrictionExpiresAt(duration: RestrictionDuration, from: Date): Date | null {
  const seconds = RESTRICTION_DURATION_SECONDS[duration];
  return seconds === null ? null : new Date(from.getTime() + seconds * 1000);
}

export function isRestrictionType(value: string): value is RestrictionType {
  return (RESTRICTION_TYPES as readonly string[]).includes(value);
}
