import { spawn, type ChildProcess } from 'node:child_process'
import * as path from 'node:path'
import { createInterface } from 'node:readline'
import { test, expect, type Page } from '@playwright/test'
import * as z from 'zod'

type ProcedureCall = (
  baseUrl: string,
  name: string,
  input: Record<string, string>,
) => Promise<{ success: boolean; data?: unknown; error?: { code: string; reason?: string } }>

declare global {
  interface Window {
    callProcedure?: ProcedureCall
  }
}

const origins = z.object({
  listedPage: z.string(),
  unlistedPage: z.string(),
  corsHost: z.string(),
  plainHost: z.string(),
})

const hostState = z.object({
  ran: z.array(z.string()),
  exchanges: z.array(
    z.object({
      method: z.string(),
      origin: z.string().nullable(),
      status: z.number(),
      allowOrigin: z.string().nullable(),
    }),
  ),
  notes: z.array(z.object({ body: z.string(), authorId: z.string() })),
})

test.describe('a procedure host with cors: true, called by the typed client from another origin', () => {
  let host: ChildProcess | undefined
  let urls: z.infer<typeof origins>

  test.beforeAll(async () => {
    const child = spawn(process.execPath, [path.join('e2e', 'procedure-cors', 'host.mjs')], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    host = child
    if (child.stdout === null) throw new Error('the host has no stdout')
    const lines = createInterface({ input: child.stdout })
    const [line] = await Promise.race([
      new Promise<[string]>((resolve) => lines.once('line', (first) => resolve([first]))),
      new Promise<never>((_, reject) =>
        child.once('exit', (code) => reject(new Error(`the host exited with ${code}`))),
      ),
    ])
    urls = origins.parse(JSON.parse(line))
  })

  test.afterAll(async () => {
    if (host === undefined || host.exitCode !== null) return
    const exited = new Promise((resolve) => host?.once('exit', resolve))
    host.kill('SIGTERM')
    await exited
  })

  test.beforeEach(async ({ context }) => {
    await takeState()
    await context.addCookies([{ name: 'session', value: 'ada', domain: '127.0.0.1', path: '/' }])
  })

  async function takeState(): Promise<z.infer<typeof hostState>> {
    const response = await fetch(`${urls.corsHost}/__state`)
    return hostState.parse(await response.json())
  }

  async function callFrom(
    page: Page,
    pageOrigin: string,
    hostOrigin: string,
    name: string,
    input: Record<string, string>,
  ) {
    await page.goto(pageOrigin)
    await page.waitForFunction(() => window.callProcedure !== undefined)
    return page.evaluate(
      ([baseUrl, procedureName, procedureInput]) => {
        const call = window.callProcedure
        if (call === undefined) throw new Error('the client did not load')
        return call(baseUrl, procedureName, procedureInput)
      },
      [`${hostOrigin}/api/procedures`, name, input] as const,
    )
  }

  test('a listed origin calls procedures with the session cookie', async ({ page }) => {
    expect(new URL(urls.listedPage).origin).not.toBe(new URL(urls.corsHost).origin)

    expect(await callFrom(page, urls.listedPage, urls.corsHost, 'whoAmI', {})).toEqual({
      success: true,
      data: { userId: 'ada' },
    })
    const written = await callFrom(page, urls.listedPage, urls.corsHost, 'addNote', {
      body: 'hello',
    })
    expect(written.success).toBe(true)

    const state = await takeState()
    expect(state.ran).toEqual(['whoAmI', 'addNote'])
    expect(state.notes).toEqual([{ body: 'hello', authorId: 'ada' }])
    expect(state.exchanges).toContainEqual({
      method: 'OPTIONS',
      origin: urls.listedPage,
      status: 204,
      allowOrigin: urls.listedPage,
    })
    expect(state.exchanges).toContainEqual({
      method: 'POST',
      origin: urls.listedPage,
      status: 200,
      allowOrigin: urls.listedPage,
    })
  })

  test('an unlisted origin gets no CORS headers and the call never runs', async ({ page }) => {
    const result = await callFrom(page, urls.unlistedPage, urls.corsHost, 'whoAmI', {})
    expect(result).toMatchObject({
      success: false,
      error: { code: 'transport', reason: 'network' },
    })

    const state = await takeState()
    expect(state.ran).toEqual([])
    expect(state.exchanges.length).toBeGreaterThan(0)
    for (const exchange of state.exchanges) {
      expect(exchange).toEqual({
        method: 'OPTIONS',
        origin: urls.unlistedPage,
        status: 405,
        allowOrigin: null,
      })
    }
  })

  test('without cors: true a listed origin is still blocked, as before', async ({ page }) => {
    const result = await callFrom(page, urls.listedPage, urls.plainHost, 'whoAmI', {})
    expect(result).toMatchObject({
      success: false,
      error: { code: 'transport', reason: 'network' },
    })

    const state = await takeState()
    expect(state.ran).toEqual([])
    expect(state.notes).toEqual([])
  })
})
