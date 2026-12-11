import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../users/users.service';
import { AccessTokenPayload, RequestUser } from '../interfaces/jwt-payload.interface';
import { TokenRevocationService } from '../token-revocation.service';
import { isBanActive } from '../../access/platform-owners';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly tokenRevocationService: TokenRevocationService,
  ) {
    const publicKey = configService.get<string>('JWT_ACCESS_PUBLIC_KEY')?.replace(/\\n/g, '\n');
    const prevPublicKey = configService
      .get<string>('JWT_ACCESS_PUBLIC_KEY_PREVIOUS')
      ?.replace(/\\n/g, '\n');
    const secret = configService.get<string>('JWT_ACCESS_SECRET');

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['ES256', 'HS256'],
      secretOrKeyProvider: (
        _request: unknown,
        rawJwtToken: string,
        done: (err: unknown, secretOrKey?: string | Buffer) => void,
      ) => {
        try {
          const headerSegment = rawJwtToken.split('.')[0];
          if (!headerSegment) {
            return done(new UnauthorizedException('Malformed JWT header'));
          }
          const header = JSON.parse(Buffer.from(headerSegment, 'base64url').toString('utf8')) as {
            alg?: string;
            kid?: string;
          };

          if (header.alg === 'ES256') {
            if (header.kid === 'previous' && prevPublicKey) {
              return done(null, prevPublicKey);
            }
            if (publicKey) {
              return done(null, publicKey);
            }
            if (prevPublicKey) {
              return done(null, prevPublicKey);
            }
            return done(new UnauthorizedException('ES256 public key not configured'));
          }

          if (header.alg === 'HS256') {
            if (secret) {
              return done(null, secret);
            }
            return done(new UnauthorizedException('HS256 secret not configured'));
          }

          return done(new UnauthorizedException('Unsupported token algorithm'));
        } catch {
          return done(new UnauthorizedException('Invalid JWT header'));
        }
      },
    });
  }

  async validate(payload: AccessTokenPayload): Promise<RequestUser> {
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    // Token Revocation List (TRL) Bloom Filter check (instant O(1), zero DB load)
    const isRevoked = await this.tokenRevocationService.isTokenRevoked(
      payload.jti,
      payload.sub,
      (payload as unknown as { iat?: number }).iat,
    );
    if (isRevoked) {
      throw new UnauthorizedException('Token has been revoked');
    }

    // Recheck existence so account deletion takes effect across all service processes.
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

    const requestUser: RequestUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      sessionJti: payload.jti,
    };

    return requestUser;
  }
}
