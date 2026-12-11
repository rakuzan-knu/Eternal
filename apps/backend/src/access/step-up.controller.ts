import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PermissionsGuard } from './permissions.guard';
import { RequirePermission } from './require-permission.decorator';
import { StepUpService } from './step-up.service';

const passwordSchema = z.object({ password: z.string().min(1).max(256) });
const credentialSchema = z
  .object({
    id: z.string().min(1).max(1024),
    rawId: z.string().max(1024),
    type: z.literal('public-key'),
  })
  .passthrough();
const registerSchema = z.object({
  name: z.string().trim().max(64).default('Passkey'),
  response: credentialSchema,
});
const verifySchema = z.object({ response: credentialSchema });

@ApiTags('admin')
@Controller('auth/step-up')
@UseGuards(AuthGuard, PermissionsGuard)
@RequirePermission('moderation.panel')
@ApiBearerAuth()
export class StepUpController {
  constructor(private readonly stepUp: StepUpService) {}

  @Get()
  @ApiOperation({ summary: 'Current step-up status for this session' })
  status(@CurrentUser() user: RequestUser) {
    return this.stepUp.status(user.id, user.sessionJti);
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 }, auth: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Confirm identity with the account password' })
  password(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(passwordSchema)) body: z.infer<typeof passwordSchema>,
  ) {
    return this.stepUp.verifyPassword(user.id, user.sessionJti, body.password);
  }

  @Post('passkey/options')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Passkey challenge for step-up' })
  passkeyOptions(@CurrentUser() user: RequestUser) {
    return this.stepUp.authenticationOptions(user.id);
  }

  @Post('passkey/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Confirm identity with a passkey' })
  passkeyVerify(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(verifySchema)) body: z.infer<typeof verifySchema>,
  ) {
    return this.stepUp.verifyPasskey(
      user.id,
      user.sessionJti,
      body.response as unknown as AuthenticationResponseJSON,
    );
  }

  @Get('passkeys')
  @ApiOperation({ summary: 'Registered staff passkeys' })
  passkeys(@CurrentUser() user: RequestUser) {
    return this.stepUp.listPasskeys(user.id);
  }

  @Post('passkeys/options')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Passkey registration options' })
  registrationOptions(@CurrentUser() user: RequestUser) {
    return this.stepUp.registrationOptions(user.id, user.sessionJti);
  }

  @Post('passkeys')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a staff passkey' })
  register(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(registerSchema)) body: z.infer<typeof registerSchema>,
  ) {
    return this.stepUp.register(
      user.id,
      user.sessionJti,
      body.response as unknown as RegistrationResponseJSON,
      body.name,
    );
  }

  @Delete('passkeys/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a staff passkey' })
  async remove(@CurrentUser() user: RequestUser, @Param('id', new ParseUUIDPipe()) id: string) {
    await this.stepUp.removePasskey(user.id, user.sessionJti, id);
  }
}
