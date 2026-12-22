import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const command = fileURLToPath(new URL('./check-agent-guides.mjs', import.meta.url))

function run(
  t,
  files,
  links = { 'AGENTS.md': 'CLAUDE.md', 'packages/core/AGENTS.md': 'CLAUDE.md' },
) {
  const root = mkdtempSync(join(tmpdir(), 'agent-guides-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const all = {
    'CLAUDE.md': '# Root\n',
    'packages/core/CLAUDE.md': '# Core\n',
    'packages/core/package.json': '{}',
    'examples/starter/AGENTS.md': '# Starter\n',
    'examples/starter/CLAUDE.md': '@AGENTS.md\n',
    ...files,
  }
  for (const [name, text] of Object.entries(all)) {
    if (text === null) continue
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const [name, target] of Object.entries(links)) symlinkSync(target, join(root, name))
  return spawnSync(process.execPath, [command, root], { encoding: 'utf8' })
}

test('passes for one short guide per folder that both names read', (t) => {
  const result = run(t, {})
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /3 agent guides/)
})

test('fails when a package guide grows past its budget, naming the size and the limit', (t) => {
  const result = run(t, { 'packages/core/CLAUDE.md': 'x'.repeat(6001) })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /packages\/core\/CLAUDE\.md is 6001 bytes, over its budget of 6000/)
})

test('counts bytes, not characters', (t) => {
  const result = run(t, { 'packages/core/CLAUDE.md': '→'.repeat(2001) })
  assert.match(result.stderr, /6003 bytes/)
})

test('fails when a package has no guide', (t) => {
  const result = run(t, { 'packages/new/package.json': '{}' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /packages\/new has no CLAUDE\.md/)
})

test('fails when a folder has a CLAUDE.md that other agents cannot read', (t) => {
  const result = run(t, {}, { 'AGENTS.md': 'CLAUDE.md' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /packages\/core\/AGENTS\.md is missing/)
})

test('fails when the two names hold different text', (t) => {
  const result = run(t, { 'packages/core/AGENTS.md': '# Other\n' }, { 'AGENTS.md': 'CLAUDE.md' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /packages\/core\/AGENTS\.md must be a symlink to CLAUDE\.md/)
})

test('fails when a starter keeps its rules in CLAUDE.md, which a symlink would not survive npm', (t) => {
  const result = run(t, { 'examples/starter/CLAUDE.md': '# Starter\n' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /examples\/starter\/CLAUDE\.md must hold only @AGENTS\.md/)
})

test('fails when a guide points at a file or an ADR that does not exist', (t) => {
  const result = run(t, {
    'packages/core/CLAUDE.md': 'Read `docs/gone.md`, ADR-0007 and ADR-0001, 0009.\n',
    'docs/adr/0001-first.md': '# First\n',
  })
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /packages\/core\/CLAUDE\.md names docs\/gone\.md, which does not exist/,
  )
  assert.match(result.stderr, /names ADR-0007, which does not exist/)
  assert.match(result.stderr, /names ADR-0009, which does not exist/)
  assert.doesNotMatch(result.stderr, /ADR-0001/)
})

test('leaves alone a path with a placeholder or a pattern', (t) => {
  const result = run(t, {
    'packages/core/CLAUDE.md': '`packages/<name>/CLAUDE.md` `packages/*` `docs/adr/`\n',
    'docs/adr/0001-first.md': '# First\n',
  })
  assert.equal(result.status, 0, result.stderr)
})
