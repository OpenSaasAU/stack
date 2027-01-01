import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runCheckIn } from './lib/run-check-in.mjs'

const check = (files) => runCheckIn('check-adr-duplicates.mjs', files)

test('accepts one file for each ADR number', () => {
  const { status, output } = check({
    'docs/adr/0001-first.md': '',
    'docs/adr/0002-second.md': '',
    'docs/adr/rule-coverage.md': '',
  })
  assert.equal(status, 0, output)
  assert.match(output, /2 numbers checked/)
})

test('refuses two files with the same number, and names both', () => {
  const { status, output } = check({
    'docs/adr/0001-first.md': '',
    'docs/adr/0001-also-first.md': '',
  })
  assert.equal(status, 1)
  assert.match(output, /0001-first\.md/)
  assert.match(output, /0001-also-first\.md/)
})

test('fails when the ADR folder is missing', () => {
  const { status, output } = check({ 'README.md': '' })
  assert.notEqual(status, 0)
  assert.match(output, /ENOENT/)
})
