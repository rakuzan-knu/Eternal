import { z } from 'zod';
import {
  GRANTABLE_PLATFORM_ROLES,
  PERMISSIONS,
  RESTRICTION_DURATIONS,
  RESTRICTION_TYPES,
  SCOPED_ROLES,
  type Permission as AccessPermission,
  type PlatformRole,
  type RestrictionDuration,
  type RestrictionType,
  type RoleOrUser,
  type RoleScopeType,
  type ScopedRole,
} from '@social-network/shared-permissions';
import { FEATURE_KEYS, type FeatureKey } from '@social-network/shared-features';

const reason = z.string().trim().min(3).max(500);
const uuid = z.string().uuid();
const cursor = z.string().max(256).optional();
const limit = z.coerce.number().int().min(1).max(100).default(25);

export const restrictionTypeSchema = z.enum(RESTRICTION_TYPES);
export const restrictionDurationSchema = z.enum(RESTRICTION_DURATIONS);

export const restrictUserSchema = z.object({
  type: restrictionTypeSchema,
  duration: restrictionDurationSchema,
  reason,
});
export type RestrictUserDto = z.infer<typeof restrictUserSchema>;

export const revokeRestrictionSchema = z.object({ reason });
export type RevokeRestrictionDto = z.infer<typeof revokeRestrictionSchema>;

export const tempBanSchema = z.object({
  duration: restrictionDurationSchema.exclude(['permanent']),
  reason,
});
export type TempBanDto = z.infer<typeof tempBanSchema>;

export const moderateContentSchema = z.object({ reason });
export type ModerateContentDto = z.infer<typeof moderateContentSchema>;

export const moderationContentTypeSchema = z.enum(['post', 'comment', 'reel']);
export type ModerationContentType = z.infer<typeof moderationContentTypeSchema>;

export const grantRoleSchema = z
  .object({
    userId: uuid,
    role: z.enum([...GRANTABLE_PLATFORM_ROLES, ...SCOPED_ROLES]),
    scopeId: uuid.optional(),
    expiresAt: z.string().datetime().optional(),
    note: z.string().trim().max(500).optional(),
    deniedPermissions: z.array(z.enum(PERMISSIONS)).max(64).optional(),
  })
  .superRefine((value, ctx) => {
    const scoped = (SCOPED_ROLES as readonly string[]).includes(value.role);
    if (scoped && !value.scopeId) {
      ctx.addIssue({ code: 'custom', path: ['scopeId'], message: 'Scoped roles need a community' });
    }
    if (!scoped && value.scopeId) {
      ctx.addIssue({ code: 'custom', path: ['scopeId'], message: 'Platform roles have no scope' });
    }
    if (value.expiresAt && Date.parse(value.expiresAt) <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'Expiry must be in the future',
      });
    }
  });
export type GrantRoleDto = z.infer<typeof grantRoleSchema>;

export const revokeRoleSchema = z.object({ reason });

export const setRolePermissionsSchema = z.object({
  deniedPermissions: z.array(z.enum(PERMISSIONS)).max(64),
  reason,
});
export type SetRolePermissionsDto = z.infer<typeof setRolePermissionsSchema>;
export type RevokeRoleDto = z.infer<typeof revokeRoleSchema>;

export const auditQuerySchema = z.object({
  actorId: uuid.optional(),
  targetType: z.string().trim().max(32).optional(),
  targetId: z.string().trim().max(128).optional(),
  action: z.string().trim().max(64).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor,
  limit,
});
export type AuditQueryDto = z.infer<typeof auditQuerySchema>;

export const auditExportQuerySchema = auditQuerySchema.omit({ cursor: true, limit: true });
export type AuditExportQueryDto = z.infer<typeof auditExportQuerySchema>;

export const restrictionsQuerySchema = z.object({
  userId: uuid.optional(),
  type: restrictionTypeSchema.optional(),
  active: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  cursor,
  limit,
});
export type RestrictionsQueryDto = z.infer<typeof restrictionsQuerySchema>;

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'banned', 'restricted', 'staff']).default('all'),
  cursor,
  limit,
});
export type AdminUsersQueryDto = z.infer<typeof adminUsersQuerySchema>;

export const adminNoteSchema = z.object({ text: z.string().trim().min(1).max(2000) });
export type AdminNoteDto = z.infer<typeof adminNoteSchema>;

export const featureKeySchema = z.enum(FEATURE_KEYS as [FeatureKey, ...FeatureKey[]]);

