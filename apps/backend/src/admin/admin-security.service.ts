import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ROLE_RANK } from '@social-network/shared-permissions';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import {
  getRegistrationPolicy,
  type SecurityControl,
  type SecurityOverviewView,
  type StaffSessionView,
} from '@common/contracts';
import { PermissionsService } from '../access/permissions.service';
import type { AccessActor } from '../access/actor';
import { AuditService } from '../access/audit.service';
import { platformOwnerIds } from '../access/platform-owners';
import { TokenRevocationService } from '../auth/token-revocation.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Audit actions that change who can do what, or touch data at scale. */
const SENSITIVE = [
  'role',
  'flag',
  'feature',
  'ban',
  'permanent',
  'export',
  'session',
  'announcement',
];

function isSensitive(action: string): boolean {
  const lower = action.toLowerCase();
  return SENSITIVE.some((word) => lower.includes(word));
}

/** Keeps only the network part of an IP, so the panel never shows a full address. */
export function maskIp(ip: string): string {
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}::/48`;
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts.slice(0, 3).join('.')}.x` : 'unknown';
}

function platformOf(userAgent: string | null): string {
  const ua = (userAgent ?? '').toLowerCase();
  if (!ua) return 'Неизвестно';
  if (ua.includes('electron')) return 'Десктоп-приложение';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ios')) return 'iOS';
  if (ua.includes('android')) return 'Android';
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('linux')) return 'Linux';
  if (ua.includes('bot') || ua.includes('curl') || ua.includes('python')) return 'Скрипты и боты';
  return 'Другое';
}

