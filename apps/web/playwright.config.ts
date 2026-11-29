import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../../tests/e2e',
  timeout: 45_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:3099',
    trace: 'on-first-retry',
    ...(process.env.CI ? {} : { channel: 'chrome' }),
  },
  webServer: {
    command: 'npx next start -p 3099',
    cwd: '.',
    url: 'http://127.0.0.1:3099/api/v1/health',
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      TRAILLINK_MEMORY_STORE: '1',
    },
  },
});
