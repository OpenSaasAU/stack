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
      'packages/create-opensaas-app/templates/**',
      'specs/**/spikes/**',
      'packages/cli/tests/fixtures/contract-project/prisma/**',
      'packages/cli/tests/fixtures/contract-project/prisma.config.ts',
      'packages/cli/tests/fixtures/contract-project/migrations/**',
      'packages/cli/tests/tmp-*/**',
      'packages/cli/tests/graph/fixtures/workspace/**',
      'examples/*/prisma/**',
      'examples/*/prisma.config.ts',
      'examples/*/migrations/**',
      '.cold-clone/**',
      'scripts/client-server-graph/self-test/**',
      'scripts/client-side-effect-imports/self-test/**',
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
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    plugins: { local },
    rules: {
      'local/no-comments': 'error',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['packages/*/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', '**/__tests__/**', '**/tests/**'],
    rules: { 'local/no-comments': ['error', { allowExportedDocs: true }] },
  },
  ...starterAuthGuardrails.map((entry) => ({ ...entry, basePath: 'examples/starter-auth' })),
  prettier,
]
