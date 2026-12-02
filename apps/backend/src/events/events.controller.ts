import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { SseReply, SseRequest } from './core-event-stream.types';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { LowPriority } from '../common/resilience/request-priority.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { recordUserEventSchema, type RecordUserEventDto } from '@common/contracts';
import { EventsService } from './events.service';
import { CoreEventStreamService } from './core-event-stream.service';
import { UserEventType } from '@common/contracts';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly coreEventStreamService: CoreEventStreamService,
  ) {}

  /**
   * Multiplexed SSE stream for core domain events (notifications, data-export,
   * media.preview_ready, family, session.revoked, moderation, feature-flags).
   */
  @Get('stream')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Subscribe to multiplexed core SSE event stream' })
  @ApiResponse({ status: 200, description: 'SSE stream established.' })
  @ApiResponse({ status: 429, description: 'Too many concurrent SSE connections.' })
  streamEvents(
    @CurrentUser() user: RequestUser,
    @Req() req: SseRequest,
    @Res() reply: SseReply,
    @Headers('last-event-id') lastEventIdHeader?: string,
    @Query('lastEventId') lastEventIdQuery?: string,
  ): void {
    const lastEventId = lastEventIdHeader ?? lastEventIdQuery;
    this.coreEventStreamService.connect(user.id, req, reply, lastEventId);
  }

  /**
   * Record a viewer action (like, view, follow, repost, etc.).
   * Optional JWT: anonymous actions also accepted for analytics (VIEW without auth).
   * Dedup guard: same (userId, type, targetId) within 60s is suppressed.
   */
  @Post()
  @LowPriority()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record a user event (like, view, follow, repost, etc.)' })
  @ApiResponse({
    status: 200,
    description: 'Event recorded successfully.',
  })
  async recordEvent(
    @Body(new ZodValidationPipe(recordUserEventSchema))
    dto: RecordUserEventDto,
    @CurrentUser() user?: RequestUser,
  ) {
    const userId = user?.id;
    await this.eventsService.recordEvent({
      userId: userId ?? 'anon',
      type: dto.type,
      targetPostId: dto.targetPostId,
      targetUserId: dto.targetUserId,
      metadata: dto.metadata,
      dedupeKey: `${userId ?? 'anon'}:${dto.type}:${dto.targetPostId ?? ''}:${dto.targetUserId ?? ''}`,
    });
    return { success: true };
  }

  /**
   * Get events with filters. Admin-only typically.
   * Query params: type, targetPostId, targetUserId, limit (default 50), after (cursor ISO date).
   */
  @Get()
  @UseGuards(/* AuthGuard */)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get user events with filters' })
  @ApiResponse({
    status: 200,
    description: 'Events retrieved successfully.',
  })
  async getEvents(
    @Query()
    query: {
      type?: UserEventType;
      targetPostId?: string;
      targetUserId?: string;
      limit?: number;
      after?: string;
    },
  ) {
    return this.eventsService.getEvents(query);
  }

  /**
   * Get basic event stats (total, by type, daily). Admin-only.
   */
  @Get('stats')
  @UseGuards(/* AuthGuard */)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get event statistics' })
  @ApiResponse({
    status: 200,
    description: 'Event statistics retrieved successfully.',
  })
  async getStats(
    @Query()
    query: {
      from?: string;
      to?: string;
      type?: UserEventType;
    },
  ) {
    return this.eventsService.getStats(query);
  }
}
