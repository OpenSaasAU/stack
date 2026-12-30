import { defineConfig, defaultExclude } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    globals: true,
    hookTimeout: 120_000,
    testTimeout: 120_000,
    globalSetup: ['./vitest.global-setup.mjs'],
    exclude: [...defaultExclude, '**/dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'json-summary'],
      exclude: [
        'node_modules/',
        'tests/',
        'dist/',
        '**/*.d.ts',
        '**/*.config.*',
        '**/index.ts',
        'src/ui/**',
        'src/client/**',
      ],
    },
  },
  resolve: {
    alias: {
      '@/lib/auth': path.resolve(__dirname, './tests/helpers/example-auth.ts'),
      '@': path.resolve(__dirname, './src'),
    },
  },
})