export const killSwitchUpdateSchema = z.object({
  enabled: z.boolean(),
  disabledMessage: z.string().trim().max(280).nullable().optional(),
  reason,
});
export type KillSwitchUpdateDto = z.infer<typeof killSwitchUpdateSchema>;

export const announcementKindSchema = z.enum(['BANNER', 'MAINTENANCE']);
export const announcementToneSchema = z.enum(['INFO', 'WARNING', 'CRITICAL']);

export const announcementSchema = z
  .object({
    kind: announcementKindSchema.default('BANNER'),
    tone: announcementToneSchema.default('INFO'),
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(4000),
    isActive: z.boolean().default(false),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
  })
  .refine((value) => !value.startsAt || !value.endsAt || value.startsAt < value.endsAt, {
    path: ['endsAt'],
    message: 'End must be after start',
  });
export type AnnouncementDto = z.infer<typeof announcementSchema>;

export const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(3660).default(30),
  /** Rolling window in days for exact period totals (counted up to now, not by calendar day). */
  window: z.coerce.number().int().min(1).max(3660).optional(),
});
export type StatsQueryDto = z.infer<typeof statsQuerySchema>;

export const stepUpVerifySchema = z.object({
  response: z.record(z.string(), z.unknown()),
});
export type StepUpVerifyDto = z.infer<typeof stepUpVerifySchema>;

export interface ScopedRoleView {
  scopeType: RoleScopeType;
  scopeId: string;
  role: ScopedRole;
  permissions: AccessPermission[];
}

export interface ActiveRestrictionView {
  id: string;
  type: RestrictionType;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
}

export interface MePermissionsView {
  role: RoleOrUser;
  roles: PlatformRole[];
  permissions: AccessPermission[];
  scoped: ScopedRoleView[];
  restrictions: ActiveRestrictionView[];
  limits: {
    restrictionDurations: RestrictionDuration[];
    banDurations: RestrictionDuration[];
  };
}

export interface AuditLogView {
  id: string;
  actorId: string | null;
  actor: { id: string; username: string; displayName: string | null } | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  before: unknown;
  after: unknown;
  requestId: string | null;
  createdAt: string;
}

export interface RestrictionView extends ActiveRestrictionView {
  userId: string;
  user: { id: string; username: string; displayName: string | null; avatar: string | null };
  createdById: string | null;
  revokedAt: string | null;
  revokedById: string | null;
  revokeReason: string | null;
}

export interface UserRoleView {
  id: string;
  userId: string;
  user: { id: string; username: string; displayName: string | null; avatar: string | null };
  role: PlatformRole | ScopedRole;
  scopeType: RoleScopeType | 'platform';
  scopeId: string | null;
  grantedById: string | null;
  grantedAt: string;
  expiresAt: string | null;
  note: string | null;
  deniedPermissions: string[];
  source: 'database' | 'environment';
}

export interface AdminUserListItem {
  id: string;
  username: string;
  displayName: string | null;
  avatar: string | null;
  email: string | null;
  createdAt: string;
  isBanned: boolean;
  bannedUntil: string | null;
  role: RoleOrUser;
  activeRestrictions: number;
}

export interface AdminUserDetailView extends AdminUserListItem {
  bio: string | null;
  isVerified: boolean;
  isPrivate: boolean;
  lastSeenAt: string | null;
  bannedAt: string | null;
  bannedReason: string | null;
  counts: {
    posts: number;
    comments: number;
    reels: number;
    followers: number;
    following: number;
    reportsAgainst: number;
    reportsFiled: number;
    sessions: number;
  };
  roles: UserRoleView[];
  restrictions: RestrictionView[];
  notes: AdminNoteView[];
  recentAudit: AuditLogView[];
  sessions: Array<{
    id: string;
    device: string | null;
    createdAt: string;
    lastActiveAt: string | null;
  }>;
}

export interface AdminNoteView {
  id: string;
  userId: string;
  authorId: string | null;
  author: { id: string; username: string; displayName: string | null } | null;
  text: string;
  createdAt: string;
}

export interface FeatureSwitchView {
  key: FeatureKey;
  parent: FeatureKey | null;
  enabled: boolean;
  effective: boolean;
  disabledMessage: string | null;
  updatedAt: string | null;
  updatedBy: { id: string; username: string } | null;
}

export interface FeatureSwitchesPublicView {
  version: string;
  switches: Partial<Record<FeatureKey, boolean>>;
  messages: Partial<Record<FeatureKey, string>>;
}

