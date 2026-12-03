import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // Performance, audit, and design suites run through their dedicated configs.
  testIgnore: [
    '**/audit-remediation.spec.ts',
    '**/ui-review.spec.ts',
    '**/search-performance.spec.ts',
    '**/media-performance.spec.ts',
    '**/memory-performance.spec.ts',
    '**/data-window-performance.spec.ts',
    '**/design/**',
  ],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 90_000,
  expect: {
    timeout: 20_000,
  },
  globalTimeout: 15 * 60 * 1000,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--no-sandbox',
            '--disable-setuid-sandbox',
          ],
        },
        permissions: ['camera', 'microphone'],
      },
    },
  ],
  webServer: {
    command:
      process.env.PLAYWRIGHT_USE_PREVIEW === '1'
        ? 'pnpm exec vite preview --host 127.0.0.1 --port 5173 --strictPort'
        : 'pnpm exec vite --host 127.0.0.1 --port 5173',
    // Pin the API origin for the test dev server: a developer's .env may point
    // VITE_API_URL at a deployed backend, but e2e mocks must target a fixed
    // local origin (mirrored by the API_BASE default in e2e/fixtures.ts).
    env: {
      ...process.env,
      VITE_API_URL: 'http://127.0.0.1:3000',
      // Requests to GIPHY are intercepted by the picker regression test.
      VITE_GIPHY_API_KEY: 'e2e-own-test-key',
      VITE_GIPHY_CHAT_API_KEY: 'e2e-chat-test-key',
      NODE_ENV: 'test',
    },
    url: 'http://127.0.0.1:5173',
    // Never reuse an already-running dev server: it may carry a different
    // VITE_API_URL from the developer's .env, which would dodge the mocks.
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
