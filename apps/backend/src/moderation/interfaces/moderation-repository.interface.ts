import type {
  ModerationAction,
  ModerationActionType,
  Prisma,
  ReportCategory,
  ReportStatus,
} from '@prisma/client';
import type { AdminReportView, ModerationActionView } from '@common/contracts';
import type { AuditEntry } from '../../access/audit.repository';

export const MODERATION_REPOSITORY = Symbol('MODERATION_REPOSITORY');

export type ModerationReportRecord = Prisma.ReportGetPayload<{
  include: {
    reporter: { select: { id: true; username: true; displayName: true } };
    reported: { select: { id: true; username: true; displayName: true; isBanned: true } };
    post: { select: { id: true; content: true; createdAt: true } };
  };
}>;

export interface ListReportsInput {
  status?: ReportStatus | undefined;
  category?: ReportCategory | undefined;
  cursor?: string | undefined;
  limit: number;
}

export interface ListActionsInput {
  targetUserId?: string | undefined;
  actionType?: ModerationActionType | undefined;
  cursor?: string | undefined;
  limit: number;
}

export interface ApplyReportActionInput {
  reportId: string;
  moderatorId: string;
  action: 'DISMISS' | 'BAN_USER' | 'DELETE_CONTENT';
  reason?: string | undefined;
  note?: string | undefined;
  deleteContent: boolean;
  audit: AuditEntry;
}

export interface ApplyReportActionResult {
  report: AdminReportView;
  reportedUserId: string;
  banned: boolean;
  deletedPostId: string | null;
}

export interface IModerationRepository {
  listReports(input: ListReportsInput): Promise<{
    items: AdminReportView[];
    nextCursor: string | null;
  }>;
  findReportById(reportId: string): Promise<ModerationReportRecord | null>;
  applyReportAction(input: ApplyReportActionInput): Promise<ApplyReportActionResult | null>;
  banUser(input: {
    moderatorId: string;
    userId: string;
    reason: string;
    until: Date | null;
    audit: AuditEntry;
  }): Promise<ModerationActionView | null>;
  unbanUser(input: {
    moderatorId: string;
    userId: string;
    audit: AuditEntry;
  }): Promise<ModerationActionView | null>;
  clearExpiredBans(now: Date): Promise<string[]>;
  listActions(input: ListActionsInput): Promise<{
    items: ModerationActionView[];
    nextCursor: string | null;
  }>;
}

export function toAdminReportView(report: ModerationReportRecord): AdminReportView {
  return {
    id: report.id,
    category: report.category,
    details: report.details,
    status: report.status,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    reporter: {
      id: report.reporter.id,
      username: report.reporter.username,
      displayName: report.reporter.displayName,
    },
    reported: {
      id: report.reported.id,
      username: report.reported.username,
      displayName: report.reported.displayName,
      isBanned: report.reported.isBanned,
    },
    post: report.post
      ? {
          id: report.post.id,
          content: report.post.content,
          createdAt: report.post.createdAt.toISOString(),
        }
      : null,
    messageId: report.messageId,
    reviewedById: report.reviewedById,
    reviewedAt: report.reviewedAt ? report.reviewedAt.toISOString() : null,
    resolutionNote: report.resolutionNote,
  };
}

export function toModerationActionView(action: ModerationAction): ModerationActionView {
  return {
    id: action.id,
    moderatorId: action.moderatorId,
    targetUserId: action.targetUserId,
    targetPostId: action.targetPostId,
    reportId: action.reportId,
    actionType: action.actionType,
    reason: action.reason,
    createdAt: action.createdAt.toISOString(),
  };
}
