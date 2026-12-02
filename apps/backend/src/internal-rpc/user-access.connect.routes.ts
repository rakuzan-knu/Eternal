import { timingSafeEqual } from 'node:crypto';
import { Code, ConnectError, type ConnectRouter, type HandlerContext } from '@connectrpc/connect';
import { UserAccessService } from '@social-network/shared-proto';
import { getInternalRpcSharedSecret, INTERNAL_RPC_SECRET_HEADER } from './internal-rpc.config';
import type { UserAccessLocalService } from './user-access.local.service';

function assertInternalSecret(context: HandlerContext, expectedSecret?: string): void {
  if (!expectedSecret) return;
  const provided = context.requestHeader.get(INTERNAL_RPC_SECRET_HEADER) ?? '';
  const expectedBuf = Buffer.from(expectedSecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
    throw new ConnectError('Invalid internal RPC credentials', Code.Unauthenticated);
  }
}

export function createUserAccessConnectRoutes(
  localService: UserAccessLocalService,
  env: NodeJS.ProcessEnv = process.env,
): (router: ConnectRouter) => void {
  const expectedSecret = getInternalRpcSharedSecret(env);

  return (router: ConnectRouter) => {
    router.service(UserAccessService, {
      async checkUserAccess(req, context) {
        assertInternalSecret(context, expectedSecret);
        return localService.checkUserAccess({
          actorUserId: req.actorUserId,
          targetUserId: req.targetUserId,
        });
      },
      async checkUserBan(req, context) {
        assertInternalSecret(context, expectedSecret);
        return localService.checkUserBan({
          userId: req.userId,
        });
      },
      async checkBlockStatus(req, context) {
        assertInternalSecret(context, expectedSecret);
        return localService.checkBlockStatus({
          actorUserId: req.actorUserId,
          targetUserId: req.targetUserId,
        });
      },
    });
  };
}
