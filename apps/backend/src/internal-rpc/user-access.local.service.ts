import { Injectable } from '@nestjs/common';
import { AccessDenyReason } from '@social-network/shared-proto';
import { UserAccessRepository } from './user-access.repository';

export interface CheckUserAccessInput {
  actorUserId: string;
  targetUserId: string;
}

export interface CheckUserAccessResult {
  allowed: boolean;
  actorBanned: boolean;
  targetBanned: boolean;
  actorBlockedTarget: boolean;
  targetBlockedActor: boolean;
  denyReason: AccessDenyReason;
}

export interface CheckUserBanInput {
  userId: string;
}

export interface CheckUserBanResult {
  exists: boolean;
  isBanned: boolean;
  bannedReason: string;
  bannedAtUnixMs: bigint;
}

export interface CheckBlockStatusInput {
  actorUserId: string;
  targetUserId: string;
}

export interface CheckBlockStatusResult {
  actorBlockedTarget: boolean;
  targetBlockedActor: boolean;
  isBlockedEitherWay: boolean;
}

@Injectable()
export class UserAccessLocalService {
  constructor(private readonly userAccessRepository: UserAccessRepository) {}

  async checkUserAccess(input: CheckUserAccessInput): Promise<CheckUserAccessResult> {
    const { actorUserId, targetUserId } = input;
    const uniqueIds = actorUserId === targetUserId ? [actorUserId] : [actorUserId, targetUserId];

    const [users, blocks] = await Promise.all([
      this.userAccessRepository.findUsersBanStatus(uniqueIds),
      actorUserId === targetUserId
        ? Promise.resolve([])
        : this.userAccessRepository.findBlockPairs(actorUserId, targetUserId),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const actor = userMap.get(actorUserId);
    const target = userMap.get(targetUserId);

    const actorBanned = Boolean(actor?.isBanned);
    const targetBanned = Boolean(target?.isBanned);
    const actorBlockedTarget = blocks.some(
      (b) => b.blockerId === actorUserId && b.blockedId === targetUserId,
    );
    const targetBlockedActor = blocks.some(
      (b) => b.blockerId === targetUserId && b.blockedId === actorUserId,
    );

    let denyReason = AccessDenyReason.UNSPECIFIED;
    if (!actor) {
      denyReason = AccessDenyReason.ACTOR_NOT_FOUND;
    } else if (!target) {
      denyReason = AccessDenyReason.TARGET_NOT_FOUND;
    } else if (actorBanned) {
      denyReason = AccessDenyReason.ACTOR_BANNED;
    } else if (targetBanned) {
      denyReason = AccessDenyReason.TARGET_BANNED;
    } else if (targetBlockedActor) {
      denyReason = AccessDenyReason.TARGET_BLOCKED_ACTOR;
    } else if (actorBlockedTarget) {
      denyReason = AccessDenyReason.ACTOR_BLOCKED_TARGET;
    }

    return {
      allowed: denyReason === AccessDenyReason.UNSPECIFIED,
      actorBanned,
      targetBanned,
      actorBlockedTarget,
      targetBlockedActor,
      denyReason,
    };
  }

  async checkUserBan(input: CheckUserBanInput): Promise<CheckUserBanResult> {
    const users = await this.userAccessRepository.findUsersBanStatus([input.userId]);
    const user = users[0];
    if (!user) {
      return {
        exists: false,
        isBanned: false,
        bannedReason: '',
        bannedAtUnixMs: 0n,
      };
    }

    return {
      exists: true,
      isBanned: user.isBanned,
      bannedReason: user.bannedReason ?? '',
      bannedAtUnixMs: user.bannedAt ? BigInt(user.bannedAt.getTime()) : 0n,
    };
  }

  async checkBlockStatus(input: CheckBlockStatusInput): Promise<CheckBlockStatusResult> {
    const { actorUserId, targetUserId } = input;
    if (actorUserId === targetUserId) {
      return {
        actorBlockedTarget: false,
        targetBlockedActor: false,
        isBlockedEitherWay: false,
      };
    }

    const blocks = await this.userAccessRepository.findBlockPairs(actorUserId, targetUserId);
    const actorBlockedTarget = blocks.some(
      (b) => b.blockerId === actorUserId && b.blockedId === targetUserId,
    );
    const targetBlockedActor = blocks.some(
      (b) => b.blockerId === targetUserId && b.blockedId === actorUserId,
    );

    return {
      actorBlockedTarget,
      targetBlockedActor,
      isBlockedEitherWay: actorBlockedTarget || targetBlockedActor,
    };
  }
}
