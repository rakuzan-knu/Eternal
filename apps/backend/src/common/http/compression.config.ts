import type { FastifyCompressOptions } from '@fastify/compress';
import * as zlib from 'node:zlib';

const EXCLUDED_MIME_PREFIXES = ['image/', 'video/', 'audio/'] as const;

export function isCompressibleContentType(contentType: string): boolean {
  const mime = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (!mime) {
    return false;
  }

  if (mime === 'text/event-stream') {
    return false;
  }

  for (const prefix of EXCLUDED_MIME_PREFIXES) {
    if (mime.startsWith(prefix)) {
      return false;
    }
  }

  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime.endsWith('+json') ||
    mime === 'application/javascript' ||
    mime === 'application/xml' ||
    mime.endsWith('+xml')
  );
}

export function createFastifyCompressOptions(): FastifyCompressOptions {
  return {
    threshold: 1024,
    encodings: ['br', 'gzip', 'deflate'],
    customTypes: isCompressibleContentType,
    brotliOptions: {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
      },
    },
    zlibOptions: {
      level: 6,
    },
  };
}
