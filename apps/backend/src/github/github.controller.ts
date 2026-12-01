import {
  Controller,
  Get,
  Post,
  Delete,
  Query,
  Req,
  Res,
  Headers,
  Header,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { setOAuthCookie } from '../common/security/oauth-state';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { GithubService } from './github.service';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';

import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { z } from 'zod';

const githubCallbackQuerySchema = z.object({
  code: z.string().min(1).max(256),
  state: z.string().min(1).max(256),
});
type GithubCallbackQueryDto = z.infer<typeof githubCallbackQuerySchema>;

@ApiTags('github')
@Controller()
export class GithubController {
  constructor(private readonly githubService: GithubService) {}

  @UseGuards(AuthGuard)
  @Get('auth/github')
  @ApiOperation({ summary: 'Initiate GitHub OAuth login flow' })
  async redirectToGithub(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.githubService.getAuthorizationUrl(req, res);
  }

  @UseGuards(AuthGuard)
  @Post('auth/github/oauth/start')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start authenticated GitHub linking on the callback owner' })
  async startOAuth(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.githubService.getAuthorizationUrl(req, res, true);
  }

  @Get('auth/github/oauth/launch')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('Cross-Origin-Opener-Policy', 'unsafe-none')
  launchPage(@Res() res: Response) {
    return res.type('text/html; charset=utf-8').send(this.githubService.getOAuthLaunchPage());
  }

  @Post('auth/github/oauth/launch')
  @Header('Cache-Control', 'no-store')
  async launchOAuth(
    @Body() body: unknown,
    @Headers('origin') origin: string | undefined,
    @Res() res: Response,
  ) {
    const result = await this.githubService.launchOAuth(body, origin);
    setOAuthCookie(res, result.provider, result.state);
    return res.send({ url: result.url });
  }

  @Header('Cross-Origin-Opener-Policy', 'unsafe-none')
  @Get(['auth/github/callback', 'integrations/github/callback'])
  @ApiOperation({ summary: 'GitHub OAuth authorization callback' })
  async handleCallback(
    @Query(new ZodValidationPipe(githubCallbackQuerySchema)) query: GithubCallbackQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.githubService.handleOAuthCallback(query.code, query.state, req, res);
  }

  @Get('api/auth/github/callback')
  @Header('Cross-Origin-Opener-Policy', 'unsafe-none')
  @ApiOperation({ summary: 'GitHub OAuth authorization callback (api prefix)' })
  async handleApiCallback(
    @Query(new ZodValidationPipe(githubCallbackQuerySchema)) query: GithubCallbackQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.githubService.handleOAuthCallback(query.code, query.state, req, res);
  }

  @Delete('auth/github')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Unlink GitHub account from profile' })
  async unlinkGithub(@CurrentUser() user: RequestUser): Promise<{ success: boolean }> {
    await this.githubService.unlinkGithub(user.id);
    return { success: true };
  }

  @Post('users/sync-github')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 1, ttl: 300_000 } })
  @ApiOperation({
    summary: 'Manually trigger PR sync for contributor badges (Rate limited: 1 req / 5 min)',
  })
  async syncGithub(
    @CurrentUser() user: RequestUser,
  ): Promise<{ mergedPrsCount: number; githubUsername: string | null }> {
    return this.githubService.syncUserGithubContributions(user.id);
  }

  @Post('github/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'GitHub repository webhook endpoint for pull_request events' })
  async handleWebhook(
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: Record<string, unknown>,
    @Req() req?: Request & { rawBody?: Buffer },
  ): Promise<{ handled: boolean; message: string }> {
    const rawBodyString = req?.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    const isValid = this.githubService.verifySignature(rawBodyString, signature);
    if (!isValid) {
      throw new UnauthorizedException('Invalid GitHub Webhook HMAC Signature');
    }

    return this.githubService.handleWebhookPayload(body);
  }
}
