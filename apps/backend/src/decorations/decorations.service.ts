import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RedisService } from '../redis/redis.service';
import { DecorationsRepository } from './decorations.repository';

@Injectable()
export class DecorationsService {
  constructor(
    private readonly decorationsRepo: DecorationsRepository,
    private readonly redis: RedisService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  catalog() {
    return this.decorationsRepo.findAllCatalog();
  }

  async inventory(userId: string) {
    const [user, items] = await this.decorationsRepo.getInventory(userId);
    return {
      activeDecorationId: user.activeDecorationId,
      items: items.map(({ decoration, purchasedAt }) => ({
        decoration,
        purchasedAt: purchasedAt.toISOString(),
      })),
    };
  }

  claimFree(userId: string, decorationId: string): Promise<never> {
    // Legacy URL stays fail-closed, including zero-price catalog mistakes.
    void userId;
    void decorationId;
    return Promise.reject(new ForbiddenException('Decoration grants require verified payment'));
  }

  async equip(userId: string, decorationId: string | null) {
    await this.decorationsRepo.runTransaction(async (tx) => {
      if (decorationId !== null) {
        const owned = await tx.userDecoration.findUnique({
          where: { userId_decorationId: { userId, decorationId } },
        });
        if (!owned) throw new ForbiddenException('Decoration not owned');
      }
      await tx.user.update({ where: { id: userId }, data: { activeDecorationId: decorationId } });
    });
    await this.redis.del(`user:${userId}`);
    if (typeof (this.redis as any).delByPattern === 'function') {
      await (this.redis as any).delByPattern('friends:*');
    }
    const inv = await this.inventory(userId);
    const activeItem = inv.items.find((i) => i.decoration.id === decorationId)?.decoration ?? null;
    this.eventEmitter?.emit('user.customization.updated', {
      userId,
      activeDecorationId: decorationId,
      activeDecoration: activeItem,
    });
    return inv;
  }
}
