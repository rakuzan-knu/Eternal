import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shared-permissions',
    include: ['src/**/*.spec.ts'],
    environment: 'node',
  },
});
