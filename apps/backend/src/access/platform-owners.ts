import type { ConfigService } from '@nestjs/config';

export function platformOwnerIds(config: ConfigService): ReadonlySet<string> {
  return new Set(
    config
      .get<string>('PLATFORM_ADMIN_USER_IDS', '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

export function isBanActive(
  user: { isBanned: boolean; bannedUntil?: Date | null },
  now: Date = new Date(),
): boolean {
  if (!user.isBanned) return false;
  return !user.bannedUntil || user.bannedUntil.getTime() > now.getTime();
}
