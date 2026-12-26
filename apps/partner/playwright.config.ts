import { defineConfig, devices } from '@playwright/test';

const PORT = 3101;

/**
 * The end-to-end tests run against a production build on sample data, which has to exist already
 * (docs/spec/09-partner-app.md, The end-to-end tests):
 *
 *   NEXT_PUBLIC_GOG_DATA_SOURCE=fixtures pnpm --filter @gog/partner build
 *   pnpm --filter @gog/partner e2e
 */
export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    // A server someone left running may serve an older build, or another data source.
    reuseExistingServer: false,
  },
});
