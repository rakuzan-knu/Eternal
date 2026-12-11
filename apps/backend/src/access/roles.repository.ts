import { Injectable } from '@nestjs/common';
import type { Prisma, StaffRole, UserRole } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { AuditRepository, type AuditEntry } from './audit.repository';

export type UserRoleWithUser = UserRole & {
  user: { id: string; username: string; displayName: string | null; avatar: string | null };
};

const userSelect = {
  select: { id: true, username: true, displayName: true, avatar: true },
} as const;

@Injectable()
export class RolesRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  findGrants(userId: string): Promise<UserRole[]> {
    return this.prisma.userRole.findMany({ where: { userId } });
  }

  findById(id: string): Promise<UserRoleWithUser | null> {
    return this.prisma.userRole.findUnique({ where: { id }, include: { user: userSelect } });
  }

  list(filter: { userId?: string }): Promise<UserRoleWithUser[]> {
    return this.prisma.userRole.findMany({
      where: filter.userId ? { userId: filter.userId } : {},
      include: { user: userSelect },
      orderBy: [{ grantedAt: 'desc' }, { id: 'desc' }],
      take: 500,
    });
  }

  findUserBasics(
    ids: string[],
  ): Promise<
    Array<{ id: string; username: string; displayName: string | null; avatar: string | null }>
  > {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, username: true, displayName: true, avatar: true },
    });
  }

  communityExists(id: string): Promise<boolean> {
    return this.prisma.community
      .findUnique({ where: { id }, select: { id: true } })
      .then((row) => row !== null);
  }

  userExists(id: string): Promise<boolean> {
    return this.prisma.user
      .findUnique({ where: { id }, select: { id: true } })
      .then((row) => row !== null);
  }

  async grant(
    input: {
      userId: string;
      role: StaffRole;
      scopeType: 'platform' | 'community';
      scopeId: string;
      grantedById: string;
      expiresAt: Date | null;
      note: string | null;
      deniedPermissions: string[];
    },
    audit: AuditEntry,
  ): Promise<{ role: UserRoleWithUser; previous: UserRole | null }> {
    return this.prisma.$transaction(async (tx) => {
      const previous =
        input.scopeType === 'platform'
          ? await tx.userRole.findFirst({ where: { userId: input.userId, scopeType: 'platform' } })
          : await tx.userRole.findFirst({
              where: {
                userId: input.userId,
                role: input.role,
                scopeType: input.scopeType,
                scopeId: input.scopeId,
              },
            });
      if (previous) await tx.userRole.delete({ where: { id: previous.id } });
      const role = await tx.userRole.create({
        data: {
          userId: input.userId,
          role: input.role,
          scopeType: input.scopeType,
          scopeId: input.scopeId,
          grantedById: input.grantedById,
          expiresAt: input.expiresAt,
          note: input.note,
          deniedPermissions: input.deniedPermissions,
        },
        include: { user: userSelect },
      });
      await this.audit.insert(tx, {
        ...audit,
        targetId: input.userId,
        before: previous ? serializeRole(previous) : null,
        after: serializeRole(role),
      });
      return { role, previous };
    });
  }

  async setDenied(
    id: string,
    denied: string[],
    audit: AuditEntry,
  ): Promise<UserRoleWithUser | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userRole.findUnique({ where: { id } });
      if (!existing) return null;
      const role = await tx.userRole.update({
        where: { id },
        data: { deniedPermissions: denied },
        include: { user: userSelect },
      });
      await this.audit.insert(tx, {
        ...audit,
        targetId: existing.userId,
        before: serializeRole(existing),
        after: serializeRole(role),
      });
      return role;
    });
  }

  async revoke(id: string, audit: AuditEntry): Promise<UserRole | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userRole.findUnique({ where: { id } });
      if (!existing) return null;
      await tx.userRole.delete({ where: { id } });
      await this.audit.insert(tx, {
        ...audit,
        targetId: existing.userId,
        before: serializeRole(existing),
        after: null,
      });
      return existing;
    });
  }
}

function serializeRole(role: UserRole): Prisma.InputJsonValue {
  return {
    id: role.id,
    role: role.role,
    scopeType: role.scopeType,
    scopeId: role.scopeId,
    deniedPermissions: role.deniedPermissions,
    expiresAt: role.expiresAt?.toISOString() ?? null,
  };
}
