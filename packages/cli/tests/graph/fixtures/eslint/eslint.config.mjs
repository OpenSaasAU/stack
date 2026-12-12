export default Promise.resolve([
  { ignores: ['apps/web/src/legacy.cjs'] },
  { rules: { 'local/everywhere': 'error' } },
  [
    {
      files: ['apps/**/*.ts', 'apps/**/*.tsx'],
      ignores: ['apps/web/src/utils/**'],
      rules: { 'local/apps-only': ['error', {}], 'local/off-later': 'warn' },
    },
  ],
  {
    files: ['**/lib/**'],
    rules: { 'local/off-later': 'off', 'local/never': ['off'] },
  },
  { files: ['apps/web/src/lib/slug.ts'], rules: { 'local/off-later': 2 } },
  { files: ['libs/**'], rules: { 'local/never': 0 } },
])
