#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(fileURLToPath(import.meta.url), '../..')
const require = createRequire(import.meta.url)
const cli = path.resolve(
  path.dirname(require.resolve('@opensaas/stack-cli/graph')),
  '../../bin/opensaas.js',
)

function opensaas(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: repoRoot, stdio: 'inherit' })
  if (result.error) throw result.error
  return result.status ?? 1
}

const workDir = mkdtempSync(path.join(tmpdir(), 'opensaas-graph-'))
const graphFile = path.join(workDir, 'graph.json')
let status
try {
  status = opensaas('graph', 'index', '.', '--out', graphFile)
  if (status === 0) status = opensaas('graph', 'run', graphFile, 'patterns')
} finally {
  rmSync(workDir, { recursive: true, force: true })
}
process.exit(status)
