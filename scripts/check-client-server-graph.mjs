#!/usr/bin/env node

import path from 'node:path'
import {
  APPLICATION_ROOTS,
  CLIENT_ENTRIES,
  SELF_TEST_BAD,
  SELF_TEST_GOOD,
  SELF_TEST_REASONS,
  check,
  repoRoot,
  report,
} from './lib/client-server-graph.mjs'

const args = process.argv.slice(2)

if (args.includes('--self-test')) {
  const fixtures = path.join(repoRoot, 'scripts/client-server-graph/self-test/packages')
  const { roots, findings } = check(fixtures)
  const discovered = new Set(roots.map((r) => path.basename(r)))
  const reported = new Set(findings.map((f) => path.basename(f.root)))
  const problems = []
  for (const name of [...SELF_TEST_BAD, ...SELF_TEST_GOOD]) {
    if (!discovered.has(name)) problems.push(`${name} is not discovered as a 'use client' root`)
  }
  for (const name of SELF_TEST_BAD) {
    if (!reported.has(name)) problems.push(`expected a finding for ${name}, got none`)
  }
  for (const f of findings) {
    const expected = SELF_TEST_REASONS[path.basename(f.root)]
    if (expected && (f.reached !== expected.reached || f.why !== expected.why)) {
      problems.push(
        `expected ${path.basename(f.root)} to reach ${expected.reached} (${expected.why}), got ${f.reached} (${f.why})`,
      )
    }
  }
  for (const name of reported) {
    if (!SELF_TEST_BAD.includes(name)) problems.push(`expected no finding for ${name}, got one`)
  }
  for (const name of discovered) {
    if (!SELF_TEST_BAD.includes(name) && !SELF_TEST_GOOD.includes(name)) {
      problems.push(`${name} is a root on neither expected list`)
    }
  }
  if (problems.length > 0) {
    console.error('Self-test failed:\n')
    for (const problem of problems) console.error(`  - ${problem}`)
    report(findings)
    process.exit(1)
  }
  console.log(
    `Self-test passed: ${SELF_TEST_BAD.length} bad client graphs reported, ${SELF_TEST_GOOD.length} good ones cleared.`,
  )
  process.exit(0)
}

const { roots, findings, inventory } = check(
  path.join(repoRoot, 'packages'),
  APPLICATION_ROOTS.map((dir) => path.join(repoRoot, dir)),
  CLIENT_ENTRIES.map((file) => path.join(repoRoot, file)),
)

if (args.includes('--inventory')) {
  console.log(`Values the graphs of ${roots.length} client roots import from core:`)
  for (const line of [...inventory].sort()) console.log(`  ${line}`)
}

if (findings.length > 0) {
  report(findings)
  process.exit(1)
}

console.log(
  `No client module reaches server-only code (${roots.length} roots: 'use client' modules under packages/*/src and ${APPLICATION_ROOTS.join(', ')}/, plus ${CLIENT_ENTRIES.length} client entries).`,
)
