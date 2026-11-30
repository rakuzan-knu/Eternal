import { Controller, Get, Headers, UnauthorizedException, VERSION_NEUTRAL } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { MetricsService } from './metrics.service';

@Controller({ path: 'metrics', version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  async getMetrics(
    @Headers('authorization') authHeader?: string,
    @Headers('x-metrics-token') metricsToken?: string,
  ): Promise<string> {
    const expectedToken = process.env.METRICS_SCRAPE_TOKEN;
    if (expectedToken) {
      const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const provided = metricsToken || bearer;
      const expectedBuf = Buffer.from(expectedToken);
      const providedBuf = Buffer.from(provided);
      if (
        expectedBuf.length === 0 ||
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
      ) {
        throw new UnauthorizedException('Invalid metrics scrape token');
      }
    } else if (process.env.NODE_ENV === 'production' && process.env.METRICS_PUBLIC !== 'true') {
      throw new UnauthorizedException(
        'Metrics endpoint requires METRICS_SCRAPE_TOKEN in production',
      );
    }
    return this.metricsService.getMetrics();
  }
}
