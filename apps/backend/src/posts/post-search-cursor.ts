const POST_SEARCH_CURSOR_PREFIX = 'ps1:';

export function encodePostSearchCursor(offset: number): string {
  return Buffer.from(`${POST_SEARCH_CURSOR_PREFIX}${offset}`, 'utf8').toString('base64url');
}

export function decodePostSearchCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    if (!raw.startsWith(POST_SEARCH_CURSOR_PREFIX)) return 0;
    const value = Number(raw.slice(POST_SEARCH_CURSOR_PREFIX.length));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
