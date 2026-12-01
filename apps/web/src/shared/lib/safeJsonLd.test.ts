import { describe, expect, it } from 'vitest';
import { safeJsonLd } from './safeJsonLd';

describe('safeJsonLd', () => {
  it('escapes </script> and HTML/JS breakout payloads', () => {
    const payload = {
      name: '</script><img src=x onerror=alert(1)>',
      ampersand: 'A & B',
      separators: 'line\u2028para\u2029end',
    };

    const serialized = safeJsonLd(payload);

    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(serialized).toContain('\\u003c/script\\u003e\\u003cimg src=x onerror=alert(1)\\u003e');
    expect(serialized).toContain('\\u0026');
    expect(serialized).toContain('\\u2028');
    expect(serialized).toContain('\\u2029');
    expect(JSON.parse(serialized)).toEqual(payload);
  });
});
