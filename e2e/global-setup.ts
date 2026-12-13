import * as fs from 'node:fs'
import * as path from 'node:path'
import { FullConfig } from '@playwright/test'
import { setupDatabase } from './utils/db.js'
import { REQUIRED_ENV } from './utils/required-env.js'

function writeEnvFile(exampleDir: string): void {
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

async function globalSetup(_config: FullConfig) {
  console.log('=== Global Setup for E2E Tests ===')

  const exampleDir = path.join(process.cwd(), 'examples/starter-auth')
  writeEnvFile(exampleDir)

  const { url, provenance } = await setupDatabase(exampleDir)
  console.log(
    `Database ready (${provenance}): ${provenance === 'dev-database' ? url : 'the DATABASE_URL server'}`,
  )

  console.log('=== Global Setup Complete ===\n')
}

export default globalSetup
