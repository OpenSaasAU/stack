import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runCheckIn } from './lib/run-check-in.mjs'

const code = `P${2002}`
const check = (allowlist, source) =>
  runCheckIn('check-prisma-error-codes.mjs', {
    'scripts/prisma-error-code-allowlist.txt': allowlist,
    'src/save.ts': source,
  })

test('accepts source with no Prisma error code', () => {
  const { status, output } = check('', 'save()\n')
  assert.equal(status, 0, output)
})

test('refuses a code outside the allowlist, and names the line', () => {
  const { status, output } = check('', `save()\nif (error.code === '${code}') retry()\n`)
  assert.equal(status, 1)
  assert.match(output, /outside the allowlist/)
  assert.ok(output.includes(`2: ${code}`), output)
})

test('accepts as many codes as the allowlist records', () => {
  const { status, output } = check('src/save.ts:1\n', `'${code}'\n`)
  assert.equal(status, 0, output)
})

test('refuses more codes than the allowlist records', () => {
  const { status, output } = check('src/save.ts:1\n', `'${code}'\n'${code}'\n`)
  assert.equal(status, 1)
  assert.match(output, /recorded 1, found 2/)
})

test('refuses an allowlist entry that is now too high', () => {
  const { status, output } = check('src/save.ts:2\n', `'${code}'\n`)
  assert.equal(status, 1)
  assert.match(output, /recorded 2, found 1/)
})

test('refuses an allowlist it cannot read', () => {
  const { status, output } = check('src/save.ts\n', 'save()\n')
  assert.equal(status, 1)
  assert.match(output, /Malformed entries/)
})
