import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  assertNoHeldChange,
  clearHeldChange,
  HeldSchemaChangeError,
  writeHeldChange,
} from './held-change.js'

let project: string

beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'held-change-'))
})

afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(project, { recursive: true, force: true })
})

describe('a held-back schema change', () => {
  it('stops the app with the message of the loop holding it, until it is cleared', () => {
    writeHeldChange(project, 'run this command')
    expect(() => assertNoHeldChange(project)).toThrow(HeldSchemaChangeError)
    expect(() => assertNoHeldChange(project)).toThrow('run this command')

    clearHeldChange(project)
    expect(() => assertNoHeldChange(project)).not.toThrow()
  })

  it('is ignored in production', () => {
    writeHeldChange(project, 'run this command')
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => assertNoHeldChange(project)).not.toThrow()
  })

  it('is ignored when the loop that held it is gone', () => {
    fs.mkdirSync(path.join(project, '.opensaas'))
    fs.writeFileSync(
      path.join(project, '.opensaas', 'held-change.json'),
      JSON.stringify({ pid: 2 ** 30, message: 'left over' }),
    )
    expect(() => assertNoHeldChange(project)).not.toThrow()
  })
})
