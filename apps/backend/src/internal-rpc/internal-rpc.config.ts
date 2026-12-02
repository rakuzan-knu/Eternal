export const INTERNAL_RPC_PREFIX = '/internal/rpc';
export const INTERNAL_RPC_SECRET_HEADER = 'x-internal-rpc-secret';

export function isInternalRpcEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.INTERNAL_RPC_ENABLED === 'true';
}

export function getInternalRpcCoreUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const raw = env.INTERNAL_RPC_CORE_URL ?? env.CORE_API_URL;
  return raw ? raw.replace(/\/+$/, '') : undefined;
}

export function getInternalRpcTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.INTERNAL_RPC_TIMEOUT_MS);
  if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 30000) {
    return parsed;
  }
  return 3000;
}

export function getInternalRpcSharedSecret(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const secret = env.INTERNAL_RPC_SHARED_SECRET?.trim();
  return secret ? secret : undefined;
}
