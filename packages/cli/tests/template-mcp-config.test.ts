import { spawn } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { createInterface } from 'readline'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

const examples = fileURLToPath(new URL('../../../examples', import.meta.url))

const mcpConfigSchema = z.object({
  mcpServers: z.object({
    'opensaas-stack': z.object({ command: z.string(), args: z.array(z.string()) }),
  }),
})

const initializedSchema = z.object({
  result: z.object({ serverInfo: z.object({ name: z.string() }) }),
})

async function serverNameFor(project: string): Promise<string> {
  const config = mcpConfigSchema.parse(
    JSON.parse(fs.readFileSync(path.join(project, '.mcp.json'), 'utf-8')),
  )
  const { command, args } = config.mcpServers['opensaas-stack']
  const server = spawn(command, args, { cwd: project, stdio: ['pipe', 'pipe', 'ignore'] })
  try {
    server.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'template-test', version: '0.0.0' },
        },
      })}\n`,
    )
    for await (const line of createInterface({ input: server.stdout })) {
      return initializedSchema.parse(JSON.parse(line)).result.serverInfo.name
    }
    throw new Error('The MCP server exited without answering')
  } finally {
    server.kill()
  }
}

describe.each(['starter', 'starter-auth'])('the %s template', (template) => {
  const project = path.join(examples, template)

  it('registers the MCP server where Claude Code looks, from the CLI the project installs', async () => {
    expect(await serverNameFor(project)).toBe('opensaas-stack-mcp')
  }, 30_000)
})