export interface AnnouncementView {
  id: string;
  kind: 'BANNER' | 'MAINTENANCE';
  tone: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  body: string;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModeratedContentView {
  id: string;
  type: ModerationContentType;
  state: 'visible' | 'hidden' | 'deleted';
  hiddenAt: string | null;
  deletedAt: string | null;
}

export interface DailyStatPoint {
  date: string;
  value: number;
}

export interface AdminOverviewView {
  generatedAt: string;
  today: Record<string, number>;
  series: Record<string, DailyStatPoint[]>;
  queue: { pendingReports: number; activeRestrictions: number; activeBans: number };
  services: Array<{
    service: string;
    status: 'up' | 'down' | 'paused' | 'unknown';
    latencyMs: number | null;
  }>;
  disabledFeatures: FeatureKey[];
  /** Exact totals for the rolling window ending now; previous is the window before it. */
  window?: {
    days: number;
    metrics: Record<string, { value: number; previous: number | null }>;
  };
}

export interface StepUpStatusView {
  verifiedUntil: string | null;
  hasPasskey: boolean;
}

export type BusinessMetricKey =
  | 'users'
  | 'posts'
  | 'comments'
  | 'reels'
  | 'stories'
  | 'messages'
  | 'conversations'
  | 'communities';

export interface BusinessTotal {
  key: BusinessMetricKey;
  total: number;
  /** Created inside the selected period. */
  period: number;
  /** Created inside the period of equal length right before it. */
  previous: number;
}

export type RevenueCategory = 'decorations' | 'nameplates' | 'effects' | 'frames';

export interface BusinessOverviewView {
  generatedAt: string;
  days: number;
  totals: BusinessTotal[];
  audience: {
    dau: number;
    wau: number;
    mau: number;
    /** New users per day inside the period, oldest first. */
    signups: DailyStatPoint[];
    /** Registered users at the end of each day, oldest first. */
    cumulative: DailyStatPoint[];
  };
  revenue: {
    currency: 'USD';
    lifetimeCents: number;
    periodCents: number;
    previousCents: number;
    purchases: number;
    payingUsers: number;
    lifetimePayingUsers: number;
    byCategory: Array<{ category: RevenueCategory; cents: number; purchases: number }>;
    daily: Array<{ date: string; cents: number; purchases: number }>;
    topItems: Array<{
      category: RevenueCategory;
      name: string;
      rarity: string;
      purchases: number;
      cents: number;
    }>;
  };
  /** Subscriptions are not launched yet; the panel shows a placeholder until they are. */
  subscriptions: null;
}

export interface SecurityStaffMember {
  userId: string;
  username: string;
  displayName: string | null;
  roles: string[];
  passkeys: number;
  passkeyLastUsedAt: string | null;
  sessions: number;
  lastActiveAt: string | null;
  countries: string[];
  actions7d: number;
  grantedAt: string;
  expiresAt: string | null;
}
export interface SecurityControl {
  key: string;
  ok: boolean;
  detail: string;
}
export interface SecurityOverviewView {
  generatedAt: string;
  score: number;
  controls: SecurityControl[];
  staff: SecurityStaffMember[];
  privileged: {
    total7d: number;
    previous7d: number;
    offHours7d: number;
    daily: Array<{ date: string; value: number; sensitive: number }>;
    byAction: Array<{ action: string; count: number }>;
    byActor: Array<{ actorId: string | null; username: string | null; count: number }>;
    recentSensitive: Array<{
      id: string;
      action: string;
      actor: string | null;
      targetType: string;
      targetId: string | null;
      reason: string | null;
      createdAt: string;
    }>;
  };
  sessions: {
    active30d: number;
    active24h: number;
    created24h: number;
    countries: Array<{ country: string; count: number }>;
    platforms: Array<{ platform: string; count: number }>;
  };
  anomalies: {
    sharedIps: Array<{ ipMasked: string; accounts: number; sessions: number; lastSeenAt: string }>;
    sessionHeavyUsers: Array<{
      userId: string;
      username: string;
      sessions: number;
      countries: number;
    }>;
    staffWithoutPasskey: number;
    expiringRoles: number;
  };
}

export const revokeSessionsSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
export type RevokeSessionsDto = z.infer<typeof revokeSessionsSchema>;

export interface StaffSessionView {
  id: string;
  userId: string;
  username: string;
  role: string;
  deviceName: string | null;
  userAgent: string | null;
  ip: string | null;
  city: string | null;
  country: string | null;
  createdAt: string;
  lastActiveAt: string;
}
