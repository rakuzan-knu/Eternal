import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shared-features',
    include: ['src/**/*.spec.ts'],
    environment: 'node',
  },
});
