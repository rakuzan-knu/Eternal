import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';
import type { ModerationContentType } from '@common/contracts';
import { AuditRepository, type AuditEntry } from '../access/audit.repository';

export interface ModeratedContentRow {
  id: string;
  authorId: string;
  hiddenAt: Date | null;
  deletedAt: Date | null;
}

export type ContentOperation = 'hide' | 'unhide' | 'delete' | 'restore';

const stateSelect = { id: true, hiddenAt: true, deletedAt: true } as const;

@Injectable()
export class AdminContentRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  async find(type: ModerationContentType, id: string): Promise<ModeratedContentRow | null> {
    if (type === 'post') {
      return this.prisma.post.findUnique({
        where: { id },
        select: { ...stateSelect, authorId: true },
      });
    }
    if (type === 'reel') {
      return this.prisma.reel.findUnique({
        where: { id },
        select: { ...stateSelect, authorId: true },
      });
    }
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: { ...stateSelect, userId: true },
    });
    return comment
      ? {
          id: comment.id,
          authorId: comment.userId,
          hiddenAt: comment.hiddenAt,
          deletedAt: comment.deletedAt,
        }
      : null;
  }

  async apply(
    type: ModerationContentType,
    id: string,
    operation: ContentOperation,
    actorId: string,
    reason: string,
    audit: AuditEntry,
  ): Promise<ModeratedContentRow | null> {
    const now = new Date();
    const data =
      operation === 'hide'
        ? { hiddenAt: now, hiddenById: actorId, hiddenReason: reason }
        : operation === 'unhide'
          ? { hiddenAt: null, hiddenById: null, hiddenReason: null }
          : operation === 'delete'
            ? { deletedAt: now, deletedById: actorId, deletionReason: reason }
            : { deletedAt: null, deletedById: null, deletionReason: null };
    const guard =
      operation === 'hide'
        ? { hiddenAt: null, deletedAt: null }
        : operation === 'unhide'
          ? { hiddenAt: { not: null } }
          : operation === 'delete'
            ? { deletedAt: null }
            : { deletedAt: { not: null } };

    return this.prisma.$transaction(async (tx) => {
      const where = { id, ...guard };
      const result =
        type === 'post'
          ? await tx.post.updateMany({ where, data })
          : type === 'reel'
            ? await tx.reel.updateMany({ where, data })
            : await tx.comment.updateMany({ where, data });
      if (result.count === 0) return null;
      await this.audit.insert(tx, {
        ...audit,
        targetType: type,
        targetId: id,
      });
      if (type === 'post') {
        return tx.post.findUnique({ where: { id }, select: { ...stateSelect, authorId: true } });
      }
      if (type === 'reel') {
        return tx.reel.findUnique({ where: { id }, select: { ...stateSelect, authorId: true } });
      }
      const comment = await tx.comment.findUnique({
        where: { id },
        select: { ...stateSelect, userId: true },
      });
      return comment
        ? {
            id: comment.id,
            authorId: comment.userId,
            hiddenAt: comment.hiddenAt,
            deletedAt: comment.deletedAt,
          }
        : null;
    });
  }
}
