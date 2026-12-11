import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const shared = (name: string) =>
  fileURLToPath(new URL(`../../packages/shared/${name}/src/index.ts`, import.meta.url));

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

function contentSecurityPolicy(apiOrigin: string | null, dev: boolean, captcha: boolean): string {
  const connect = ["'self'", apiOrigin, dev ? 'ws://localhost:*' : null].filter(Boolean).join(' ');
  return [
    "default-src 'none'",
    `script-src 'self'${captcha ? ` ${TURNSTILE_ORIGIN}` : ''}`,
    `frame-src ${captcha ? TURNSTILE_ORIGIN : "'none'"}`,
    `style-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src ${connect}`,
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

function cspPlugin(apiOrigin: string | null, captcha: boolean): Plugin {
  let dev = false;
  return {
    name: 'admin-csp',
    configResolved(config) {
      dev = config.command === 'serve';
    },
    transformIndexHtml(html) {
      const policy = contentSecurityPolicy(apiOrigin, dev, captcha).replace(
        dev ? '; upgrade-insecure-requests' : '',
        '',
      );
      return html.replace('%ADMIN_CSP%', policy);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiOrigin = originOf(env.VITE_API_URL ?? 'http://localhost:3000');
  return {
    plugins: [react(), tailwindcss(), cspPlugin(apiOrigin, Boolean(env.VITE_TURNSTILE_SITE_KEY))],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@social-network/shared-features': shared('features'),
        '@social-network/shared-permissions': shared('permissions'),
        '@social-network/shared-contracts': shared('contracts'),
      },
    },
    build: {
      target: 'es2023',
      sourcemap: false,
      cssCodeSplit: true,
      modulePreload: { polyfill: false },
    },
    server: { port: 5174, strictPort: true },
    preview: { port: 5174, strictPort: true },
  };
});
