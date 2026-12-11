import type { PlatformRole, ScopedRole } from './roles.js';

export const PERMISSIONS = [
  'moderation.panel',
  'post.hide.any',
  'post.delete.any',
  'post.restore.any',
  'comment.hide.any',
  'comment.delete.any',
  'comment.restore.any',
  'reel.hide.any',
  'reel.delete.any',
  'reel.restore.any',
  'story.delete.any',
  'user.read',
  'user.read.private',
  'user.note.write',
  'user.restrict.post',
  'user.restrict.comment',
  'user.restrict.message',
  'user.restrict.reel',
  'user.restrict.story',
  'user.restrict.community',
  'user.restrict.revoke',
  'user.ban.temp',
  'user.ban.permanent',
  'user.unban',
  'report.read',
  'report.resolve',
  'flags.read',
  'flags.write',
  'roles.read',
  'roles.grant',
  'audit.read',
  'audit.export',
  'dashboard.read',
  'business.read',
  'security.read',
  'security.sessions.revoke',
  'announcement.write',
  'community.message.delete',
  'community.member.restrict',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

const JUNIOR_MODERATOR: readonly Permission[] = [
  'moderation.panel',
  'post.hide.any',
  'comment.hide.any',
  'reel.hide.any',
  'user.read',
  'user.restrict.post',
  'user.restrict.comment',
  'user.restrict.message',
  'user.restrict.reel',
  'user.restrict.story',
  'user.restrict.community',
  'report.read',
  'report.resolve',
];

const MODERATOR: readonly Permission[] = [
  ...JUNIOR_MODERATOR,
  'post.delete.any',
  'post.restore.any',
  'comment.delete.any',
  'comment.restore.any',
  'reel.delete.any',
  'reel.restore.any',
  'story.delete.any',
  'user.note.write',
  'user.restrict.revoke',
  'user.ban.temp',
  'user.unban',
  'audit.read',
  'flags.read',
];

const ADMIN: readonly Permission[] = [
  ...MODERATOR,
  'user.read.private',
  'user.ban.permanent',
  'flags.write',
  'roles.read',
  'roles.grant',
  'audit.export',
  'dashboard.read',
  'business.read',
  'security.read',
  'security.sessions.revoke',
  'announcement.write',
];

/** Read-only business metrics: no user data, no actions. */
const INVESTOR: readonly Permission[] = ['business.read'];

const OWNER: readonly Permission[] = [...PERMISSIONS];

export const PLATFORM_ROLE_PERMISSIONS: Readonly<Record<PlatformRole, readonly Permission[]>> = {
  investor: INVESTOR,
  junior_moderator: JUNIOR_MODERATOR,
  moderator: MODERATOR,
  admin: ADMIN,
  owner: OWNER,
};

export const SCOPED_ROLE_PERMISSIONS: Readonly<Record<ScopedRole, readonly Permission[]>> = {
  community_moderator: [
    'moderation.panel',
    'community.message.delete',
    'community.member.restrict',
    'report.resolve',
  ],
};

export const MODERATION_PERMISSIONS: readonly Permission[] = JUNIOR_MODERATOR;
