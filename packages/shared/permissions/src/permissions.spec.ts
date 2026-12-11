import { describe, expect, it } from 'vitest';
import {
  PLATFORM_ROLE_PERMISSIONS,
  allowedBanDurations,
  allowedRestrictionDurations,
  can,
  canActOn,
  canAny,
  canGrantRole,
  canRevokeRole,
  resolvePermissions,
  restrictionExpiresAt,
} from './index.js';

const now = new Date('2026-12-11T12:00:00Z');

describe('resolvePermissions', () => {
  it('gives a plain user nothing', () => {
    const effective = resolvePermissions([], { now });
    expect(effective.role).toBe('user');
    expect(effective.permissions).toEqual([]);
  });

  it('treats env owners as owner even without grants', () => {
    const effective = resolvePermissions([], { isOwner: true, now });
    expect(effective.role).toBe('owner');
    expect(can(effective, 'roles.grant')).toBe(true);
  });

  it('never grants owner from a database row', () => {
    const effective = resolvePermissions(
      [{ role: 'owner', scopeType: null, scopeId: null, expiresAt: null }],
      { now },
    );
    expect(effective.role).toBe('user');
  });

  it('ignores expired grants', () => {
    const effective = resolvePermissions(
      [
        {
          role: 'admin',
          scopeType: null,
          scopeId: null,
          expiresAt: new Date('2026-12-11T11:59:59Z'),
        },
      ],
      { now },
    );
    expect(effective.role).toBe('user');
  });

  it('uses the highest role and merges permissions', () => {
    const effective = resolvePermissions(
      [
        { role: 'junior_moderator', scopeType: null, scopeId: null, expiresAt: null },
        { role: 'moderator', scopeType: null, scopeId: null, expiresAt: '2027-01-01T00:00:00Z' },
      ],
      { now },
    );
    expect(effective.role).toBe('moderator');
    expect(can(effective, 'post.delete.any')).toBe(true);
    expect(can(effective, 'user.ban.permanent')).toBe(false);
  });

  it('keeps community moderators inside their community', () => {
    const effective = resolvePermissions(
      [{ role: 'community_moderator', scopeType: 'community', scopeId: 'c1', expiresAt: null }],
      { now },
    );
    expect(effective.role).toBe('user');
    expect(can(effective, 'community.message.delete', { type: 'community', id: 'c1' })).toBe(true);
    expect(can(effective, 'community.message.delete', { type: 'community', id: 'c2' })).toBe(false);
    expect(can(effective, 'community.message.delete')).toBe(false);
    expect(canAny(effective, ['moderation.panel'])).toBe(true);
  });

  it('rejects scoped roles without a scope and platform roles with unknown names', () => {
    const effective = resolvePermissions(
      [
        { role: 'community_moderator', scopeType: null, scopeId: null, expiresAt: null },
        { role: 'superuser', scopeType: null, scopeId: null, expiresAt: null },
      ],
      { now },
    );
    expect(effective).toMatchObject({ role: 'user', permissions: [], scoped: [] });
  });
});

describe('role hierarchy', () => {
  it('builds strictly nested permission sets', () => {
    const junior = new Set(PLATFORM_ROLE_PERMISSIONS.junior_moderator);
    const moderator = new Set(PLATFORM_ROLE_PERMISSIONS.moderator);
    const admin = new Set(PLATFORM_ROLE_PERMISSIONS.admin);
    const owner = new Set(PLATFORM_ROLE_PERMISSIONS.owner);
    for (const permission of junior) expect(moderator.has(permission)).toBe(true);
    for (const permission of moderator) expect(admin.has(permission)).toBe(true);
    for (const permission of admin) expect(owner.has(permission)).toBe(true);
    expect(junior.has('post.delete.any')).toBe(false);
    expect(moderator.has('flags.write')).toBe(false);
  });

  it('blocks acting on equal or higher roles', () => {
    expect(canActOn('moderator', 'user')).toBe(true);
    expect(canActOn('moderator', 'junior_moderator')).toBe(true);
    expect(canActOn('moderator', 'moderator')).toBe(false);
    expect(canActOn('admin', 'owner')).toBe(false);
    expect(canActOn('owner', 'owner')).toBe(false);
  });

  it('only lets admins grant roles below their own', () => {
    expect(canGrantRole('moderator', 'junior_moderator')).toBe(false);
    expect(canGrantRole('admin', 'moderator')).toBe(true);
    expect(canGrantRole('admin', 'admin')).toBe(false);
    expect(canGrantRole('owner', 'admin')).toBe(true);
    expect(canGrantRole('admin', 'community_moderator')).toBe(true);
    expect(canRevokeRole('admin', 'moderator', 'admin')).toBe(false);
    expect(canRevokeRole('owner', 'admin', 'admin')).toBe(true);
  });
});

describe('restriction limits', () => {
  it('caps durations by role', () => {
    expect(allowedRestrictionDurations('junior_moderator')).toEqual(['1h', '24h']);
    expect(allowedRestrictionDurations('moderator')).toEqual(['1h', '24h', '7d', '30d']);
    expect(allowedRestrictionDurations('admin')).toContain('permanent');
    expect(allowedBanDurations('junior_moderator')).toEqual([]);
    expect(allowedBanDurations('moderator')).not.toContain('permanent');
  });

  it('computes expiry', () => {
    expect(restrictionExpiresAt('24h', now)?.toISOString()).toBe('2026-12-12T12:00:00.000Z');
    expect(restrictionExpiresAt('permanent', now)).toBeNull();
  });
});

describe('per-grant denied permissions', () => {
  it('removes only the denied permissions of that grant', () => {
    const result = resolvePermissions([
      {
        role: 'admin',
        scopeType: null,
        scopeId: null,
        expiresAt: null,
        denied: ['roles.grant', 'flags.write'],
      },
    ]);
    expect(result.permissions).not.toContain('roles.grant');
    expect(result.permissions).not.toContain('flags.write');
    expect(result.permissions).toContain('user.ban.permanent');
  });

  it('cannot add permissions and never touches owners', () => {
    const result = resolvePermissions(
      [
        {
          role: 'investor',
          scopeType: null,
          scopeId: null,
          expiresAt: null,
          denied: ['business.read'],
        },
      ],
      { isOwner: true },
    );
    expect(result.permissions).toContain('business.read');
  });

  it('gives the security role read access without moderation', () => {
    const result = resolvePermissions([
      { role: 'security', scopeType: null, scopeId: null, expiresAt: null },
    ]);
    expect(result.permissions).toContain('security.sessions.read');
    expect(result.permissions).not.toContain('user.ban.temp');
    expect(result.permissions).not.toContain('roles.grant');
  });
});
