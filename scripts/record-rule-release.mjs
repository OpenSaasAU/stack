#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { recordRelease, renderRuleHistory } from '../packages/cli/src/rules/history.ts'

const root = path.resolve(fileURLToPath(import.meta.url), '../..')
const historyPath = path.join(root, 'packages/cli/rules/history.json')
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

const { version } = readJson(path.join(root, 'packages/cli/package.json'))
const history = recordRelease(
  readJson(historyPath),
  version,
  readJson(path.join(root, 'docs/adr/rules.json')),
)
writeFileSync(historyPath, renderRuleHistory(history))
console.log(`The rule history ends at ${history.releases.at(-1)}`)
