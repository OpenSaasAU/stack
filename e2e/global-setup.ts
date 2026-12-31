import * as path from 'node:path'
import { FullConfig } from '@playwright/test'
import { setupDatabase } from './utils/db.js'
import { writeEnvFile } from './utils/required-env.js'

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
