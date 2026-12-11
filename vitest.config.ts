import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'apps/web/vitest.config.ts',
      'apps/backend/vitest.config.ts',
      'apps/mobile/vitest.config.ts',
      'apps/desktop/vitest.config.ts',
      'packages/shared/permissions/vitest.config.ts',
      'packages/shared/features/vitest.config.ts',
    ],
  },
});
