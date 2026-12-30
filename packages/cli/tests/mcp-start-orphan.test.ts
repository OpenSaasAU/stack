import { describe, it, expect, afterEach } from 'vitest'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'opensaas.js')

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function waitDead(pid: number, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (!alive(pid)) return true
    await new Promise((r) => setTimeout(r, 100))
  }
  return !alive(pid)
}

function childPids(parent: number): Promise<number[]> {
  return new Promise((resolve) => {
    const ps = spawn('pgrep', ['-P', String(parent)])
    let out = ''
    ps.stdout.on('data', (d) => (out += d))
    ps.on('close', () => resolve(out.split('\n').filter(Boolean).map(Number)))
  })
}

const cleanup: Array<() => void> = []

afterEach(() => {
  for (const fn of cleanup.splice(0)) fn()
})

async function startAndFindChild() {
  const parent = spawn(process.execPath, [bin, 'mcp', 'start'], { stdio: ['pipe', 'pipe', 'pipe'] })
  let pids: number[] = []
  cleanup.push(() => {
    parent.kill('SIGKILL')
    for (const pid of pids) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {}
    }
  })
  for (let i = 0; i < 100 && pids.length === 0; i++) {
    await new Promise((r) => setTimeout(r, 100))
    pids = await childPids(parent.pid!)
  }
  expect(pids.length).toBeGreaterThan(0)
  return { parent, child: pids[0] }
}

describe('opensaas mcp start', () => {
  it('writes nothing but protocol messages to stdout', async () => {
    const { parent } = await startAndFindChild()
    let stdout = ''
    let stderr = ''
    parent.stdout!.on('data', (chunk) => (stdout += chunk))
    parent.stderr!.on('data', (chunk) => (stderr += chunk))

    parent.stdin!.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'test', version: '0.0.0' },
        },
      })}\n`,
    )
    for (let i = 0; i < 100 && !stdout.includes('"id":1'); i++) {
      await new Promise((r) => setTimeout(r, 100))
    }

    const lines = stdout.split('\n').filter((line) => line.length > 0)
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' })
    expect(stderr).toContain('Starting OpenSaaS Stack MCP server')
  }, 30000)

  it('leaves no server process after SIGTERM to the parent', async () => {
    const { parent, child } = await startAndFindChild()
    parent.kill('SIGTERM')
    expect(await waitDead(child, 10000)).toBe(true)
  }, 30000)

  it('leaves no server process after stdin closes', async () => {
    const { parent, child } = await startAndFindChild()
    parent.stdin!.end()
    expect(await waitDead(child, 10000)).toBe(true)
  }, 30000)
})
