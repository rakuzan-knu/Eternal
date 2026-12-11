import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FeatureSwitchesService } from './feature-switches.service';

interface GateRequest {
  method: string;
  url: string;
}

interface GateReply {
  code(status: number): GateReply;
  header(name: string, value: string): GateReply;
  send(body: unknown): unknown;
}

interface GateInstance {
  addHook(
    name: 'onRequest',
    hook: (request: GateRequest, reply: GateReply) => Promise<void>,
  ): unknown;
}

export function createFeatureGateHook(switches: Pick<FeatureSwitchesService, 'blockApi'>) {
  return async (request: GateRequest, reply: GateReply): Promise<void> => {
    if (request.method === 'OPTIONS') return;
    const blocked = switches.blockApi(request.url);
    if (!blocked) return;
    await reply
      .code(404)
      .header('cache-control', 'no-store')
      .header('x-feature-disabled', blocked.feature)
      .send({ statusCode: 404, ...blocked });
  };
}

export async function registerFeatureGate(app: NestFastifyApplication): Promise<void> {
  const hook = createFeatureGateHook(app.get(FeatureSwitchesService));
  const plugin = Object.assign(
    (instance: GateInstance, _options: unknown, done: () => void) => {
      instance.addHook('onRequest', hook);
      done();
    },
    { [Symbol.for('skip-override')]: true },
  );
  await app.register(plugin);
}
