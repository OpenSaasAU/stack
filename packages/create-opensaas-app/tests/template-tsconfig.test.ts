import { describe, it, expect } from 'vitest'
import fs from 'fs-extra'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const examplesDir = path.resolve(here, '../../../examples')

describe.each([
  ['basic', 'starter'],
  ['with-auth', 'starter-auth'],
])('the %s template tsconfig', (_template, example) => {
  const tsconfig = fs.readJSONSync(path.join(examplesDir, example, 'tsconfig.json'))

  it('sets erasableSyntaxOnly', () => {
    expect(tsconfig.compilerOptions.erasableSyntaxOnly).toBe(true)
  })

  it('sets verbatimModuleSyntax', () => {
    expect(tsconfig.compilerOptions.verbatimModuleSyntax).toBe(true)
  })

  it('keeps allowImportingTsExtensions, the one requirement the bundle places on a consumer', () => {
    expect(tsconfig.compilerOptions.allowImportingTsExtensions).toBe(true)
  })
})
