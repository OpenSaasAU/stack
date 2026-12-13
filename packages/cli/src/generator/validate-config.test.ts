import * as fs from 'fs'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StackMCPServer } from '../mcp/server/stack-mcp-server.js'
import { validateProjectConfig } from './validate-config.js'

const validConfig = `
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
export default config({
  db: { provider: 'postgresql' },
  lists: { Post: list({ fields: { title: text() } }) },
})
`

const manyToManyConfig = `
import { config, list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({ fields: { title: text(), tags: relationship({ ref: 'Tag.posts', many: true }) } }),
    Tag: list({ fields: { name: text(), posts: relationship({ ref: 'Post.tags', many: true }) } }),
  },
})
`

describe('validateProjectConfig', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(process.cwd(), '.validate-config-test-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('passes a valid config and writes no files', async () => {
    fs.writeFileSync(path.join(dir, 'opensaas.config.ts'), validConfig)

    const result = await validateProjectConfig(dir)

    expect(result.problems).toEqual([])
    expect(result.ok).toBe(true)
    expect(fs.readdirSync(dir)).toEqual(['opensaas.config.ts'])
  })

  it('returns the refusal generate would give', async () => {
    fs.writeFileSync(path.join(dir, 'opensaas.config.ts'), manyToManyConfig)

    const result = await validateProjectConfig(dir)

    expect(result.ok).toBe(false)
    expect(result.problems.join('\n')).toMatch(/many/i)
  })

  it('reports a missing config', async () => {
    const result = await validateProjectConfig(dir)

    expect(result.ok).toBe(false)
    expect(result.problems[0]).toMatch(/not found/)
  })

  it('honours configPath through the MCP tool and leaves no placeholder text', async () => {
    fs.writeFileSync(path.join(dir, 'custom.config.ts'), validConfig)
    const server = new StackMCPServer()

    const response = await server.validateConfig({
      configPath: path.join(dir, 'custom.config.ts'),
      feature: 'authentication',
    })

    const text = response.content[0].text
    expect(text).toContain('Config validation passed')
    expect(text).not.toMatch(/coming soon/i)
  })
})
