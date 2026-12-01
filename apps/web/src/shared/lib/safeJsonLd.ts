/**
 * Safely serialize an object to a JSON-LD string for inline `<script type="application/ld+json">`.
 * Escapes `<`, `>`, `&`, `\u2028`, and `\u2029` to prevent Stored XSS / script-tag breakout.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
