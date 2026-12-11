import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '@common/prisma';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { BypassCurfew } from '../family/decorators/bypass-curfew.decorator';

/** BCP 47 tag such as "en", "uk" or "pt-BR". */
const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Z]{2})?$/;

interface LanguageDto {
  language: string | null;
}

/**
 * The interface language stored on the account, so the site, the apps and the
 * admin panel all open in the same language after sign-in on any device.
 * null means "not chosen": clients fall back to English.
 */
@ApiTags('Users')
@Controller('users/me/language')
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class LanguageController {
  constructor(private readonly prisma: PrismaService) {}

  @BypassCurfew()
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get the interface language saved on the account' })
  async get(@CurrentUser() user: RequestUser): Promise<LanguageDto> {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { language: true },
    });
    return { language: row?.language ?? null };
  }

  @BypassCurfew()
  @Put()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Save the interface language on the account' })
  async set(@CurrentUser() user: RequestUser, @Body() body: unknown): Promise<LanguageDto> {
    const value = (body as { language?: unknown } | null)?.language;
    if (value !== null && (typeof value !== 'string' || !LANGUAGE_TAG.test(value))) {
      throw new BadRequestException(
        'language must be a language tag such as "en" or "pt-BR", or null',
      );
    }
    const row = await this.prisma.user.update({
      where: { id: user.id },
      data: { language: value },
      select: { language: true },
    });
    return { language: row.language };
  }
}
