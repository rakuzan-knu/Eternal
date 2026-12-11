import { Injectable } from '@nestjs/common';
import type { AdminNote, Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { AuditRepository, type AuditEntry } from '../access/audit.repository';

const userListSelect = {
  id: true,
  username: true,
  displayName: true,
  avatar: true,
  email: true,
  createdAt: true,
  isBanned: true,
  bannedUntil: true,
} satisfies Prisma.UserSelect;

export type AdminUserRow = Prisma.UserGetPayload<{ select: typeof userListSelect }>;

const userDetailSelect = {
  ...userListSelect,
  bio: true,
  isVerified: true,
  isPrivate: true,
  lastSeenAt: true,
  bannedAt: true,
  bannedReason: true,
  _count: {
    select: {
      posts: { where: { deletedAt: null } },
      comments: { where: { deletedAt: null } },
      reels: { where: { deletedAt: null } },
      followers: true,
      following: true,
      reportsReceived: true,
      reportsFiled: true,
      sessions: true,
    },
  },
  sessions: {
    select: { id: true, deviceName: true, createdAt: true, lastActiveAt: true },
    orderBy: { lastActiveAt: 'desc' },
    take: 10,
  },
} satisfies Prisma.UserSelect;

export type AdminUserDetailRow = Prisma.UserGetPayload<{ select: typeof userDetailSelect }>;

export type AdminNoteRow = AdminNote;
export interface UserBasicRow {
  id: string;
  username: string;
  displayName: string | null;
}

export interface AdminUsersFilter {
  q?: string | undefined;
  status: 'all' | 'banned' | 'restricted' | 'staff';
  staffIds: readonly string[];
  cursor: { createdAt: Date; id: string } | null;
  limit: number;
}

@Injectable()
export class AdminUsersRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  list(filter: AdminUsersFilter): Promise<AdminUserRow[]> {
    const now = new Date();
    const and: Prisma.UserWhereInput[] = [];
    if (filter.q) {
      const q = filter.q.replace(/^@/, '');
      and.push({
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { displayName: { contains: q, mode: 'insensitive' } },
          { email: { equals: q, mode: 'insensitive' } },
          ...(/^[0-9a-f-]{36}$/i.test(q) ? [{ id: q }] : []),
        ],
      });
    }
    if (filter.status === 'banned') and.push({ isBanned: true });
    if (filter.status === 'restricted') {
      and.push({
        restrictions: {
          some: { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        },
      });
    }
    if (filter.status === 'staff') {
      and.push({
        OR: [
          { id: { in: [...filter.staffIds] } },
          { staffRoles: { some: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
        ],
      });
    }
    if (filter.cursor) {
      and.push({
        OR: [
          { createdAt: { lt: filter.cursor.createdAt } },
          { createdAt: filter.cursor.createdAt, id: { lt: filter.cursor.id } },
        ],
      });
    }
    return this.prisma.user.findMany({
      where: and.length ? { AND: and } : {},
      select: userListSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filter.limit + 1,
    });
  }

  findDetail(id: string): Promise<AdminUserDetailRow | null> {
    return this.prisma.user.findUnique({ where: { id }, select: userDetailSelect });
  }

  findUsersBasic(ids: readonly string[]): Promise<UserBasicRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, username: true, displayName: true },
    });
  }

  listNotes(userId: string): Promise<AdminNoteRow[]> {
    return this.prisma.adminNote.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  createNote(
    userId: string,
    authorId: string,
    text: string,
    audit: AuditEntry,
  ): Promise<AdminNoteRow> {
    return this.prisma.$transaction(async (tx) => {
      const note = await tx.adminNote.create({
        data: { userId, authorId, text },
      });
      await this.audit.insert(tx, { ...audit, targetId: userId, after: { noteId: note.id } });
      return note;
    });
  }
}
