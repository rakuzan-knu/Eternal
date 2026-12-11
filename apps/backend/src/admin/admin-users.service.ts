import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { can } from '@social-network/shared-permissions';
import type {
  AdminNoteDto,
  AdminNoteView,
  AdminUserDetailView,
  AdminUserListItem,
  AdminUsersQueryDto,
} from '@common/contracts';
import type { AccessActor } from '../access/actor';
import { AuditService, auditEntryFor } from '../access/audit.service';
import { PermissionsService } from '../access/permissions.service';
import { platformOwnerIds } from '../access/platform-owners';
import { RestrictionsService } from '../access/restrictions.service';
import { RolesService } from '../access/roles.service';
import {
  AdminUsersRepository,
  type AdminNoteRow,
  type AdminUserRow,
  type UserBasicRow,
} from './admin-users.repository';

function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, 'utf8').toString('base64url');
}

function decodeCursor(value: string | undefined): { createdAt: Date; id: string } | null {
  if (!value) return null;
  const [iso, id] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  const createdAt = iso ? new Date(iso) : null;
  if (!createdAt || Number.isNaN(createdAt.getTime()) || !id || id.length > 64) {
    throw new BadRequestException('Invalid cursor');
  }
  return { createdAt, id };
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly repository: AdminUsersRepository,
    private readonly permissions: PermissionsService,
    private readonly restrictions: RestrictionsService,
    private readonly roles: RolesService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async list(
    actor: AccessActor,
    query: AdminUsersQueryDto,
  ): Promise<{ items: AdminUserListItem[]; nextCursor: string | null }> {
    const rows = await this.repository.list({
      q: query.q,
      status: query.status,
      staffIds: [...platformOwnerIds(this.config)],
      cursor: decodeCursor(query.cursor),
      limit: query.limit,
    });
    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;
    const counts = await this.restrictions.countActiveFor(page.map((row) => row.id));
    const items = await Promise.all(
      page.map((row) => this.toListItem(actor, row, counts.get(row.id) ?? 0)),
    );
    const last = page[page.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
  }

  async detail(actor: AccessActor, userId: string): Promise<AdminUserDetailView> {
    const row = await this.repository.findDetail(userId);
    if (!row) throw new NotFoundException('User not found');
    const [roles, restrictions, notes, audit, counts] = await Promise.all([
      this.roles.list(userId),
      this.restrictions.list({ userId, active: false, limit: 50 }),
      this.repository.listNotes(userId),
      can(actor.permissions, 'audit.read')
        ? this.audit.list({ targetId: userId, limit: 20 })
        : Promise.resolve({ items: [], nextCursor: null }),
      this.restrictions.countActiveFor([userId]),
    ]);
    const base = await this.toListItem(actor, row, counts.get(userId) ?? 0);
    const showPrivate = can(actor.permissions, 'user.read.private');
    return {
      ...base,
      bio: row.bio,
      isVerified: row.isVerified,
      isPrivate: row.isPrivate,
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
      bannedAt: row.bannedAt?.toISOString() ?? null,
      bannedReason: row.bannedReason,
      counts: {
        posts: row._count.posts,
        comments: row._count.comments,
        reels: row._count.reels,
        followers: row._count.followers,
        following: row._count.following,
        reportsAgainst: row._count.reportsReceived,
        reportsFiled: row._count.reportsFiled,
        sessions: row._count.sessions,
      },
      roles,
      restrictions: restrictions.items,
      notes: await this.toNoteViews(notes),
      recentAudit: audit.items,
      sessions: showPrivate
        ? row.sessions.map((session) => ({
            id: session.id,
            device: session.deviceName,
            createdAt: session.createdAt.toISOString(),
            lastActiveAt: session.lastActiveAt.toISOString(),
          }))
        : [],
    };
  }

  async addNote(actor: AccessActor, userId: string, dto: AdminNoteDto): Promise<AdminNoteView> {
    if (!(await this.permissions.userExists(userId))) throw new NotFoundException('User not found');
    const note = await this.repository.createNote(
      userId,
      actor.id,
      dto.text,
      auditEntryFor(actor, { action: 'user.note.create', targetType: 'user' }),
    );
    const [view] = await this.toNoteViews([note]);
    if (!view) throw new NotFoundException('Note not found');
    return view;
  }

  private async toListItem(
    actor: AccessActor,
    row: AdminUserRow,
    activeRestrictions: number,
  ): Promise<AdminUserListItem> {
    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      avatar: row.avatar,
      email: can(actor.permissions, 'user.read.private') ? row.email : null,
      createdAt: row.createdAt.toISOString(),
      isBanned: row.isBanned && (!row.bannedUntil || row.bannedUntil.getTime() > Date.now()),
      bannedUntil: row.bannedUntil?.toISOString() ?? null,
      role: await this.permissions.roleOf(row.id),
      activeRestrictions,
    };
  }

  private async toNoteViews(notes: readonly AdminNoteRow[]): Promise<AdminNoteView[]> {
    const authorIds = [
      ...new Set(notes.map((note) => note.authorId).filter((id): id is string => !!id)),
    ];
    const authors = new Map<string, UserBasicRow>(
      (await this.repository.findUsersBasic(authorIds)).map((user) => [user.id, user]),
    );
    return notes.map((note) => ({
      id: note.id,
      userId: note.userId,
      authorId: note.authorId,
      author: note.authorId ? (authors.get(note.authorId) ?? null) : null,
      text: note.text,
      createdAt: note.createdAt.toISOString(),
    }));
  }
}
