import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsMiddleware implements NestMiddleware {
  constructor(private readonly metricsService: MetricsService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const startTime = process.hrtime.bigint();
    const method = req.method;

    const resolveRouteLabel = (): string => {
      const fastifyRoute = (req as unknown as { routeOptions?: { url?: string } }).routeOptions
        ?.url;
      if (fastifyRoute) return fastifyRoute;
      if ((req.route as { path?: string } | undefined)?.path) {
        return (req.route as { path: string }).path;
      }
      const rawUrl =
        req.path || (req as unknown as { raw?: { url?: string } }).raw?.url || req.url || '/';
      const pathOnly = rawUrl.split('?')[0] || '/';
      // Collapse UUIDs, numeric IDs, and long tokens to prevent cardinality explosion
      return pathOnly
        .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
        .replace(/\/\d+(?=\/|$)/g, '/:id')
        .replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, '/:token');
    };

    let recorded = false;
    const record = () => {
      if (recorded) return;
      recorded = true;
      const duration = Number(process.hrtime.bigint() - startTime) / 1_000_000;
      const statusCode = res.statusCode || 200;
      const route = statusCode === 404 ? 'UNMATCHED' : resolveRouteLabel();

      this.metricsService.recordHttpRequest(method, route, statusCode, duration);
      if (statusCode >= 400) {
        this.metricsService.recordHttpError(method, route, statusCode);
      }
    };

    const rawRes = (res as unknown as { raw?: Response }).raw;
    const targetEmitter = typeof res.once === 'function' ? res : rawRes;

    const cleanup = () => {
      if (targetEmitter && typeof targetEmitter.removeListener === 'function') {
        targetEmitter.removeListener('finish', onComplete);
        targetEmitter.removeListener('close', onComplete);
      }
    };

    const onComplete = () => {
      cleanup();
      record();
    };

    if (targetEmitter && typeof targetEmitter.once === 'function') {
      targetEmitter.once('finish', onComplete);
      targetEmitter.once('close', onComplete);
    }

    if (typeof res.send === 'function') {
      const originalSend = res.send.bind(res);
      res.send = (data: unknown) => {
        record();
        res.send = originalSend;
        return originalSend(data);
      };
    }

    next();
  }
}
