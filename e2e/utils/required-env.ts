export const REQUIRED_ENV: readonly (readonly [string, string])[] = [
  ['BETTER_AUTH_SECRET', 'test-secret-key-for-e2e-tests-only-not-for-production-use'],
  ['BETTER_AUTH_URL', 'http://localhost:3000'],
  ['NEXT_PUBLIC_APP_URL', 'http://localhost:3000'],
]

export function assertRequiredEnv(): void {
  const missing = REQUIRED_ENV.filter(([key]) => !process.env[key]).map(([key]) => key)
  if (missing.length === 0) return

  throw new Error(
    `e2e: missing required environment variable(s): ${missing.join(', ')}.\n` +
      'These must be set in the shell that runs `pnpm test:e2e` — the starter-auth ' +
      "webServer needs them to boot, which happens before Playwright's own global " +
      "setup gets a chance to default them. See e2e/README.md's Environment " +
      'Variables section for values that work locally.',
  )
}
