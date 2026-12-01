import { z } from 'zod';
import { ReportCategory } from './posts';

export const ReportStatus = {
  PENDING: 'PENDING',
  REVIEWED: 'REVIEWED',
  DISMISSED: 'DISMISSED',
  ACTION_TAKEN: 'ACTION_TAKEN',
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const ModerationActionType = {
  REPORT_DISMISSED: 'REPORT_DISMISSED',
  BAN: 'BAN',
  UNBAN: 'UNBAN',
  CONTENT_DELETED: 'CONTENT_DELETED',
} as const;
export type ModerationActionType = (typeof ModerationActionType)[keyof typeof ModerationActionType];

export const adminReportsQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  category: z.nativeEnum(ReportCategory).optional(),
  cursor: z.string().max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminReportsQueryDto = z.infer<typeof adminReportsQuerySchema>;

export const moderationActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('DISMISS'),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal('BAN_USER'),
    reason: z.string().trim().min(3).max(500),
    deleteContent: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('DELETE_CONTENT'),
    note: z.string().trim().max(1000).optional(),
  }),
]);
export type ModerationActionDto = z.infer<typeof moderationActionSchema>;

export const banUserSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
export type BanUserDto = z.infer<typeof banUserSchema>;

export const moderationActionsQuerySchema = z.object({
  targetUserId: z.string().uuid().optional(),
  actionType: z.nativeEnum(ModerationActionType).optional(),
  cursor: z.string().max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ModerationActionsQueryDto = z.infer<typeof moderationActionsQuerySchema>;

export interface AdminReportView {
  id: string;
  category: ReportCategory;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; username: string; displayName: string | null };
  reported: { id: string; username: string; displayName: string | null; isBanned: boolean };
  post: { id: string; content: string; createdAt: string } | null;
  messageId: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  resolutionNote: string | null;
}

export interface ModerationActionView {
  id: string;
  moderatorId: string;
  targetUserId: string | null;
  targetPostId: string | null;
  reportId: string | null;
  actionType: ModerationActionType;
  reason: string | null;
  createdAt: string;
}
