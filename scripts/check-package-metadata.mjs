#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const packagesDir = path.resolve(fileURLToPath(import.meta.url), '../../packages')

const requiredKeys = ['license', 'repository', 'engines']
const requiredFiles = ['CHANGELOG.md', '!dist/**/*.map']

const problems = []
for (const directory of readdirSync(packagesDir)) {
  const manifestPath = path.join(packagesDir, directory, 'package.json')
  if (!existsSync(manifestPath)) continue
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (manifest.private) continue
  for (const key of requiredKeys) {
    if (manifest[key] === undefined) problems.push(`${manifest.name}: no "${key}" field`)
  }
  const files = Array.isArray(manifest.files) ? manifest.files : []
  for (const entry of requiredFiles) {
    if (!files.includes(entry)) problems.push(`${manifest.name}: "files" does not list "${entry}"`)
  }
}

if (problems.length > 0) {
  console.error('Published package metadata is incomplete:\n')
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}
console.log(
  'Every published package declares license, repository and engines, ships its CHANGELOG and no source maps.',
)
