import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Announcement } from '@prisma/client';
import type { AnnouncementDto, AnnouncementView } from '@common/contracts';
import type { AccessActor } from '../access/actor';
import { auditEntryFor } from '../access/audit.service';
import { CORE_SSE_BROADCAST_EVENT } from '../events/core-event-stream.types';
import { AdminInsightsRepository, type AnnouncementInput } from './admin-insights.repository';

const ACTIVE_CACHE_MS = 30_000;

function toView(row: Announcement): AnnouncementView {
  return {
    id: row.id,
    kind: row.kind,
    tone: row.tone,
    title: row.title,
    body: row.body,
    isActive: row.isActive,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toInput(dto: AnnouncementDto): AnnouncementInput {
  return {
    kind: dto.kind,
    tone: dto.tone,
    title: dto.title,
    body: dto.body,
    isActive: dto.isActive,
    startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
    endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
  };
}

@Injectable()
export class AnnouncementsService {
  private activeCache: { at: number; items: AnnouncementView[] } | null = null;

  constructor(
    private readonly repository: AdminInsightsRepository,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async list(): Promise<AnnouncementView[]> {
    return (await this.repository.listAnnouncements()).map(toView);
  }

  async active(): Promise<AnnouncementView[]> {
    const now = Date.now();
    if (this.activeCache && now - this.activeCache.at < ACTIVE_CACHE_MS)
      return this.activeCache.items;
    const items = (await this.repository.findActiveAnnouncements(new Date(now))).map(toView);
    this.activeCache = { at: now, items };
    return items;
  }

  async create(actor: AccessActor, dto: AnnouncementDto): Promise<AnnouncementView> {
    const row = await this.repository.createAnnouncement(
      toInput(dto),
      actor.id,
      auditEntryFor(actor, { action: 'announcement.create', targetType: 'announcement' }),
    );
    this.changed();
    return toView(row);
  }

  async update(actor: AccessActor, id: string, dto: AnnouncementDto): Promise<AnnouncementView> {
    const row = await this.repository.updateAnnouncement(
      id,
      toInput(dto),
      auditEntryFor(actor, { action: 'announcement.update', targetType: 'announcement' }),
    );
    if (!row) throw new NotFoundException('Announcement not found');
    this.changed();
    return toView(row);
  }

  async remove(actor: AccessActor, id: string): Promise<void> {
    const removed = await this.repository.deleteAnnouncement(
      id,
      auditEntryFor(actor, { action: 'announcement.delete', targetType: 'announcement' }),
    );
    if (!removed) throw new NotFoundException('Announcement not found');
    this.changed();
  }

  private changed(): void {
    this.activeCache = null;
    this.events?.emit(CORE_SSE_BROADCAST_EVENT, { event: 'announcements.updated', data: {} });
  }
}
