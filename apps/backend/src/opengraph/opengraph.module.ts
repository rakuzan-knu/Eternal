import { roleControllers } from '../config/service-role';
import { Module } from '@nestjs/common';
import { OpenGraphService } from './opengraph.service';
import { OpenGraphController } from './opengraph.controller';
import { SeoBotMiddlewareRepository } from './seo-bot-middleware.repository';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [RedisModule],
  controllers: roleControllers('core', [OpenGraphController]),
  providers: [OpenGraphService, SeoBotMiddlewareRepository],
  exports: [OpenGraphService],
})
export class OpenGraphModule {}
