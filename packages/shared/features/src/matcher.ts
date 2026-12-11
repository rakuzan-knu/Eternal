import { FEATURES, featureAncestors, type FeatureKey } from './registry.js';

export const CORE_API_PATHS: readonly string[] = [
  '/',
  '/auth/login',
  '/auth/logout',
  '/auth/refresh',
  '/auth/register',
  '/auth/registration-policy',
  '/auth/check-username',
  '/auth/find-account',
  '/auth/change-password',
  '/auth/verify-password',
  '/auth/sessions/**',
  '/auth/passkeys/**',
  '/auth/step-up/**',
  '/me/**',
  '/users/me',
  '/users/me/privacy/**',
  '/users/me/data-export/**',
  '/flags/**',
  '/admin/**',
  '/health/**',
  '/ping',
  '/metrics/**',
  '/events/**',
  '/bff/**',
  '/uploads/direct/**',
  '/announcements/**',
];

type Segments = readonly string[];

interface CompiledPattern {
  readonly segments: Segments;
  readonly rest: boolean;
}

function compile(pattern: string): CompiledPattern {
  const parts = pattern.split('/').filter(Boolean);
  const rest = parts[parts.length - 1] === '**';
  return { segments: rest ? parts.slice(0, -1) : parts, rest };
}

function matches(compiled: CompiledPattern, path: Segments): boolean {
  if (
    compiled.rest
      ? path.length < compiled.segments.length
      : path.length !== compiled.segments.length
  ) {
    return false;
  }
  for (let index = 0; index < compiled.segments.length; index++) {
    const expected = compiled.segments[index];
    if (expected !== '*' && expected !== path[index]) return false;
  }
  return true;
}

export function normalizeApiPath(url: string): string {
  let path = url.split(/[?#]/, 1)[0] ?? '';
  const schemeMatch = /^[a-z][a-z\d+.-]*:\/\/[^/]+/i.exec(path);
  if (schemeMatch) path = path.slice(schemeMatch[0].length);
  try {
    path = decodeURIComponent(path);
  } catch {
    return '/';
  }
  path = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  path = `/${path.replace(/^\/+/, '')}`;
  path = path.replace(/^\/(?:api\/)?v\d+(?=\/|$)/, '').replace(/^\/api(?=\/|$)/, '');
  const segments: string[] = [];
  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      segments.pop();
      continue;
    }
    segments.push(segment.toLowerCase());
  }
  return `/${segments.join('/')}`;
}

function splitPath(path: string): string[] {
  return path.split('/').filter(Boolean);
}

interface CompiledFeature {
  readonly key: FeatureKey;
  readonly lineage: readonly FeatureKey[];
  readonly api: readonly CompiledPattern[];
  readonly apiExclude: readonly CompiledPattern[];
  readonly web: readonly CompiledPattern[];
  readonly socketEvents: readonly string[];
}

const CORE_PATTERNS = CORE_API_PATHS.map(compile);

const COMPILED: readonly CompiledFeature[] = FEATURES.map((feature) => ({
  key: feature.key,
  lineage: [feature.key, ...featureAncestors(feature.key)],
  api: feature.api.map(compile),
  apiExclude: ('apiExclude' in feature ? feature.apiExclude : []).map(compile),
  web: feature.web.map(compile),
  socketEvents: 'socketEvents' in feature ? feature.socketEvents : [],
}));

export function isCoreApiPath(url: string): boolean {
  const segments = splitPath(normalizeApiPath(url));
  return CORE_PATTERNS.some((pattern) => matches(pattern, segments));
}

export function featuresForApiPath(url: string): FeatureKey[] {
  const segments = splitPath(normalizeApiPath(url));
  if (CORE_PATTERNS.some((pattern) => matches(pattern, segments))) return [];
  const found = new Set<FeatureKey>();
  for (const feature of COMPILED) {
    if (!feature.api.some((pattern) => matches(pattern, segments))) continue;
    if (feature.apiExclude.some((pattern) => matches(pattern, segments))) continue;
    for (const key of feature.lineage) found.add(key);
  }
  return [...found];
}

export function featuresForWebPath(pathname: string): FeatureKey[] {
  const segments = splitPath(normalizeApiPath(pathname));
  const found = new Set<FeatureKey>();
  for (const feature of COMPILED) {
    if (!feature.web.some((pattern) => matches(pattern, segments))) continue;
    for (const key of feature.lineage) found.add(key);
  }
  return [...found];
}

export function featuresForSocketEvent(event: string): FeatureKey[] {
  const found = new Set<FeatureKey>();
  for (const feature of COMPILED) {
    const hit = feature.socketEvents.some((prefix) =>
      prefix === '*' ? true : prefix.endsWith(':') ? event.startsWith(prefix) : event === prefix,
    );
    if (!hit) continue;
    for (const key of feature.lineage) found.add(key);
  }
  return [...found];
}
