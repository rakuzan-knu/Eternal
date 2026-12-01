import { CanActivate, ExecutionContext, Injectable, Optional } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { RedisService } from '../../redis/redis.service';

const MEDIA_EVENT_PREFIXES = ['call:', 'ice:', 'webrtc:', 'media:', 'relay:', 'soundboard:'];

@Injectable()
export class WsRateLimitGuard implements CanActivate {
  private readonly localWindows = new Map<string, { count: number; resetAt: number }>();

  private readonly CHAT_LIMIT = 25;
  private readonly MEDIA_LIMIT = 60;
  private readonly WINDOW_SEC = 10;

  constructor(@Optional() private readonly redisService?: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ws = context.switchToWs();
    const client = ws.getClient<Socket & { userId?: string }>();
    const pattern = String(ws.getPattern?.() ?? 'default');

    const rawUserId = (client.data as Record<string, unknown> | undefined)?.userId;
    const userId =
      typeof rawUserId === 'string' || typeof rawUserId === 'number'
        ? String(rawUserId)
        : (client.userId ?? client.id);

    const isMedia = MEDIA_EVENT_PREFIXES.some((prefix) => pattern.startsWith(prefix));
    const bucket = isMedia ? 'media' : 'chat';
    const limit = isMedia ? this.MEDIA_LIMIT : this.CHAT_LIMIT;
    const key = `ws:rl:${userId}:${bucket}`;

    try {
      if (this.redisService) {
        const count = await this.redisService.incr(key);
        if (count === 1) {
          await this.redisService.expire(key, this.WINDOW_SEC);
        }
        if (count > limit) {
          throw new WsException('Rate limit exceeded');
        }
        return true;
      }
    } catch (err) {
      if (err instanceof WsException) throw err;
      // Fall through to local in-memory window if Redis is unavailable
    }

    const now = Date.now();
    const entry = this.localWindows.get(key);
    if (!entry || now > entry.resetAt) {
      this.localWindows.set(key, { count: 1, resetAt: now + this.WINDOW_SEC * 1000 });
      return true;
    }

    entry.count += 1;
    if (entry.count > limit) {
      throw new WsException('Rate limit exceeded');
    }
    return true;
  }
}
