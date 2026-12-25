#!/usr/bin/env node

import process from 'node:process'

if (process.argv[2] === 'graph' || process.argv[2] === 'scenarios') {
  const { runGraphCli } = await import('./graph-cli.js')
  await runGraphCli(process.argv)
} else {
  await import('./program.js')
}
