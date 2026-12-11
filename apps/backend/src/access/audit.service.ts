import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuditLogView, AuditQueryDto } from '@common/contracts';
import type { AccessActor } from './actor';
import {
  AuditRepository,
  type AuditEntry,
  type AuditFilter,
  type AuditLogWithActor,
} from './audit.repository';

const SENSITIVE_KEYS =
  /pass(word)?|token|secret|hash|otp|cookie|authorization|api_?key|private_?key|jti/i;

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function redactAuditValue(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (depth > 4) return '[depth]';
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value))
    return value.slice(0, 50).map((item) => redactAuditValue(item, depth + 1));
  if (typeof value === 'object') {
    const out = new Map<string, Prisma.InputJsonValue | null>();
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      if (UNSAFE_KEYS.has(key)) continue;
      out.set(key, SENSITIVE_KEYS.test(key) ? '[redacted]' : redactAuditValue(item, depth + 1));
    }
    return Object.fromEntries(out) as Prisma.InputJsonObject;
  }
  if (typeof value === 'string') return value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  return null;
}

export function auditEntryFor(
  actor: AccessActor,
  entry: Omit<AuditEntry, 'actorId' | 'actorRole' | 'requestId' | 'ipHash' | 'userAgent'>,
): AuditEntry {
  return {
    ...entry,
    before: redactAuditValue(entry.before),
    after: redactAuditValue(entry.after),
    actorId: actor.id,
    actorRole: actor.permissions.role,
    requestId: actor.context.requestId,
    ipHash: actor.context.ipHash,
    userAgent: actor.context.userAgent,
  };
}

export function toAuditView(row: AuditLogWithActor): AuditLogView {
  return {
    id: row.id,
    actorId: row.actorId,
    actor: row.actor,
    actorRole: row.actorRole,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    reason: row.reason,
    before: row.before,
    after: row.after,
    requestId: row.requestId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function encodeAuditCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, 'utf8').toString('base64url');
}

export function decodeAuditCursor(
  cursor: string | undefined,
): { createdAt: Date; id: string } | undefined {
  if (!cursor) return undefined;
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const createdAt = new Date(iso ?? '');
  if (!id || Number.isNaN(createdAt.getTime())) return undefined;
  return { createdAt, id };
}

const CSV_COLUMNS = [
  'createdAt',
  'actorId',
  'actorUsername',
  'actorRole',
  'action',
  'targetType',
  'targetId',
  'reason',
  'requestId',
] as const;

function csvCell(value: string | null | undefined): string {
  let text = value ?? '';
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  record(
    actor: AccessActor,
    entry: Omit<AuditEntry, 'actorId' | 'actorRole' | 'requestId' | 'ipHash' | 'userAgent'>,
  ) {
    return this.repository.create(auditEntryFor(actor, entry));
  }

  async list(query: AuditQueryDto): Promise<{ items: AuditLogView[]; nextCursor: string | null }> {
    const rows = await this.repository.list(this.filter(query), {
      cursor: decodeAuditCursor(query.cursor),
      limit: query.limit,
    });
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toAuditView),
      nextCursor: rows.length > query.limit && last ? encodeAuditCursor(last) : null,
    };
  }

  async *exportCsv(query: Omit<AuditQueryDto, 'cursor' | 'limit'>): AsyncGenerator<string> {
    yield `${CSV_COLUMNS.join(',')}\n`;
    for await (const batch of this.repository.stream(this.filter(query))) {
      yield batch
        .map((row) =>
          [
            row.createdAt.toISOString(),
            row.actorId,
            row.actor?.username ?? null,
            row.actorRole,
            row.action,
            row.targetType,
            row.targetId,
            row.reason,
            row.requestId,
          ]
            .map(csvCell)
            .join(','),
        )
        .join('\n')
        .concat('\n');
    }
  }

  countActionsSince(actorId: string, actions: string[], since: Date): Promise<number> {
    return this.repository.countSince({ actorId, actions, since });
  }

  private filter(query: Omit<AuditQueryDto, 'cursor' | 'limit'>): AuditFilter {
    return {
      actorId: query.actorId,
      targetType: query.targetType,
      targetId: query.targetId,
      action: query.action,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    };
  }
}
