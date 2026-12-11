import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { StepUpStatusView } from '@common/contracts';
import { RedisService } from '../redis/redis.service';
import { StepUpRepository } from './step-up.repository';

export const STEP_UP_TTL_SECONDS = 600;
const CHALLENGE_TTL_SECONDS = 120;

export interface PasskeyView {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

@Injectable()
export class StepUpService {
  constructor(
    private readonly repository: StepUpRepository,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  private sessionKey(userId: string, sessionJti: string | undefined): string {
    return `stepup:${userId}:${sessionJti ?? 'nosession'}`;
  }

  private challengeKey(userId: string, purpose: 'register' | 'authenticate'): string {
    return `stepup:challenge:${purpose}:${userId}`;
  }

  private rpId(): string {
    return this.config.get<string>('ADMIN_WEBAUTHN_RP_ID') ?? 'localhost';
  }

  private origins(): string[] {
    return (this.config.get<string>('ADMIN_WEBAUTHN_ORIGINS') ?? 'http://localhost:5174')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  private passkeyRequired(): boolean {
    return this.config.get<string>('STAFF_PASSKEY_REQUIRED') === 'true';
  }

  async verifiedUntil(userId: string, sessionJti: string | undefined): Promise<Date | null> {
    const raw = await this.redis.get(this.sessionKey(userId, sessionJti)).catch(() => null);
    if (!raw) return null;
    const until = new Date(Number(raw));
    return until.getTime() > Date.now() ? until : null;
  }

  async status(userId: string, sessionJti: string | undefined): Promise<StepUpStatusView> {
    const [until, passkeys] = await Promise.all([
      this.verifiedUntil(userId, sessionJti),
      this.repository.countPasskeys(userId),
    ]);
    return { verifiedUntil: until?.toISOString() ?? null, hasPasskey: passkeys > 0 };
  }

  private async markVerified(
    userId: string,
    sessionJti: string | undefined,
  ): Promise<StepUpStatusView> {
    const until = Date.now() + STEP_UP_TTL_SECONDS * 1000;
    await this.redis.set(this.sessionKey(userId, sessionJti), String(until), STEP_UP_TTL_SECONDS);
    return {
      verifiedUntil: new Date(until).toISOString(),
      hasPasskey: (await this.repository.countPasskeys(userId)) > 0,
    };
  }

  async verifyPassword(
    userId: string,
    sessionJti: string | undefined,
    password: string,
  ): Promise<StepUpStatusView> {
    if (this.passkeyRequired() || (await this.repository.countPasskeys(userId)) > 0) {
      throw new ForbiddenException({
        errorCode: 'PASSKEY_REQUIRED',
        message: 'Confirm with your passkey',
      });
    }
    const hash = await this.repository.passwordHash(userId);
    if (!hash || !(await argon2.verify(hash, password))) {
      throw new UnauthorizedException('Incorrect password');
    }
    return this.markVerified(userId, sessionJti);
  }

  async registrationOptions(
    userId: string,
    sessionJti: string | undefined,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    if (!(await this.verifiedUntil(userId, sessionJti))) {
      throw new ForbiddenException({
        errorCode: 'STEP_UP_REQUIRED',
        message: 'Confirm your identity first',
      });
    }
    const userName = await this.repository.userName(userId);
    if (!userName) throw new NotFoundException('User not found');
    const existing = await this.repository.passkeys(userId);
    const options = await generateRegistrationOptions({
      rpName: 'Eternal Admin',
      rpID: this.rpId(),
      userName,
      userID: new TextEncoder().encode(userId),
      attestationType: 'none',
      excludeCredentials: existing.map((key) => ({
        id: key.credentialId,
        transports: key.transports as AuthenticatorTransport[],
      })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    });
    await this.redis.set(
      this.challengeKey(userId, 'register'),
      options.challenge,
      CHALLENGE_TTL_SECONDS,
    );
    return options;
  }

  async register(
    userId: string,
    sessionJti: string | undefined,
    response: RegistrationResponseJSON,
    name: string,
  ): Promise<PasskeyView> {
    if (!(await this.verifiedUntil(userId, sessionJti))) {
      throw new ForbiddenException({
        errorCode: 'STEP_UP_REQUIRED',
        message: 'Confirm your identity first',
      });
    }
    const challenge = await this.takeChallenge(userId, 'register');
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: this.origins(),
      expectedRPID: this.rpId(),
      requireUserVerification: true,
    }).catch(() => null);
    if (!verification?.verified || !verification.registrationInfo) {
      throw new BadRequestException('Passkey registration failed');
    }
    const credential = verification.registrationInfo.credential;
    const created = await this.repository.createPasskey({
      userId,
      credentialId: credential.id,
      publicKey: new Uint8Array(credential.publicKey),
      counter: BigInt(credential.counter),
      transports: credential.transports ?? [],
      name: name.trim().slice(0, 64) || 'Passkey',
    });
    return {
      id: created.id,
      name: created.name,
      createdAt: created.createdAt.toISOString(),
      lastUsedAt: null,
    };
  }

  async authenticationOptions(userId: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const passkeys = await this.repository.passkeys(userId);
    if (passkeys.length === 0) throw new NotFoundException('No passkeys registered');
    const options = await generateAuthenticationOptions({
      rpID: this.rpId(),
      userVerification: 'required',
      allowCredentials: passkeys.map((key) => ({
        id: key.credentialId,
        transports: key.transports as AuthenticatorTransport[],
      })),
    });
    await this.redis.set(
      this.challengeKey(userId, 'authenticate'),
      options.challenge,
      CHALLENGE_TTL_SECONDS,
    );
    return options;
  }

  async verifyPasskey(
    userId: string,
    sessionJti: string | undefined,
    response: AuthenticationResponseJSON,
  ): Promise<StepUpStatusView> {
    const challenge = await this.takeChallenge(userId, 'authenticate');
    const passkey = await this.repository.findPasskey(response.id);
    if (!passkey || passkey.userId !== userId) throw new UnauthorizedException('Unknown passkey');
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: this.origins(),
      expectedRPID: this.rpId(),
      requireUserVerification: true,
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: Number(passkey.counter),
        transports: passkey.transports,
      },
    }).catch(() => null);
    if (!verification?.verified) throw new UnauthorizedException('Passkey verification failed');
    await this.repository.touchPasskey(
      passkey.id,
      BigInt(verification.authenticationInfo.newCounter),
    );
    return this.markVerified(userId, sessionJti);
  }

  async listPasskeys(userId: string): Promise<PasskeyView[]> {
    return (await this.repository.passkeys(userId)).map((key) => ({
      id: key.id,
      name: key.name,
      createdAt: key.createdAt.toISOString(),
      lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    }));
  }

  async removePasskey(userId: string, sessionJti: string | undefined, id: string): Promise<void> {
    if (!(await this.verifiedUntil(userId, sessionJti))) {
      throw new ForbiddenException({
        errorCode: 'STEP_UP_REQUIRED',
        message: 'Confirm your identity first',
      });
    }
    if (!(await this.repository.deletePasskey(userId, id)))
      throw new NotFoundException('Passkey not found');
  }

  private async takeChallenge(
    userId: string,
    purpose: 'register' | 'authenticate',
  ): Promise<string> {
    const key = this.challengeKey(userId, purpose);
    const challenge = await this.redis.get(key);
    await this.redis.del(key);
    if (!challenge) throw new BadRequestException('Challenge expired, try again');
    return challenge;
  }
}
