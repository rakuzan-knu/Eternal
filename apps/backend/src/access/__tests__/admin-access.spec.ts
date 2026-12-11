import 'reflect-metadata';
import { ForbiddenException, HttpException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import {
  resolvePermissions,
  type EffectivePermissions,
  type RoleOrUser,
} from '@social-network/shared-permissions';
import { AdminController } from '../../admin/admin.controller';
import { AdminAnnouncementsController } from '../../admin/announcements.controller';
import { AdminContentService } from '../../admin/admin-content.service';
import type { AdminContentRepository } from '../../admin/admin-content.repository';
import { AdminFeaturesController } from '../../feature-flags/feature-flags.controller';
import { ModerationController } from '../../moderation/moderation.controller';
import type { RedisService } from '../../redis/redis.service';
import type { AccessActor } from '../actor';
import type { AuditService } from '../audit.service';
import { PermissionsGuard } from '../permissions.guard';
import type { PermissionsService } from '../permissions.service';
import { REQUIRE_PERMISSION_KEY, RequirePermission } from '../require-permission.decorator';
import type { RestrictionsRepository } from '../restrictions.repository';
import { RestrictionsService } from '../restrictions.service';
import { StepUpGuard } from '../step-up.guard';

type Constructor = abstract new (...args: never[]) => object;

function routeHandlers(controller: Constructor): Array<{ name: string; handler: object }> {
  const proto = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== 'constructor')
    .map((name) => ({ name, handler: proto[name] }))
    .filter(
      (entry): entry is { name: string; handler: object } =>
        typeof entry.handler === 'function' &&
        Reflect.getMetadata(METHOD_METADATA, entry.handler) !== undefined,
    );
}

function guardsOf(target: object): unknown[] {
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[] | undefined) ?? [];
}

function grantsFor(role: RoleOrUser, isOwner = false): EffectivePermissions {
  return resolvePermissions(
    role === 'user' || role === 'owner'
      ? []
      : [{ role, scopeType: 'platform', scopeId: null, expiresAt: null }],
    { isOwner },
  );
}

function actor(role: RoleOrUser, id = `${role}-id`): AccessActor {
  return {
    id,
    permissions: grantsFor(role, role === 'owner'),
    context: { requestId: null, ipHash: null, userAgent: null },
  };
}

