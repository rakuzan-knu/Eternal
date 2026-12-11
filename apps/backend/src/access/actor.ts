import { ForbiddenException, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { EffectivePermissions } from '@social-network/shared-permissions';
import { auditContextFromRequest, type AuditRequestContext } from './audit-context.decorator';
import type { PermissionAwareRequest } from './permissions.guard';

export interface AccessActor {
  id: string;
  permissions: EffectivePermissions;
  context: AuditRequestContext;
}

export const Actor = createParamDecorator((_data: unknown, ctx: ExecutionContext): AccessActor => {
  const request = ctx
    .switchToHttp()
    .getRequest<PermissionAwareRequest & Parameters<typeof auditContextFromRequest>[0]>();
  const id = request.user?.id;
  if (!id || !request.accessPermissions) {
    throw new ForbiddenException('Staff access required');
  }
  return { id, permissions: request.accessPermissions, context: auditContextFromRequest(request) };
});
