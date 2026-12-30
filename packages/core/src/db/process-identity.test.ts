import { spawn } from 'node:child_process'
import { chmodSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  describeSelf,
  identifiesLiveProcess,
  isProcessAlive,
  processStartTime,
} from './process-identity.js'

const UNUSED_PID = 2 ** 30

describe('isProcessAlive', () => {
  test('is true for this process', () => {
    expect(isProcessAlive(process.pid)).toBe(true)
  })

  test('is true for a process another user owns', () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error('kill EPERM'), { code: 'EPERM' })
    })
    try {
      expect(isProcessAlive(process.pid)).toBe(true)
    } finally {
      kill.mockRestore()
    }
  })

  test('is false for a pid nothing runs', () => {
    expect(isProcessAlive(UNUSED_PID)).toBe(false)
  })
})

describe('processStartTime', () => {
  test('reports a plausible start time for this process on a supported platform', () => {
    const observed = processStartTime(process.pid)
    if (process.platform !== 'linux' && process.platform !== 'darwin') {
      expect(observed).toBeUndefined()
      return
    }

    if (observed === undefined) throw new Error('expected a start time on this platform')
    expect(observed).toBeLessThanOrEqual(Date.now())
    expect(observed).toBeGreaterThan(Date.now() - 24 * 60 * 60 * 1000)
  })

  test('is undefined for a pid nothing runs', () => {
    expect(processStartTime(UNUSED_PID)).toBeUndefined()
  })
})

describe.skipIf(process.platform === 'win32')('reading another program', () => {
  let directory: string

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'opensaas-process-identity-'))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    rmSync(directory, { recursive: true, force: true })
  })

  test.skipIf(process.platform !== 'linux')(
    'finds the start time of a program whose name holds a bracket and a space',
    async () => {
      const program = path.join(directory, 'a) b c')
      copyFileSync('/bin/sleep', program)
      chmodSync(program, 0o755)
      const before = Date.now()
      const child = spawn(program, ['30'], { argv0: 'sleep', stdio: 'ignore' })
      try {
        await new Promise((resolve, reject) => {
          child.once('spawn', resolve)
          child.once('error', reject)
        })
        if (child.pid === undefined) throw new Error('the program did not start')

        const observed = processStartTime(child.pid)
        if (observed === undefined) throw new Error('expected a start time for the program')
        expect(Math.abs(observed - before)).toBeLessThan(5_000)
      } finally {
        child.kill()
      }
    },
  )

  test('asks ps for an English date on macOS, whatever language the terminal uses', () => {
    const ps = path.join(directory, 'ps')
    writeFileSync(
      ps,
      [
        '#!/bin/sh',
        'if [ "$LC_ALL" = C ]; then echo "Tue Dec 30 10:00:00 2025"',
        'else echo "mar. 30 déc. 10:00:00 2025"; fi',
      ].join('\n'),
    )
    chmodSync(ps, 0o755)
    vi.stubEnv('PATH', `${directory}${path.delimiter}${process.env.PATH ?? ''}`)
    vi.stubEnv('LC_ALL', 'fr_FR.UTF-8')
    vi.stubEnv('LANG', 'fr_FR.UTF-8')
    vi.stubGlobal(
      'process',
      new Proxy(process, {
        get: (target, key) => (key === 'platform' ? 'darwin' : Reflect.get(target, key)),
      }),
    )

    expect(processStartTime(process.pid)).toBe(new Date('Tue Dec 30 10:00:00 2025').getTime())
  })
})

describe('describeSelf', () => {
  test('names this process', () => {
    expect(describeSelf().pid).toBe(process.pid)
  })
})

describe('identifiesLiveProcess', () => {
  test('is true for this process, freshly described', () => {
    expect(identifiesLiveProcess(describeSelf())).toBe(true)
  })

  test('is false once the pid is dead, whatever startedAt says', () => {
    expect(identifiesLiveProcess({ pid: UNUSED_PID })).toBe(false)
    expect(identifiesLiveProcess({ pid: UNUSED_PID, startedAt: Date.now() })).toBe(false)
  })

  test('falls back to bare liveness when startedAt was never recorded', () => {
    expect(identifiesLiveProcess({ pid: process.pid })).toBe(true)
  })

  test('rejects a live pid whose recorded start time does not match', () => {
    const observed = processStartTime(process.pid)
    if (observed === undefined) return

    expect(identifiesLiveProcess({ pid: process.pid, startedAt: observed - 60 * 60 * 1000 })).toBe(
      false,
    )
  })

  test('accepts a live pid whose recorded start time matches within tolerance', () => {
    const observed = processStartTime(process.pid)
    if (observed === undefined) return

    expect(identifiesLiveProcess({ pid: process.pid, startedAt: observed })).toBe(true)
  })
})
