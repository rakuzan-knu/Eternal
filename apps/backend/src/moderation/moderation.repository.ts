import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { AuditRepository, type AuditEntry } from '../access/audit.repository';
import type { AdminReportView, ModerationActionView } from '@common/contracts';
import type {
  ApplyReportActionInput,
  ApplyReportActionResult,
  IModerationRepository,
  ListActionsInput,
  ListReportsInput,
  ModerationReportRecord,
} from './interfaces/moderation-repository.interface';
import {
  toAdminReportView,
  toModerationActionView,
} from './interfaces/moderation-repository.interface';

const reportInclude = {
  reporter: { select: { id: true, username: true, displayName: true } },
  reported: { select: { id: true, username: true, displayName: true, isBanned: true } },
  post: { select: { id: true, content: true, createdAt: true } },
} satisfies Prisma.ReportInclude;

@Injectable()
export class ModerationRepository implements IModerationRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  async listReports(input: ListReportsInput): Promise<{
    items: AdminReportView[];
    nextCursor: string | null;
  }> {
    const rows = await this.prisma.report.findMany({
      where: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.category ? { category: input.category } : {}),
      },
      take: input.limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: reportInclude,
    });

    const hasMore = rows.length > input.limit;
    const page = hasMore ? rows.slice(0, input.limit) : rows;
    return {
      items: page.map(toAdminReportView),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async findReportById(reportId: string): Promise<ModerationReportRecord | null> {
    return this.prisma.report.findUnique({
      where: { id: reportId },
      include: reportInclude,
    });
  }

  async applyReportAction(input: ApplyReportActionInput): Promise<ApplyReportActionResult | null> {
    const result = await this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({
        where: { id: input.reportId },
        include: reportInclude,
      });
      if (!report) return null;

      const resolutionNote = input.note ?? input.reason ?? null;
      const review = {
        reviewedById: input.moderatorId,
        reviewedAt: new Date(),
        resolutionNote,
      };
      const targetPostId = report.postId;

      if (input.action === 'DISMISS') {
        await tx.report.update({
          where: { id: report.id },
          data: { status: 'DISMISSED', ...review },
        });
        await tx.moderationAction.create({
          data: {
            moderatorId: input.moderatorId,
            targetUserId: report.reportedId,
            targetPostId,
            reportId: report.id,
            actionType: 'REPORT_DISMISSED',
            reason: resolutionNote,
          },
        });
      } else {
        await tx.report.update({
          where: { id: report.id },
          data: { status: 'ACTION_TAKEN', ...review },
        });

        if (input.action === 'BAN_USER') {
          await tx.user.update({
            where: { id: report.reportedId },
            data: {
              isBanned: true,
              bannedAt: new Date(),
              bannedUntil: null,
              bannedReason: input.reason ?? resolutionNote,
            },
          });
          await tx.moderationAction.create({
            data: {
              moderatorId: input.moderatorId,
              targetUserId: report.reportedId,
              targetPostId,
              reportId: report.id,
              actionType: 'BAN',
              reason: input.reason ?? resolutionNote,
            },
          });
          if (input.deleteContent && targetPostId) {
            await tx.report.updateMany({
              where: { postId: targetPostId, status: { in: ['PENDING', 'REVIEWED'] } },
              data: {
                status: 'ACTION_TAKEN',
                reviewedById: input.moderatorId,
                reviewedAt: new Date(),
                resolutionNote,
              },
            });
            await tx.post.updateMany({
              where: { id: targetPostId, deletedAt: null },
              data: {
                deletedAt: new Date(),
                deletedById: input.moderatorId,
                deletionReason: resolutionNote,
              },
            });
          }
        } else {
          if (targetPostId) {
            await tx.report.updateMany({
              where: { postId: targetPostId, status: { in: ['PENDING', 'REVIEWED'] } },
              data: {
                status: 'ACTION_TAKEN',
                reviewedById: input.moderatorId,
                reviewedAt: new Date(),
                resolutionNote,
              },
            });
            await tx.post.updateMany({
              where: { id: targetPostId, deletedAt: null },
              data: {
                deletedAt: new Date(),
                deletedById: input.moderatorId,
                deletionReason: resolutionNote,
              },
            });
          }
          await tx.moderationAction.create({
            data: {
              moderatorId: input.moderatorId,
              targetUserId: report.reportedId,
              targetPostId,
              reportId: report.id,
              actionType: 'CONTENT_DELETED',
              reason: resolutionNote,
            },
          });
        }
      }

      await this.audit.insert(tx, {
        ...input.audit,
        targetId: report.id,
        after: {
          action: input.action,
          reportedUserId: report.reportedId,
          postId: targetPostId,
          deleteContent: input.deleteContent,
        },
      });

      const updated = await tx.report.findUnique({
        where: { id: report.id },
        include: reportInclude,
      });
      if (!updated) return null;

      return {
        report: toAdminReportView(updated),
        reportedUserId: report.reportedId,
        banned: input.action === 'BAN_USER',
        deletedPostId:
          (input.action === 'DELETE_CONTENT' ||
            (input.action === 'BAN_USER' && input.deleteContent)) &&
          targetPostId
            ? targetPostId
            : null,
      };
    });

    return result;
  }

  async banUser(input: {
    moderatorId: string;
    userId: string;
    reason: string;
    until: Date | null;
    audit: AuditEntry;
  }): Promise<ModerationActionView | null> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true },
      });
      if (!user) return null;

      await tx.user.update({
        where: { id: input.userId },
        data: {
          isBanned: true,
          bannedAt: new Date(),
          bannedUntil: input.until,
          bannedReason: input.reason,
        },
      });
      await this.audit.insert(tx, {
        ...input.audit,
        targetId: input.userId,
        after: { until: input.until ? input.until.toISOString() : null },
      });
      const action = await tx.moderationAction.create({
        data: {
          moderatorId: input.moderatorId,
          targetUserId: input.userId,
          actionType: 'BAN',
          reason: input.reason,
        },
      });
      return toModerationActionView(action);
    });
  }

  async unbanUser(input: {
    moderatorId: string;
    userId: string;
    audit: AuditEntry;
  }): Promise<ModerationActionView | null> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true, isBanned: true },
      });
      if (!user) return null;
      if (!user.isBanned) return null;

      await tx.user.update({
        where: { id: input.userId },
        data: { isBanned: false, bannedAt: null, bannedUntil: null, bannedReason: null },
      });
      await this.audit.insert(tx, { ...input.audit, targetId: input.userId });
      const action = await tx.moderationAction.create({
        data: {
          moderatorId: input.moderatorId,
          targetUserId: input.userId,
          actionType: 'UNBAN',
        },
      });
      return toModerationActionView(action);
    });
  }

  async listActions(input: ListActionsInput): Promise<{
    items: ModerationActionView[];
    nextCursor: string | null;
  }> {
    const rows = await this.prisma.moderationAction.findMany({
      where: {
        ...(input.targetUserId ? { targetUserId: input.targetUserId } : {}),
        ...(input.actionType ? { actionType: input.actionType } : {}),
      },
      take: input.limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    const hasMore = rows.length > input.limit;
    const page = hasMore ? rows.slice(0, input.limit) : rows;
    return {
      items: page.map(toModerationActionView),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async clearExpiredBans(now: Date): Promise<string[]> {
    const expired = await this.prisma.user.findMany({
      where: { isBanned: true, bannedUntil: { lte: now } },
      select: { id: true },
      take: 500,
    });
    if (expired.length === 0) return [];
    const ids = expired.map((row) => row.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { id: { in: ids }, isBanned: true, bannedUntil: { lte: now } },
        data: { isBanned: false, bannedAt: null, bannedUntil: null, bannedReason: null },
      });
      for (const id of ids) {
        await this.audit.insert(tx, {
          actorId: null,
          actorRole: 'system',
          action: 'user.ban.expire',
          targetType: 'user',
          targetId: id,
        });
      }
    });
    return ids;
  }
}
