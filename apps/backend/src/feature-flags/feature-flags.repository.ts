import { Injectable } from '@nestjs/common';
import type { FeatureFlag, Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import type { IFeatureFlagsRepository } from './interfaces/feature-flags-repository.interface';
import { AuditRepository, type AuditEntry } from '../access/audit.repository';

function snapshot(flag: FeatureFlag | null): Prisma.InputJsonValue | null {
  if (!flag) return null;
  return {
    key: flag.key,
    kind: flag.kind,
    isEnabled: flag.isEnabled,
    rolloutPercentage: flag.rolloutPercentage,
    targetRoles: flag.targetRoles,
    targetUserCount: flag.targetUserIds.length,
    disabledMessage: flag.disabledMessage,
  };
}

@Injectable()
export class FeatureFlagsRepository implements IFeatureFlagsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  async findAll(): Promise<FeatureFlag[]> {
    return this.prisma.featureFlag.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByKey(key: string): Promise<FeatureFlag | null> {
    return this.prisma.featureFlag.findUnique({
      where: { key },
    });
  }

  async create(data: Prisma.FeatureFlagCreateInput): Promise<FeatureFlag> {
    return this.prisma.featureFlag.create({
      data,
    });
  }

  async update(key: string, data: Prisma.FeatureFlagUpdateInput): Promise<FeatureFlag> {
    return this.prisma.featureFlag.update({
      where: { key },
      data,
    });
  }

  async delete(key: string): Promise<void> {
    await this.prisma.featureFlag.delete({
      where: { key },
    });
  }

  findKillSwitches(): Promise<FeatureFlag[]> {
    return this.prisma.featureFlag.findMany({ where: { kind: 'KILL_SWITCH' } });
  }

  setKillSwitch(
    input: {
      key: string;
      description: string;
      enabled: boolean;
      disabledMessage: string | null;
      updatedById: string;
    },
    audit: AuditEntry,
  ): Promise<{ before: FeatureFlag | null; after: FeatureFlag }> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.featureFlag.findUnique({ where: { key: input.key } });
      const after = await tx.featureFlag.upsert({
        where: { key: input.key },
        create: {
          key: input.key,
          description: input.description,
          kind: 'KILL_SWITCH',
          isEnabled: input.enabled,
          rolloutPercentage: 100,
          disabledMessage: input.disabledMessage,
          updatedById: input.updatedById,
        },
        update: {
          kind: 'KILL_SWITCH',
          isEnabled: input.enabled,
          disabledMessage: input.disabledMessage,
          updatedById: input.updatedById,
        },
      });
      await this.audit.insert(tx, { ...audit, before: snapshot(before), after: snapshot(after) });
      return { before, after };
    });
  }

  createAudited(data: Prisma.FeatureFlagCreateInput, audit: AuditEntry): Promise<FeatureFlag> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.featureFlag.create({ data });
      await this.audit.insert(tx, { ...audit, before: null, after: snapshot(created) });
      return created;
    });
  }

  updateAudited(
    key: string,
    data: Prisma.FeatureFlagUpdateInput,
    audit: AuditEntry,
  ): Promise<FeatureFlag> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.featureFlag.findUnique({ where: { key } });
      const updated = await tx.featureFlag.update({ where: { key }, data });
      await this.audit.insert(tx, { ...audit, before: snapshot(before), after: snapshot(updated) });
      return updated;
    });
  }

  deleteAudited(key: string, audit: AuditEntry): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.featureFlag.findUnique({ where: { key } });
      await tx.featureFlag.delete({ where: { key } });
      await this.audit.insert(tx, { ...audit, before: snapshot(before), after: null });
    });
  }
}
