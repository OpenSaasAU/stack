import { defineConfig, devices } from '@playwright/test'
import { exampleDatabaseUrl } from './e2e/utils/db.js'
import { assertRequiredEnv } from './e2e/utils/required-env.js'

assertRequiredEnv()

function databaseEnvFor(
  databaseName: string,
): { DATABASE_URL: string; DIRECT_DATABASE_URL: string } | undefined {
  const url = exampleDatabaseUrl(databaseName)
  return url ? { DATABASE_URL: url, DIRECT_DATABASE_URL: '' } : undefined
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 1,
  reporter: process.env.CI ? 'github' : 'html',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: [
    {
      command:
        'cd examples/starter-auth && rm -rf .opensaas/dev-db && E2E_DISABLE_RATE_LIMITING=true pnpm build && E2E_DISABLE_RATE_LIMITING=true pnpm exec opensaas dev -- next start',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 180000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command:
        'cd examples/json-demo && rm -rf .opensaas/dev-db && pnpm exec opensaas dev -- next dev -p 3005',
      url: 'http://localhost:3005/admin',
      reuseExistingServer: !process.env.CI,
      timeout: 180000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: databaseEnvFor('json_demo_example'),
    },
    {
      command:
        'cd examples/tiptap-demo && rm -rf .opensaas/dev-db && pnpm build && pnpm exec opensaas dev -- next start -p 3002',
      url: 'http://localhost:3002/admin',
      reuseExistingServer: !process.env.CI,
      timeout: 180000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: databaseEnvFor('tiptap_demo_example'),
    },
    {
      command:
        'cd examples/file-upload-demo && rm -rf .opensaas/dev-db && pnpm exec opensaas dev -- next dev -p 3006',
      url: 'http://localhost:3006/admin',
      reuseExistingServer: !process.env.CI,
      timeout: 180000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: databaseEnvFor('file_upload_demo_example'),
    },
  ],
})
