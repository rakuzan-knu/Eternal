import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'desktop',
    environment: 'node',
    testTimeout: 30000,
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
