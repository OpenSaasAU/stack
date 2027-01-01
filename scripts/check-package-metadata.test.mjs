import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runCheckIn } from './lib/run-check-in.mjs'

const complete = {
  name: '@example/complete',
  license: 'MIT',
  repository: 'example/complete',
  engines: { node: '>=22' },
  files: ['dist', '!dist/**/*.map', 'CHANGELOG.md'],
}

const check = (manifest) =>
  runCheckIn('check-package-metadata.mjs', {
    'packages/one/package.json': JSON.stringify(manifest),
  })

test('accepts a published package that declares everything', () => {
  const { status, output } = check(complete)
  assert.equal(status, 0, output)
})

for (const key of ['license', 'repository', 'engines']) {
  test(`refuses a published package with no ${key}`, () => {
    const { status, output } = check({ ...complete, [key]: undefined })
    assert.equal(status, 1)
    assert.ok(output.includes(`@example/complete: no "${key}" field`), output)
  })
}

for (const entry of ['CHANGELOG.md', '!dist/**/*.map']) {
  test(`refuses a published package whose files leave out ${entry}`, () => {
    const files = complete.files.filter((file) => file !== entry)
    const { status, output } = check({ ...complete, files })
    assert.equal(status, 1)
    assert.ok(output.includes(`"files" does not list "${entry}"`), output)
  })
}

test('ignores a private package', () => {
  const { status, output } = check({ name: 'private', private: true })
  assert.equal(status, 0, output)
})
