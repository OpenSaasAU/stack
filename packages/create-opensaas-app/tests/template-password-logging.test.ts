import { describe, it, expect } from 'vitest'
import fs from 'fs-extra'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const examplesDir = path.resolve(here, '../../../examples')

const authActions = (example: string): string =>
  path.join(examplesDir, example, 'lib/actions/auth.ts')

const examplesTakingPasswords = fs
  .readdirSync(examplesDir)
  .filter(
    (example) =>
      fs.existsSync(authActions(example)) &&
      /password/i.test(fs.readFileSync(authActions(example), 'utf-8')),
  )

const nextConfigFile = (example: string): string => {
  const file = ['next.config.mjs', 'next.config.js']
    .map((name) => path.join(examplesDir, example, name))
    .find((candidate) => fs.existsSync(candidate))
  if (file === undefined) throw new Error(`${example} has no next.config`)
  return file
}

describe('passwords in the dev terminal', () => {
  it('covers the with-auth template', () => {
    expect(examplesTakingPasswords).toContain('starter-auth')
  })

  it.each(examplesTakingPasswords)(
    '%s stops Next logging the arguments of its server functions',
    async (example) => {
      const { default: nextConfig } = await import(pathToFileURL(nextConfigFile(example)).href)

      expect(nextConfig).toMatchObject({ logging: { serverFunctions: false } })
    },
  )
})
