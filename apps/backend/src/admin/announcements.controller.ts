import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { announcementSchema, type AnnouncementDto } from '@common/contracts';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { Actor, type AccessActor } from '../access/actor';
import { PermissionsGuard } from '../access/permissions.guard';
import { RequirePermission } from '../access/require-permission.decorator';
import { AnnouncementsService } from './announcements.service';

@ApiTags('announcements')
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get('active')
  @Header('Cache-Control', 'public, max-age=30')
  @ApiOperation({ summary: 'Active site-wide announcements' })
  active() {
    return this.announcements.active();
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionsGuard)
@Controller('admin/announcements')
export class AdminAnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  @RequirePermission('announcement.write')
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.announcements.list();
  }

  @Post()
  @RequirePermission('announcement.write')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  create(
    @Body(new ZodValidationPipe(announcementSchema)) body: AnnouncementDto,
    @Actor() actor: AccessActor,
  ) {
    return this.announcements.create(actor, body);
  }

  @Put(':id')
  @RequirePermission('announcement.write')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(announcementSchema)) body: AnnouncementDto,
    @Actor() actor: AccessActor,
  ) {
    return this.announcements.update(actor, id, body);
  }

  @Delete(':id')
  @RequirePermission('announcement.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  async remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Actor() actor: AccessActor,
  ): Promise<void> {
    await this.announcements.remove(actor, id);
  }
}
