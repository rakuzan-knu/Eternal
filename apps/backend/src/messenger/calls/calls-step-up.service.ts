/**
 * Biometric Step-Up Authentication Service (WebAuthn / Passkeys)
 *
 * Enforces TouchID / FaceID / Windows Hello hardware biometric verification
 * before executing sensitive in-call actions (e.g. RECORD_CALL, TRANSFER_ADMIN, SENSITIVE_SHARE)
 * and issues cryptographically scoped, time-limited execution tokens.
 */

import {
  Injectable,
  Logger,
  BadRequestException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'node:crypto';
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import { RedisService } from '../../redis/redis.service';

export type StepUpAction = 'RECORD_CALL' | 'TRANSFER_ADMIN' | 'SENSITIVE_SHARE';

export interface StepUpChallengeResponse {
  challenge: string;
  rpId: string;
  timeout: number;
  userVerification: 'preferred' | 'required';
  action: StepUpAction;
  callId: string;
}

export interface StepUpVerifyDto {
  callId: string;
  action: StepUpAction;
  challenge: string;
  assertionResponse: {
    id: string;
    rawId?: string;
    response?: {
      clientDataJSON?: string;
      authenticatorData?: string;
      signature?: string;
      userHandle?: string;
    };
    type?: string;
  };
}

export interface StepUpTokenResponse {
  verified: boolean;
  scopedToken: string;
  expiresInSec: number;
  action: StepUpAction;
  callId: string;
}

export interface StoredWebAuthnCredential {
  id: string;
  /** Base64url-encoded COSE public key */
  publicKey: string;
  counter: number;
  transports?: string[];
}

@Injectable()
export class CallsStepUpService {
  private readonly logger = new Logger(CallsStepUpService.name);
  private readonly localChallenges = new Map<
    string,
    { challenge: string; action: StepUpAction; callId: string; exp: number }
  >();
  private readonly localCredentials = new Map<string, StoredWebAuthnCredential>();

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  /**
   * Generates a cryptographic WebAuthn challenge for biometric step-up
   */
  async createStepUpChallenge(
    userId: string,
    action: StepUpAction,
    callId: string,
  ): Promise<StepUpChallengeResponse> {
    const challenge = crypto.randomBytes(32).toString('base64url');
    const rpId = this.configService.get<string>('WEBAUTHN_RP_ID') || 'localhost';
    const timeout = 60_000; // 60 seconds
    const exp = Date.now() + timeout;

    // Cache challenge in Redis (or local map fallback)
    try {
      await this.redisService?.set(
        `step_up:challenge:${userId}`,
        JSON.stringify({ challenge, action, callId, exp }),
        60,
      );
    } catch {
      this.localChallenges.set(userId, { challenge, action, callId, exp });
    }

    return {
      challenge,
      rpId,
      timeout,
      userVerification: 'required',
      action,
      callId,
    };
  }

  /**
   * Verifies WebAuthn assertion signature and issues a scoped action token
   */
  async verifyStepUpAssertion(userId: string, dto: StepUpVerifyDto): Promise<StepUpTokenResponse> {
    let savedChallengeData: {
      challenge: string;
      action: StepUpAction;
      callId: string;
      exp: number;
    } | null = null;

    try {
      const raw = await this.redisService?.get(`step_up:challenge:${userId}`);
      if (raw) {
        savedChallengeData = JSON.parse(raw) as {
          challenge: string;
          action: StepUpAction;
          callId: string;
          exp: number;
        };
        await this.redisService?.del(`step_up:challenge:${userId}`);
      }
    } catch {
      // Redis optional fallback
    }

    if (!savedChallengeData) {
      savedChallengeData = this.localChallenges.get(userId) || null;
      this.localChallenges.delete(userId);
    }

    if (!savedChallengeData || Date.now() > savedChallengeData.exp) {
      throw new BadRequestException('WebAuthn step-up challenge expired or not found');
    }

    if (savedChallengeData.challenge !== dto.challenge) {
      throw new BadRequestException('WebAuthn challenge mismatch');
    }

    if (savedChallengeData.callId !== dto.callId || savedChallengeData.action !== dto.action) {
      throw new BadRequestException('Step-up scope mismatch');
    }

    const clientDataJSON = dto.assertionResponse?.response?.clientDataJSON;
    const authenticatorData = dto.assertionResponse?.response?.authenticatorData;
    const signature = dto.assertionResponse?.response?.signature;
    const credentialId = dto.assertionResponse?.id;
    if (!credentialId || !clientDataJSON || !authenticatorData || !signature) {
      throw new UnauthorizedException('Missing WebAuthn assertion payload');
    }

    const storedCredential = await this.getCredential(userId, credentialId);
    if (!storedCredential) {
      throw new UnauthorizedException('Unregistered WebAuthn credential');
    }

    const rpId = this.configService.get<string>('WEBAUTHN_RP_ID') || 'localhost';
    const expectedOrigin = this.getExpectedOrigins();

    let verification;
    try {
      const responsePayload: AuthenticationResponseJSON = {
        id: credentialId,
        rawId: dto.assertionResponse.rawId || credentialId,
        response: {
          clientDataJSON,
          authenticatorData,
          signature,
          ...(dto.assertionResponse.response?.userHandle
            ? { userHandle: dto.assertionResponse.response.userHandle }
            : {}),
        },
        type: 'public-key',
        clientExtensionResults: {},
      };

      verification = await verifyAuthenticationResponse({
        response: responsePayload,
        expectedChallenge: savedChallengeData.challenge,
        expectedOrigin,
        expectedRPID: rpId,
        requireUserVerification: true,
        credential: {
          id: storedCredential.id,
          publicKey: Buffer.from(storedCredential.publicKey, 'base64url'),
          counter: storedCredential.counter,
          ...(storedCredential.transports ? { transports: storedCredential.transports } : {}),
        },
      });
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      this.logger.warn(
        `WebAuthn step-up verification failed for user ${userId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new UnauthorizedException('Invalid WebAuthn assertion');
    }

    if (!verification.verified) {
      throw new UnauthorizedException('WebAuthn assertion verification failed');
    }

    // Update signCount to prevent replay attacks
    await this.updateCredentialCounter(
      userId,
      storedCredential.id,
      verification.authenticationInfo.newCounter,
    );

    // Issue cryptographically signed scoped token with 5-minute validity
    const secret = this.getStepUpSecret();
    const expiresInSec = 300;
    const scopedToken = this.jwtService.sign(
      {
        sub: userId,
        callId: dto.callId,
        action: dto.action,
        purpose: 'CALL_STEP_UP_OPERATION',
      },
      {
        secret,
        expiresIn: expiresInSec,
      },
    );

    this.logger.log(
      `Step-up biometric verification succeeded for user ${userId} (Action: ${dto.action})`,
    );

    return {
      verified: true,
      scopedToken,
      expiresInSec,
      action: dto.action,
      callId: dto.callId,
    };
  }

  /**
   * Validates a previously issued scoped token
   */
  verifyScopedToken(
    token: string,
    requiredAction: StepUpAction,
    callId: string,
    expectedUserId?: string,
  ): boolean {
    try {
      const secret = this.getStepUpSecret();
      const payload = this.jwtService.verify<Record<string, unknown>>(token, { secret });
      return (
        payload['purpose'] === 'CALL_STEP_UP_OPERATION' &&
        payload['callId'] === callId &&
        payload['action'] === requiredAction &&
        (!expectedUserId || payload['sub'] === expectedUserId)
      );
    } catch {
      return false;
    }
  }

  /**
   * Registers or updates a user's WebAuthn credential for step-up verification.
   */
  async registerCredential(userId: string, credential: StoredWebAuthnCredential): Promise<void> {
    const key = `step_up:cred:${userId}:${credential.id}`;
    try {
      await this.redisService?.set(key, JSON.stringify(credential));
    } catch {
      // Redis optional fallback
    }
    this.localCredentials.set(`${userId}:${credential.id}`, credential);
  }

  private async getCredential(
    userId: string,
    credentialId: string,
  ): Promise<StoredWebAuthnCredential | null> {
    const key = `step_up:cred:${userId}:${credentialId}`;
    try {
      const raw = await this.redisService?.get(key);
      if (raw) {
        return JSON.parse(raw) as StoredWebAuthnCredential;
      }
    } catch {
      // Redis optional fallback
    }
    return this.localCredentials.get(`${userId}:${credentialId}`) ?? null;
  }

  private async updateCredentialCounter(
    userId: string,
    credentialId: string,
    newCounter: number,
  ): Promise<void> {
    const existing = await this.getCredential(userId, credentialId);
    if (!existing) return;
    await this.registerCredential(userId, { ...existing, counter: newCounter });
  }

  private getExpectedOrigins(): string[] {
    const raw =
      this.configService.get<string>('WEBAUTHN_ORIGIN') ||
      this.configService.get<string>('CORS_ORIGIN') ||
      'http://localhost:5173';
    return raw
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  private getStepUpSecret(): string {
    const secret = this.configService.get<string>('CALL_STEP_UP_SECRET');
    if (secret) return secret;
    if (process.env.NODE_ENV === 'test') {
      return 'test-step-up-secret-key-32-chars-long';
    }
    throw new Error('CALL_STEP_UP_SECRET is not configured');
  }
}
