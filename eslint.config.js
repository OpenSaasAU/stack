import js from '@eslint/js'
import tseslint from '@typescript-eslint/eslint-plugin'
import tsparser from '@typescript-eslint/parser'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
import starterAuthGuardrails from './examples/starter-auth/eslint.config.js'
import noComments from './scripts/eslint-rules/no-comments.js'

const local = { rules: { 'no-comments': noComments } }

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/out/**',
      '**/.opensaas/**',
      '**/build/**',
      '**/next.config.*',
      '**/next-env.d.ts',
      '**/__generated__/**',
      '**/.design-sync/**',
      '.claude/worktrees/**',
      '.agents/**',
      // Research spikes under specs/ are throwaway scripts run against pre-release
      // APIs and deliberately reach @internal surfaces; they are evidence, not shipped code.
      'specs/**/spikes/**',
      // Generator output committed as a CI determinism fixture, plus the scratch
      // projects the contract tests evaluate a rendered module in.
      'packages/cli/tests/fixtures/contract-project/prisma/**',
      'packages/cli/tests/fixtures/contract-project/prisma.config.ts',
      'packages/cli/tests/fixtures/contract-project/migrations/**',
      'packages/cli/tests/tmp-*/**',
      // The same generator output, committed by every example (ADR-0067).
      'examples/*/prisma/**',
      'examples/*/prisma.config.ts',
      'examples/*/migrations/**',
      // The nightly cold-clone scaffold, when one has been run locally.
      '.cold-clone/**',
      // Deliberately bad client graphs (`require`, `import x = require`) that
      // `pnpm check:client-server-graph --self-test` must report.
      'scripts/client-server-graph/self-test/**',
      // Doc-block compile check scratch (ESLint 9 flat config does not read .gitignore)
      'packages/rag/.doc-blocks-check-*/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      react: react,
      'react-hooks': reactHooks,
    },
    rules: {
      ...tseslint.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      // Base `no-redeclare` doesn't understand TypeScript function overload
      // signatures and flags each one as a duplicate declaration;
      // `@typescript-eslint/no-redeclare` is overload-aware.
      'no-redeclare': 'off',
      '@typescript-eslint/no-redeclare': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },
  {
    // Plain-Node ESM/CJS scripts (e.g. the Node-build verification consumer)
    // run under `node` and use Node globals (`console`, `process`).
    files: ['**/*.mjs', '**/*.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx,mts,cts}'],
    plugins: { local },
    rules: { 'local/no-comments': 'error' },
  },
  {
    files: ['packages/*/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', '**/__tests__/**', '**/tests/**'],
    rules: { 'local/no-comments': ['error', { allowExportedDocs: true }] },
  },
  ...starterAuthGuardrails.map((entry) => ({ ...entry, basePath: 'examples/starter-auth' })),
  prettier,
]
