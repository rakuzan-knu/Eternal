import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StepUpService } from './step-up.service';

export const REQUIRE_STEP_UP_KEY = 'eternal:require-step-up';

export const RequireStepUp = () => SetMetadata(REQUIRE_STEP_UP_KEY, true);

@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly stepUp: StepUpService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_STEP_UP_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;
    const user = context
      .switchToHttp()
      .getRequest<{ user?: { id?: string; sessionJti?: string } }>().user;
    if (!user?.id) throw new ForbiddenException('Staff access required');
    if (await this.stepUp.verifiedUntil(user.id, user.sessionJti)) return true;
    throw new ForbiddenException({
      errorCode: 'STEP_UP_REQUIRED',
      message: 'Confirm your identity to continue',
    });
  }
}
