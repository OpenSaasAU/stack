import { defineConfig, defaultExclude } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    globals: true,
    exclude: [...defaultExclude, '**/dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'json-summary'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.d.ts',
        '**/*.config.*',
        '**/index.ts',
        'bin/',
        'generator/',
      ],
      thresholds: {
        'src/access/**': {
          perFile: true,
          statements: 76,
          branches: 71,
          functions: 78,
          lines: 81,
        },
        'src/context/**': {
          perFile: true,
          statements: 86,
          branches: 80,
          functions: 92,
          lines: 90,
        },
        'src/validation/**': {
          perFile: true,
          statements: 92,
          branches: 86,
          functions: 98,
          lines: 95,
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
