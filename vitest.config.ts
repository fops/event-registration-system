import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Integration tests share one PostgreSQL database.
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Entry scripts only wire things together; React components are covered by Playwright.
      exclude: [
        'src/server.ts',
        'src/admin/build-assets.ts',
        'src/admin/components/**',
        'src/infrastructure/database/migrate.ts',
        'src/infrastructure/storage/init-bucket.ts',
        'src/infrastructure/database/seeds/seed.ts',
        'src/**/*.types.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
