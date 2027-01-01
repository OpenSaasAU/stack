#!/usr/bin/env node

import process from 'node:process'

const LIGHT_COMMANDS = ['graph', 'rules', 'scenarios']

if (LIGHT_COMMANDS.includes(process.argv[2])) {
  const { runGraphCli } = await import('./graph-cli.js')
  await runGraphCli(process.argv)
} else {
  await import('./program.js')
}