function contextFor(handler: object, request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('admin route protection', () => {
  const adminControllers: Constructor[] = [
    AdminController,
    AdminAnnouncementsController,
    ModerationController,
    AdminFeaturesController,
  ];

  it('declares a permission and the permissions guard on every admin route', () => {
    for (const controller of adminControllers) {
      const path = String(Reflect.getMetadata(PATH_METADATA, controller));
      expect(path.startsWith('admin')).toBe(true);
      expect(guardsOf(controller)).toContain(PermissionsGuard);
      const handlers = routeHandlers(controller);
      expect(handlers.length).toBeGreaterThan(0);
      for (const { name, handler } of handlers) {
        const requirement = Reflect.getMetadata(REQUIRE_PERMISSION_KEY, handler) as unknown;
        expect(requirement, `${controller.name}.${name}`).toBeDefined();
      }
    }
  });

  it('requires a fresh step-up for dangerous admin actions', () => {
    const dangerous: Array<[Constructor, string]> = [
      [AdminController, 'grantRole'],
      [AdminController, 'revokeRole'],
      [AdminController, 'exportAudit'],
      [ModerationController, 'banUser'],
      [AdminFeaturesController, 'update'],
    ];
    for (const [controller, name] of dangerous) {
      const handler = (controller.prototype as Record<string, object>)[name];
      expect(handler, `${controller.name}.${name}`).toBeDefined();
      expect(guardsOf(handler!), `${controller.name}.${name}`).toContain(StepUpGuard);
    }
  });

  it('requires step-up for a permanent ban issued from the report queue', async () => {
    const service = { applyReportAction: vi.fn().mockResolvedValue({ id: 'r' }) };
    const stepUp = { verifiedUntil: vi.fn().mockResolvedValue(null) };
    const controller = new ModerationController(service as never, stepUp as never);
    const actor = { id: 'mod' } as AccessActor;
    const user = { id: 'mod', sessionJti: 'jti' } as never;
    const reportId = '00000000-0000-4000-8000-000000000001';

    await expect(
      controller.applyReportAction(
        reportId,
        { action: 'BAN_USER', reason: 'spam', deleteContent: false },
        actor,
        user,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.applyReportAction).not.toHaveBeenCalled();

    await controller.applyReportAction(reportId, { action: 'DISMISS' }, actor, user);
    expect(service.applyReportAction).toHaveBeenCalledTimes(1);

    stepUp.verifiedUntil.mockResolvedValue(new Date(Date.now() + 60_000));
    await controller.applyReportAction(
      reportId,
      { action: 'BAN_USER', reason: 'spam', deleteContent: false },
      actor,
      user,
    );
    expect(service.applyReportAction).toHaveBeenCalledTimes(2);
  });
});

describe('PermissionsGuard', () => {
  function guardWith(role: RoleOrUser): PermissionsGuard {
    const permissions = {
      getEffective: vi.fn().mockResolvedValue(grantsFor(role, role === 'owner')),
    } as unknown as PermissionsService;
    return new PermissionsGuard(new Reflector(), permissions);
  }

  class Probe {
    @RequirePermission('report.read')
    read(): void {}

    @RequirePermission(['user.ban.permanent', 'roles.grant'], { mode: 'any' })
    dangerous(): void {}

    undeclared(): void {}
  }

  it('fails closed when a route declares no permission', async () => {
    await expect(
      guardWith('owner').canActivate(contextFor(Probe.prototype.undeclared, { user: { id: 'o' } })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies regular users and anonymous requests', async () => {
    await expect(
      guardWith('user').canActivate(contextFor(Probe.prototype.read, { user: { id: 'u' } })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      guardWith('moderator').canActivate(contextFor(Probe.prototype.read, {})),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('applies the role hierarchy and exposes permissions to the handler', async () => {
    const request: Record<string, unknown> = { user: { id: 'j' } };
    await expect(
      guardWith('junior_moderator').canActivate(contextFor(Probe.prototype.read, request)),
    ).resolves.toBe(true);
    expect(request.accessPermissions).toBeDefined();
    await expect(
      guardWith('junior_moderator').canActivate(
        contextFor(Probe.prototype.dangerous, { user: { id: 'j' } }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      guardWith('admin').canActivate(contextFor(Probe.prototype.dangerous, { user: { id: 'a' } })),
    ).resolves.toBe(true);
  });
});

describe('RestrictionsService limits', () => {
  function service(targetRole: RoleOrUser): {
    svc: RestrictionsService;
    create: ReturnType<typeof vi.fn>;
  } {
    const create = vi.fn();
    const permissions = {
      roleOf: vi.fn().mockResolvedValue(targetRole),
      userExists: vi.fn().mockResolvedValue(true),
    } as unknown as PermissionsService;
    const svc = new RestrictionsService(
      { create } as unknown as RestrictionsRepository,
      permissions,
      {} as RedisService,
    );
    return { svc, create };
  }

  it('rejects self restriction, durations above the role cap and equal or higher targets', async () => {
    const junior = actor('junior_moderator');
    const { svc, create } = service('user');
    await expect(
      svc.restrict(junior, junior.id, { type: 'POST', duration: '1h', reason: 'spam spam' }),
    ).rejects.toThrow('yourself');
    await expect(
      svc.restrict(junior, 'target', { type: 'POST', duration: '7d', reason: 'spam spam' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service('junior_moderator').svc.restrict(junior, 'peer', {
        type: 'POST',
        duration: '1h',
        reason: 'spam spam',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('AdminContentService', () => {
  function build(options: { authorRole: RoleOrUser; deletesToday?: number; applied?: boolean }) {
    const repository = {
      find: vi
        .fn()
        .mockResolvedValue({ id: 'p1', authorId: 'author', hiddenAt: null, deletedAt: null }),
      apply: vi
        .fn()
        .mockResolvedValue(
          options.applied === false
            ? null
            : { id: 'p1', authorId: 'author', hiddenAt: null, deletedAt: new Date() },
        ),
    };
    const permissions = { roleOf: vi.fn().mockResolvedValue(options.authorRole) };
    const audit = { countActionsSince: vi.fn().mockResolvedValue(options.deletesToday ?? 0) };
    const restrictions = { notify: vi.fn() };
    const redis = { delByPattern: vi.fn().mockResolvedValue(undefined) };
    const svc = new AdminContentService(
      repository as unknown as AdminContentRepository,
      permissions as unknown as PermissionsService,
      restrictions as unknown as RestrictionsService,
      audit as unknown as AuditService,
      redis as unknown as RedisService,
    );
    return { svc, repository, restrictions };
  }

  it('lets a moderator soft-delete user content, audits it and notifies the author', async () => {
    const { svc, repository, restrictions } = build({ authorRole: 'user' });
    const view = await svc.moderate(actor('moderator'), 'post', 'p1', 'delete', 'rule break');
    expect(view.state).toBe('deleted');
    expect(repository.apply).toHaveBeenCalledWith(
      'post',
      'p1',
      'delete',
      'moderator-id',
      'rule break',
      expect.objectContaining({ action: 'post.delete', actorRole: 'moderator' }),
    );
    expect(restrictions.notify).toHaveBeenCalledWith('author', expect.stringContaining('removed'));
  });

  it('denies juniors deletion and denies acting on staff of equal or higher rank', async () => {
    await expect(
      build({ authorRole: 'user' }).svc.moderate(
        actor('junior_moderator'),
        'post',
        'p1',
        'delete',
        'x',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      build({ authorRole: 'admin' }).svc.moderate(actor('moderator'), 'post', 'p1', 'hide', 'x'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('enforces the daily deletion budget for moderators but not for admins', async () => {
    await expect(
      build({ authorRole: 'user', deletesToday: 300 }).svc.moderate(
        actor('moderator'),
        'comment',
        'p1',
        'delete',
        'x',
      ),
    ).rejects.toBeInstanceOf(HttpException);
    await expect(
      build({ authorRole: 'user', deletesToday: 10_000 }).svc.moderate(
        actor('admin'),
        'comment',
        'p1',
        'delete',
        'x',
      ),
    ).resolves.toMatchObject({ state: 'deleted' });
  });
});
