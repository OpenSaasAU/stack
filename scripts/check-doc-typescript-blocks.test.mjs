import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const command = fileURLToPath(new URL('./check-doc-typescript-blocks.mjs', import.meta.url))

test('fails loudly when TypeScript check flags are unavailable', () => {
  const result = spawnSync(process.execPath, [command, '--self-test'], {
    encoding: 'utf8',
    env: { ...process.env, DOC_CHECK_HIDE_CHECK_FLAGS: '1' },
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /does not expose getCheckFlags/)
})
