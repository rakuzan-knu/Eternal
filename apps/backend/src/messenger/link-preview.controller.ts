import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { OpenGraphService } from '../opengraph/opengraph.service';
import {
  type LinkEmbedData,
  type LinkPreviewQueryDto,
  linkPreviewQuerySchema,
} from '@common/contracts';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('Messenger / Link Preview')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('messenger/link-preview')
export class MessengerLinkPreviewController {
  constructor(private readonly ogService: OpenGraphService) {}

  @Get()
  @ApiOperation({
    summary:
      'Extract rich link metadata & interactive embed previews (YouTube, GitHub, Spotify, OpenGraph)',
  })
  @ApiQuery({
    name: 'url',
    type: String,
    description: 'Target URL to extract rich preview for',
  })
  @ApiResponse({ status: 200, description: 'Rich link embed metadata or null' })
  async getPreview(
    @Query(new ZodValidationPipe(linkPreviewQuerySchema)) query: LinkPreviewQueryDto,
  ): Promise<LinkEmbedData | null> {
    return this.ogService.extractMetadata(query.url);
  }
}
