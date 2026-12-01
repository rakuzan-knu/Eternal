export type ApiService = 'core' | 'messenger' | 'reels' | 'music';
export type ServiceOrigins = Partial<Record<ApiService, string>>;

// Everything outside these feature namespaces belongs to core, including future modules.
export function getApiService(url: string): ApiService {
  let rawPath = url.split(/[?#]/, 1)[0] ?? '';
  if (!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(rawPath)) {
    try {
      rawPath = new URL(
        rawPath.startsWith('/') ? rawPath : `/${rawPath}`,
        'https://eternal.invalid',
      ).pathname.replace(/\/{2,}/g, '/');
    } catch {
      // keep rawPath
    }
  }
  const path =
    '/' +
    rawPath
      .replace(/^\/+/, '')
      .replace(/^(?:api\/)?v1(?:\/|$)/, '')
      .replace(/^api(?:\/|$)/, '');
  if (/^\/integrations\/github\/callback(\/|$)/.test(path)) return 'core';
  if (
    /^\/(conversations|calls|crypto\/prekeys|e2ee|messenger|soundboard|watch-together)(\/|$)/.test(
      path,
    )
  )
    return 'messenger';
  if (/^\/reels(\/|$)/.test(path)) return 'reels';
  if (/^\/(integrations|spotify)(\/|$)/.test(path) || /^\/auth\/spotify(\/|$)/.test(path))
    return 'music';
  return 'core';
}

export function getServiceBaseUrl(url: string, origins: ServiceOrigins, fallback: string): string {
  // Absolute requests retain their explicit destination; only relative API paths are routed.
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) return fallback;
  const configured = origins[getApiService(url)]?.trim();
  if (!configured) return fallback;
  let end = configured.length;
  while (end > 0 && configured.charCodeAt(end - 1) === 47) end--;
  const origin = configured.slice(0, end);
  if (!origin) return fallback;
  return origin.endsWith('/v1') ? origin : `${origin}/v1`;
}
