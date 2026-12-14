export default Promise.resolve([
  { ignores: ['apps/web/src/legacy.cjs'] },
  { name: 'scoped', basePath: 'apps/web', ignores: ['src/utils/', '**/format.ts'] },
  { name: 'typescript', files: ['**/*.ts', '**/*.tsx'] },
  { rules: { 'local/everywhere': 'error' } },
  {
    basePath: 'libs/kit',
    files: ['src/*.ts'],
    ignores: ['src/index.ts'],
    rules: { 'local/kit-only': 'error' },
  },
  { basePath: 'libs/kit/src/widgets', rules: { 'local/widgets': 'error' } },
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
  {
    files: ['apps/**/*.ts', 'apps/**/*.tsx'],
    ignores: ['apps/web/src/lib/slug.ts'],
    rules: { 'local/only-lib': 'error' },
  },
  { files: ['apps/web/src/safe.ts'], rules: { 'local/only-lib': 'off' } },
])
