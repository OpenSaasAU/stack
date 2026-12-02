import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'
import { playwright } from '@vitest/browser-playwright'

export default defineConfig({
  plugins: [react()],
  server: {
    preTransformRequests: false,
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    hookTimeout: 120_000,
    testTimeout: 120_000,
    globalSetup: ['./vitest.global-setup.mjs'],
    setupFiles: ['./tests/setup.ts'],
    exclude: process.env.BROWSER_TEST === 'true' ? [] : ['**/browser/**'],
    include:
      process.env.BROWSER_TEST === 'true'
        ? ['tests/browser/**/*.test.{ts,tsx}']
        : ['tests/**/*.test.{ts,tsx}', '!tests/browser/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'json-summary'],
      reportsDirectory: process.env.BROWSER_TEST === 'true' ? './coverage-browser' : './coverage',
      exclude: ['node_modules/', 'tests/', 'dist/', '**/*.d.ts', '**/*.config.*', '**/index.ts'],
    },
    browser: {
      enabled: process.env.BROWSER_TEST === 'true',
      instances: [
        {
          browser: 'chromium',
        },
      ],
      provider: playwright(
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } }
          : {},
      ),
      headless: true,
      screenshotFailures: true,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
