import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { Prisma, type User } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { StringValue } from 'ms';
import { RedisService } from '../redis/redis.service';
import { UsersService } from '../users/users.service';
import { SessionsService, type RequestMeta } from '../sessions/sessions.service';
import {
  CreateUserDto,
  registrationBirthDateError,
  registrationAdmissionSchema,
  registrationAgeBand,
  type ChangePasswordDto,
  type LoginDto,
  type FoundAccountResponse,
  type RegisterDto,
  RESERVED_USERNAMES,
} from '@common/contracts';
import type { RefreshTokenPayload } from './interfaces/jwt-payload.interface';
import { PublicUser } from './interfaces/public-user.interface';
import { TokenPair } from './interfaces/token-pair.interface';
import { TokenRevocationService } from './token-revocation.service';
import { InMemoryBloomFilterService } from '../common/bloom/in-memory-bloom-filter.service';
import { makeJwtAccessPayload, makeJwtRefreshPayload } from '../common/v8/shape-stable';
import { RegistrationPolicyService } from './registration-policy.service';
import { timingSafeEqual } from '../common/crypto/timing-safe';
import { isBanActive } from '../access/platform-owners';

// Pre-computed dummy Argon2id hash for constant-time login rejection when user is not found
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHR2YWx1ZTEyMw$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly tokenRevocationService: TokenRevocationService,
    @Inject(forwardRef(() => SessionsService))
    private readonly sessionsService: SessionsService,
    private readonly bloomFilter: InMemoryBloomFilterService,
    private readonly registrationPolicy: RegistrationPolicyService,
  ) {}

  async checkUsername(rawUsername: string): Promise<{ isAvailable: boolean }> {
    const username = (rawUsername || '').replace(/^@+/, '').trim();
    if (!username || username.length < 2) {
      return { isAvailable: false };
    }
    if ((RESERVED_USERNAMES as readonly string[]).includes(username.toLowerCase())) {
      return { isAvailable: false };
    }
    const user = await this.usersService.findByUsername(username);
    return { isAvailable: !user };
  }

  async register(dto: RegisterDto, meta: RequestMeta = {}) {
    this.registrationPolicy.assertRegistrationOpen();
    const birthdayError = registrationBirthDateError(dto.birthDate);
    if (birthdayError) throw new BadRequestException(birthdayError);
    const admission = registrationAdmissionSchema.safeParse(dto.admission);
    if (!admission.success)
      throw new BadRequestException('Confirm your country of residence and the current terms');
    const band = registrationAgeBand(new Date(dto.birthDate));
    if (
      band === 'AGE_13' &&
      (admission.data.contractingRole !== 'PARENT_FOR_CHILD' || !admission.data.guardianApproval)
    ) {
      throw new BadRequestException(
        'A parent or legal guardian must accept the terms on behalf of a 13-year-old',
      );
    }
    if (band === 'AGE_14_17' && !admission.data.guardianApproval) {
      throw new BadRequestException('Your parent or legal guardian must agree to the terms');
    }
    if (band !== 'AGE_13' && admission.data.contractingRole !== 'SELF') {
      throw new BadRequestException('Select the contracting role appropriate for your age');
    }
    const [existingByEmail, existingByUsername] = await Promise.all([
      this.usersService.findByEmail(dto.email),
      this.usersService.findByUsername(dto.username),
    ]);

    if (existingByEmail) {
      throw new ConflictException('Email is already registered');
    }
    if (existingByUsername) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await argon2.hash(dto.password);

    let user: User;
    try {
      user = await this.usersService.create(
        new CreateUserDto({
          email: dto.email,
          username: dto.username,
          displayName: dto.displayName,
          passwordHash,
          birthDate: new Date(dto.birthDate),
          gender: dto.gender,
          admission: admission.data,
        }),
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email or username is already taken');
      }
      throw error;
    }

    let tokens: TokenPair;
    try {
      tokens = await this.issueTokenPair(user.id, user.email, user.username, meta);
    } catch {
      throw new ServiceUnavailableException({
        errorCode: 'ACCOUNT_CREATED_SIGN_IN',
        message: 'Your account was created, but the session could not be started. Please sign in.',
      });
    }

    // Seed Bloom Filter so future username/email checks hit the fast-path
    this.bloomFilter.add('username', user.username.toLowerCase());
    this.bloomFilter.add('email', user.email.toLowerCase());

    return {
      ...tokens,
      user: this.toPublicUser(user),
    };
  }

  async login(dto: LoginDto, meta: RequestMeta = {}) {
    const rawIdentifier = (dto.email || dto.identity || '').trim();
    if (!rawIdentifier) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const identifier = rawIdentifier.toLowerCase();
    let user = await this.usersService.findByEmail(identifier);
    if (!user) {
      user = await this.usersService.findByUsername(rawIdentifier.replace(/^@+/, ''));
    }

    if (!user) {
      await argon2.verify(DUMMY_ARGON2_HASH, dto.password).catch(() => false);
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (isBanActive(user)) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_BANNED',
        message: 'Account is banned',
      });
    }

    const tokens = await this.issueTokenPair(user.id, user.email, user.username, meta);

    return {
      ...tokens,
      user: this.toPublicUser(user),
    };
  }

  async findAccount(_identifier: string): Promise<{ message: string }> {
    return {
      message: 'If an account matches that identifier, recovery instructions have been sent.',
    };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const payload = await this.verifyRefreshToken(refreshToken);

    const isRevoked = await this.tokenRevocationService.isTokenRevoked(
      payload.jti,
      payload.sub,
      (payload as { iat?: number }).iat,
    );
    const redisKey = this.buildRefreshKey(payload.sub, payload.jti);
    if (isRevoked) {
      // Reuse detection: revoke entire session family for this user
      await this.redisService.del(redisKey).catch(() => {});
      await this.revokeOtherSessions(payload.sub, '').catch(() => {});
      await this.tokenRevocationService.revokeAllUserTokens(payload.sub).catch(() => {});
      throw new UnauthorizedException('Refresh token reuse detected; all sessions revoked');
    }

    const exists = await this.redisService.exists(redisKey);
    if (!exists) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    if (isBanActive(user)) {
      throw new UnauthorizedException({
        errorCode: 'ACCOUNT_BANNED',
        message: 'Account is banned',
      });
    }

    // Rotate refresh token: invalidate old JTI and issue new pair
    const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
    await this.redisService.del(redisKey);
    await this.tokenRevocationService.revokeJti(payload.jti, refreshTtlSec);

    const { token: newRefreshToken, jti: newJti } = await this.signRefreshToken(user.id);
    const accessToken = await this.signAccessToken(user.id, user.email, user.username, newJti);
    await this.sessionsService.touch(payload.jti);

    return { accessToken, refreshToken: newRefreshToken };
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken);

    if (!timingSafeEqual(payload.sub, userId)) {
      throw new UnauthorizedException('Refresh token does not belong to the current user');
    }

    const redisKey = this.buildRefreshKey(payload.sub, payload.jti);
    await this.redisService.del(redisKey);
    const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
    await this.tokenRevocationService.revokeJti(payload.jti, refreshTtlSec);
    await this.sessionsService.deleteByJti(payload.jti);
  }

  async logoutBySessionJti(userId: string, sessionJti: string): Promise<void> {
    if (!sessionJti) return;
    await this.redisService.del(this.buildRefreshKey(userId, sessionJti));
    const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
    await this.tokenRevocationService.revokeJti(sessionJti, refreshTtlSec);
    await this.sessionsService.deleteByJti(sessionJti);
  }

  async changePassword(userId: string, dto: ChangePasswordDto, keepJti?: string): Promise<void> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('User no longer exists');

    const matches = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!matches) throw new UnauthorizedException('Current password is incorrect');

    const newHash = await argon2.hash(dto.newPassword);
    await this.usersService.updatePasswordHash(userId, newHash);

    if (keepJti) {
      await this.revokeOtherSessions(userId, keepJti);
    } else {
      await this.revokeOtherSessions(userId, '');
      await this.tokenRevocationService.revokeAllUserTokens(userId);
    }
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('User no longer exists');
    return argon2.verify(user.passwordHash, password);
  }

  async revokeRefreshByJti(userId: string, jti: string): Promise<void> {
    await this.redisService.del(this.buildRefreshKey(userId, jti));
    const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
    await this.tokenRevocationService.revokeJti(jti, refreshTtlSec);
  }

  async revokeOtherSessions(userId: string, keepJti: string): Promise<void> {
    const revokedJtis = await this.sessionsService.revokeOthers(userId, keepJti);
    await Promise.all(
      revokedJtis.map((jti) => this.redisService.del(this.buildRefreshKey(userId, jti))),
    );
    const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
    await this.tokenRevocationService.revokeJtis(revokedJtis, refreshTtlSec);
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    username: string,
    meta: RequestMeta = {},
  ): Promise<TokenPair> {
    const { token: refreshToken, jti } = await this.signRefreshToken(userId);
    const accessToken = await this.signAccessToken(userId, email, username, jti);

    const replacedJti = await this.sessionsService.create(userId, jti, meta);
    if (replacedJti) {
      await this.redisService.del(this.buildRefreshKey(userId, replacedJti)).catch(() => {});
      const refreshTtlSec = this.parseTtlToSeconds(this.getRequiredEnv('JWT_REFRESH_TTL'));
      await this.tokenRevocationService.revokeJti(replacedJti, refreshTtlSec).catch(() => {});
    }

    return { accessToken, refreshToken };
  }

  private signAccessToken(
    userId: string,
    email: string,
    username: string,
    jti: string,
  ): Promise<string> {
    // Shape-stable payload: always exactly {type, sub, email, username, jti}
    // — V8 JIT compiles all call sites to the same monomorphic machine-code path
    const payload = makeJwtAccessPayload(userId, email, username, jti);
    // Use the private key (ES256) if explicitly provided; otherwise fall back to the
    // shared secret (HS256) for backward compatibility with existing tokens.
    const privateKey = this.configService.get<string>('JWT_ACCESS_PRIVATE_KEY');
    return this.jwtService.signAsync(payload, {
      ...(privateKey
        ? { privateKey, algorithm: 'ES256' }
        : { secret: this.getRequiredEnv('JWT_ACCESS_SECRET') }),
      expiresIn: this.getRequiredEnv('JWT_ACCESS_TTL') as StringValue,
    });
  }

  private async signRefreshToken(userId: string): Promise<{ token: string; jti: string }> {
    const jti = randomUUID();
    const ttl = this.getRequiredEnv('JWT_REFRESH_TTL');

    // Shape-stable payload: always exactly {type, sub, jti}
    const payload = makeJwtRefreshPayload(userId, jti);
    const token = await this.jwtService.signAsync(payload, {
      secret: this.getRequiredEnv('JWT_REFRESH_SECRET'),
      expiresIn: ttl as StringValue,
    });

    const ttlSeconds = this.parseTtlToSeconds(ttl);
    await this.redisService.set(this.buildRefreshKey(userId, jti), '1', ttlSeconds);

    return { token, jti };
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
    return value;
  }

  private async verifyRefreshToken(refreshToken: string): Promise<RefreshTokenPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.getRequiredEnv('JWT_REFRESH_SECRET'),
      });

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private buildRefreshKey(userId: string, jti: string): string {
    return `refresh:${userId}:${jti}`;
  }

  private parseTtlToSeconds(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl);
    if (!match) {
      const asNumber = Number(ttl);
      return Number.isNaN(asNumber) ? 60 * 60 * 24 * 7 : asNumber;
    }

    const value = Number(match[1]);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      s: 1,
      m: 60,
      h: 60 * 60,
      d: 60 * 60 * 24,
    };

    return value * multipliers[unit];
  }

  private toPublicUser(user: {
    id: string;
    email: string;
    username: string;
    displayName?: string | null;
  }): PublicUser {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName ?? null,
    };
  }
}