@Injectable()
export class AdminSecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly revocation: TokenRevocationService,
    private readonly permissions: PermissionsService,
  ) {}

  async overview(): Promise<SecurityOverviewView> {
    const now = Date.now();
    const week = new Date(now - 7 * DAY_MS);
    const twoWeeks = new Date(now - 14 * DAY_MS);
    const month = new Date(now - 30 * DAY_MS);
    const day = new Date(now - DAY_MS);

    const [roles, auditRows, previous7d, sessionStats, countries, uaRows, sharedIps, heavy] =
      await Promise.all([
        this.prisma.userRole.findMany({
          where: {
            scopeType: 'platform',
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(now) } }],
          },
          select: {
            role: true,
            grantedAt: true,
            expiresAt: true,
            userId: true,
            user: {
              select: {
                username: true,
                displayName: true,
                staffPasskeys: { select: { lastUsedAt: true } },
                sessions: { select: { lastActiveAt: true, country: true } },
              },
            },
          },
        }),
        this.prisma.auditLog.findMany({
          where: { createdAt: { gte: twoWeeks } },
          select: {
            id: true,
            action: true,
            actorId: true,
            targetType: true,
            targetId: true,
            reason: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 20_000,
        }),
        this.prisma.auditLog.count({ where: { createdAt: { gte: twoWeeks, lt: week } } }),
        Promise.all([
          this.prisma.session.count({ where: { lastActiveAt: { gte: month } } }),
          this.prisma.session.count({ where: { lastActiveAt: { gte: day } } }),
          this.prisma.session.count({ where: { createdAt: { gte: day } } }),
        ]),
        this.prisma.session.groupBy({
          by: ['country'],
          where: { lastActiveAt: { gte: month } },
          _count: { _all: true },
          orderBy: { _count: { country: 'desc' } },
          take: 10,
        }),
        this.prisma.session.findMany({
          where: { lastActiveAt: { gte: month } },
          select: { userAgent: true },
          take: 20_000,
        }),
        this.prisma.$queryRaw<
          Array<{ ip: string; accounts: bigint; sessions: bigint; last_seen: Date }>
        >(Prisma.sql`
          SELECT ip, COUNT(DISTINCT "userId") AS accounts, COUNT(*) AS sessions, MAX("lastActiveAt") AS last_seen
            FROM "Session"
           WHERE ip IS NOT NULL AND "lastActiveAt" >= ${month}
           GROUP BY ip
          HAVING COUNT(DISTINCT "userId") >= 5
           ORDER BY accounts DESC
           LIMIT 10`),
        this.prisma.$queryRaw<
          Array<{ user_id: string; username: string; sessions: bigint; countries: bigint }>
        >(Prisma.sql`
          SELECT s."userId" AS user_id, u.username, COUNT(*) AS sessions, COUNT(DISTINCT s.country) AS countries
            FROM "Session" s JOIN "User" u ON u.id = s."userId"
           WHERE s."lastActiveAt" >= ${month}
           GROUP BY s."userId", u.username
          HAVING COUNT(*) >= 15 OR COUNT(DISTINCT s.country) >= 4
           ORDER BY sessions DESC
           LIMIT 10`),
      ]);

    const recent = auditRows.filter((row) => row.createdAt >= week);
    const actionsByActor = new Map<string | null, number>();
    const byAction = new Map<string, number>();
    let offHours = 0;
    for (const row of recent) {
      actionsByActor.set(row.actorId, (actionsByActor.get(row.actorId) ?? 0) + 1);
      byAction.set(row.action, (byAction.get(row.action) ?? 0) + 1);
      const hour = row.createdAt.getUTCHours();
      if (hour < 6) offHours++;
    }

    const staffMap = new Map<string, SecurityOverviewView['staff'][number]>();
    for (const role of roles) {
      const existing = staffMap.get(role.userId);
      if (existing) {
        existing.roles.push(role.role);
        continue;
      }
      const sessions = role.user.sessions;
      const lastActive = sessions.reduce<Date | null>(
        (max, s) => (!max || s.lastActiveAt > max ? s.lastActiveAt : max),
        null,
      );
      const passkeyUsed = role.user.staffPasskeys.reduce<Date | null>(
        (max, p) => (p.lastUsedAt && (!max || p.lastUsedAt > max) ? p.lastUsedAt : max),
        null,
      );
      staffMap.set(role.userId, {
        userId: role.userId,
        username: role.user.username,
        displayName: role.user.displayName,
        roles: [role.role],
        passkeys: role.user.staffPasskeys.length,
        passkeyLastUsedAt: passkeyUsed?.toISOString() ?? null,
        sessions: sessions.length,
        lastActiveAt: lastActive?.toISOString() ?? null,
        countries: [...new Set(sessions.map((s) => s.country).filter((c): c is string => !!c))],
        actions7d: actionsByActor.get(role.userId) ?? 0,
        grantedAt: role.grantedAt.toISOString(),
        expiresAt: role.expiresAt?.toISOString() ?? null,
      });
    }
    const staff = [...staffMap.values()].sort((a, b) => b.actions7d - a.actions7d);
    const actorIds = [...actionsByActor.keys()].filter((id): id is string => !!id);
    const actorNames = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, username: true },
        })
      ).map((u) => [u.id, u.username]),
    );

    const daily: SecurityOverviewView['privileged']['daily'] = [];
    for (let i = 13; i >= 0; i--) {
      const date = new Date(now - i * DAY_MS).toISOString().slice(0, 10);
      const rows = auditRows.filter((row) => row.createdAt.toISOString().slice(0, 10) === date);
      daily.push({
        date,
        value: rows.length,
        sensitive: rows.filter((r) => isSensitive(r.action)).length,
      });
    }

    const platforms = new Map<string, number>();
    for (const row of uaRows) {
      const key = platformOf(row.userAgent);
      platforms.set(key, (platforms.get(key) ?? 0) + 1);
    }

    const withoutPasskey = staff.filter((member) => member.passkeys === 0).length;
    const expiring = roles.filter(
      (role) => role.expiresAt && role.expiresAt.getTime() < now + 7 * DAY_MS,
    ).length;
    const owners = platformOwnerIds(this.config).size;
    const registration = getRegistrationPolicy(
      this.config.get<string>('UA_PUBLIC_REGISTRATION_ENABLED') === 'true',
    );
    const controls: SecurityControl[] = [
      {
        key: 'staff_passkeys',
        ok: staff.length > 0 && withoutPasskey === 0,
        detail:
          withoutPasskey === 0
            ? 'У всего персонала есть passkey'
            : `${withoutPasskey} из ${staff.length} сотрудников без passkey`,
      },
      {
        key: 'step_up',
        ok: true,
        detail: 'Выдача ролей, экспорт аудита и сброс сессий требуют повторного подтверждения',
      },
      {
        key: 'bot_protection',
        ok: !!this.config.get<string>('TURNSTILE_SECRET_KEY'),
        detail: this.config.get<string>('TURNSTILE_SECRET_KEY')
          ? 'Cloudflare Turnstile включён на входе и регистрации'
          : 'Turnstile не настроен: регистрация не защищена от ботов',
      },
      {
        key: 'break_glass',
        ok: owners > 0 && owners <= 3,
        detail:
          owners === 0
            ? 'Нет аварийных владельцев в окружении'
            : `${owners} аварийных владельца в окружении сервера`,
      },
      {
        key: 'registration',
        ok: true,
        detail: registration.registrationOpen ? 'Регистрация открыта' : 'Регистрация закрыта',
      },
      {
        key: 'audit_privacy',
        ok: true,
        detail: 'Аудит хранит хэш IP, а не сам адрес; секреты в изменениях скрываются',
      },
      {
        key: 'expiring_roles',
        ok: expiring === 0,
        detail: expiring
          ? `${expiring} ролей истекают в ближайшие 7 дней`
          : 'Нет ролей, которые скоро истекут',
      },
      {
        key: 'off_hours',
        ok: offHours === 0,
        detail: offHours
          ? `${offHours} действий персонала ночью по UTC за 7 дней`
          : 'Ночных действий персонала нет',
      },
    ];
    const score = Math.round((controls.filter((c) => c.ok).length / controls.length) * 100);

    return {
      generatedAt: new Date(now).toISOString(),
      score,
      controls,
      staff,
      privileged: {
        total7d: recent.length,
        previous7d,
        offHours7d: offHours,
        daily,
        byAction: [...byAction.entries()]
          .map(([action, count]) => ({ action, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 12),
        byActor: [...actionsByActor.entries()]
          .map(([actorId, count]) => ({
            actorId,
            username: actorId ? (actorNames.get(actorId) ?? null) : null,
            count,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        recentSensitive: auditRows
          .filter((row) => isSensitive(row.action))
          .slice(0, 25)
          .map((row) => ({
            id: row.id,
            action: row.action,
            actor: row.actorId ? (actorNames.get(row.actorId) ?? null) : null,
            targetType: row.targetType,
            targetId: row.targetId,
            reason: row.reason,
            createdAt: row.createdAt.toISOString(),
          })),
      },
      sessions: {
        active30d: sessionStats[0],
        active24h: sessionStats[1],
        created24h: sessionStats[2],
        countries: countries.map((row) => ({
          country: row.country ?? 'Неизвестно',
          count: row._count._all,
        })),
        platforms: [...platforms.entries()]
          .map(([platform, count]) => ({ platform, count }))
          .sort((a, b) => b.count - a.count),
      },
      anomalies: {
        sharedIps: sharedIps.map((row) => ({
          ipMasked: maskIp(row.ip),
          accounts: Number(row.accounts),
          sessions: Number(row.sessions),
          lastSeenAt: row.last_seen.toISOString(),
        })),
        sessionHeavyUsers: heavy.map((row) => ({
          userId: row.user_id,
          username: row.username,
          sessions: Number(row.sessions),
          countries: Number(row.countries),
        })),
        staffWithoutPasskey: withoutPasskey,
        expiringRoles: expiring,
      },
    };
  }

  /**
   * Exact IP and city of every staff session. Sensitive: the route needs step-up,
   * and every view is written to the audit log with who looked.
   */
  async staffSessions(actor: AccessActor): Promise<StaffSessionView[]> {
    const now = new Date();
    const roles = await this.prisma.userRole.findMany({
      where: { scopeType: 'platform', OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      select: { userId: true, role: true },
    });
    const roleBy = new Map<string, string>();
    for (const role of roles) roleBy.set(role.userId, role.role);
    for (const id of platformOwnerIds(this.config)) roleBy.set(id, 'owner');
    const sessions = await this.prisma.session.findMany({
      where: { userId: { in: [...roleBy.keys()] } },
      select: {
        id: true,
        userId: true,
        deviceName: true,
        userAgent: true,
        ip: true,
        city: true,
        country: true,
        createdAt: true,
        lastActiveAt: true,
        user: { select: { username: true } },
      },
      orderBy: { lastActiveAt: 'desc' },
      take: 1000,
    });
    await this.audit.record(actor, {
      action: 'security.staff_sessions.view',
      targetType: 'security',
      after: { sessions: sessions.length },
    });
    return sessions.map((s) => ({
      id: s.id,
      userId: s.userId,
      username: s.user.username,
      role: roleBy.get(s.userId) ?? 'user',
      deviceName: s.deviceName,
      userAgent: s.userAgent,
      ip: s.ip,
      city: s.city,
      country: s.country,
      createdAt: s.createdAt.toISOString(),
      lastActiveAt: s.lastActiveAt.toISOString(),
    }));
  }

  /** Signs a user out everywhere: drops session rows and revokes every token already issued. */
  async revokeSessions(
    actor: AccessActor,
    userId: string,
    reason: string,
  ): Promise<{ revoked: number }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundException('User not found');
    if (userId !== actor.id) {
      const target = await this.permissions.roleOf(userId);
      if (ROLE_RANK[target] >= ROLE_RANK[actor.permissions.role]) {
        throw new ForbiddenException('You cannot sign out a user with an equal or higher role');
      }
    }
    const { count } = await this.prisma.session.deleteMany({ where: { userId } });
    await this.revocation.revokeAllUserTokens(userId);
    await this.audit.record(actor, {
      action: 'sessions.revoke_all',
      targetType: 'user',
      targetId: userId,
      reason,
      after: { revoked: count },
    });
    return { revoked: count };
  }
}
