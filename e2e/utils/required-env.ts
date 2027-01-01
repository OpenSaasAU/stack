import * as fs from 'node:fs'
import * as path from 'node:path'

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

export function writeEnvFile(exampleDir: string): void {
  const envPath = path.join(exampleDir, '.env')
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : ''
  const missing = REQUIRED_ENV.filter(
    ([key]) => !new RegExp(`^\\s*(export\\s+)?${key}\\s*=`, 'm').test(existing),
  )
  if (missing.length === 0) return

  const prefix = existing === '' || existing.endsWith('\n') ? existing : `${existing}\n`
  const added = missing.map(([key, value]) => `${key}="${value}"`).join('\n')
  fs.writeFileSync(envPath, `${prefix}${added}\n`, 'utf8')
}
