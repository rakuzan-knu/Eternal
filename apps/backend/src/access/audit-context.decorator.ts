import { createHash } from 'node:crypto';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

export interface AuditRequestContext {
  requestId: string | null;
  ipHash: string | null;
  userAgent: string | null;
}

interface AuditableRequest {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  raw?: { traceId?: string; correlationId?: string };
  traceId?: string;
}

function header(request: AuditableRequest, name: string): string | null {
  const value = request.headers?.[name];
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' && first.length > 0 ? first : null;
}

export function hashIp(ip: string | undefined | null): string | null {
  if (!ip) return null;
  const salt = process.env.AUDIT_IP_SALT ?? process.env.JWT_REFRESH_SECRET ?? '';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

export function auditContextFromRequest(request: AuditableRequest): AuditRequestContext {
  const traceId = request.raw?.traceId ?? request.traceId ?? header(request, 'x-trace-id');
  return {
    requestId: traceId && /^[A-Za-z0-9._-]{1,128}$/.test(traceId) ? traceId : null,
    ipHash: hashIp(request.ip),
    userAgent: header(request, 'user-agent')?.slice(0, 512) ?? null,
  };
}

export const AuditContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuditRequestContext =>
    auditContextFromRequest(ctx.switchToHttp().getRequest<AuditableRequest>()),
);
