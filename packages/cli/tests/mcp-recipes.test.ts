import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

const bin = path.join(import.meta.dirname, '..', 'bin', 'opensaas.js')

const reply = z.object({ id: z.number(), result: z.unknown() })
const toolList = z.object({ tools: z.array(z.object({ name: z.string() })) })
const toolResult = z.object({
  content: z.array(z.object({ text: z.string() })),
  isError: z.boolean().optional(),
})

let server: ChildProcessWithoutNullStreams
let nextId = 0
const waiting = new Map<number, (result: unknown) => void>()

function request(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
  const id = ++nextId
  const answer = new Promise<unknown>((resolve) => waiting.set(id, resolve))
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  return answer
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const result = toolResult.parse(await request('tools/call', { name, arguments: args }))
  return { text: result.content.map((entry) => entry.text).join('\n'), isError: result.isError }
}

beforeAll(async () => {
  server = spawn(process.execPath, [bin, 'mcp', 'start'])
  createInterface({ input: server.stdout }).on('line', (line) => {
    const { id, result } = reply.parse(JSON.parse(line))
    waiting.get(id)?.(result)
  })
  await request('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'recipes-test', version: '0.0.0' },
  })
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
}, 30_000)

afterAll(() => {
  server.kill()
})

describe('the recipes the MCP server offers', () => {
  it('replace the feature wizard in the tool list', async () => {
    const { tools } = toolList.parse(await request('tools/list'))
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'opensaas_answer_migration',
      'opensaas_feature_docs',
      'opensaas_get_recipe',
      'opensaas_introspect_keystone',
      'opensaas_introspect_prisma',
      'opensaas_list_recipes',
      'opensaas_search_migration_docs',
      'opensaas_start_migration',
      'opensaas_validate_config',
    ])
  })

  it('are listed by id with what each one builds', async () => {
    const { text } = await callTool('opensaas_list_recipes')
    for (const id of ['comments', 'file-upload', 'roles', 'semantic-search', 'tags']) {
      expect(text).toContain(`**${id}**`)
    }
  })

  it('come back whole, with the change to the config and the new files', async () => {
    const { text, isError } = await callTool('opensaas_get_recipe', { id: 'comments' })
    expect(isError).toBeUndefined()
    expect(text).toContain('```diff title="opensaas.config.ts"')
    expect(text).toContain('Comment: list')
  })

  it.each(['no-such-recipe', '../package'])('name the real ids when asked for %s', async (id) => {
    const { text, isError } = await callTool('opensaas_get_recipe', { id })
    expect(isError).toBe(true)
    expect(text).toContain('comments, file-upload, roles, semantic-search, tags')
  })
})
