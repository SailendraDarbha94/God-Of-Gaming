import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Against a real stack the suites share one database and sign the same test numbers in, so they
    // run one file after another.
    fileParallelism: process.env.GOG_TEST_SUPABASE_URL === undefined,
  },
});
