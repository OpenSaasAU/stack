import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createMcpHandlers } from './handler.js'

const BOOT = 120_000

const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  mcp: { enabled: true, basePath: '/api/mcp' },
  lists: {
    Idea: {
      fields: { title: text(), projects: relationship({ ref: 'IdeaProject.idea', many: true }) },
      access: { operation: open },
    },
    Project: {
      fields: { name: text(), ideas: relationship({ ref: 'IdeaProject.project', many: true }) },
      access: { operation: open },
    },
    Owner: {
      fields: { name: text() },
      access: { operation: open },
    },
    IdeaProject: {
      fields: {
        idea: relationship({ ref: 'Idea.projects' }),
        project: relationship({ ref: 'Project.ideas' }),
        owner: relationship({ ref: 'Owner', access: { read: () => false } }),
      },
      access: { operation: open },
      db: { indexes: [{ fields: ['idea', 'project'], unique: true }] },
    },
  },
}

type ToolResult = { isError?: boolean; content: Array<{ text: string }> }

describe('a junction one level down over MCP', () => {
  let database: TestDatabase
  let ideaId = ''
  let projectId = ''

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    const db = database.context({ userId: 'u1' }).sudo().db
    const idea = await db.Idea.create({ data: { title: 'Factory' } })
    const project = await db.Project.create({ data: { name: 'Stack' } })
    const owner = await db.Owner.create({ data: { name: 'Josh' } })
    ideaId = String(idea?.id)
    projectId = String(project?.id)
    await db.IdeaProject.create({
      data: {
        idea: { connect: { id: ideaId } },
        project: { connect: { id: projectId } },
        owner: { connect: { id: String(owner?.id) } },
      },
    })
  })

  async function query(fields: object): Promise<ToolResult> {
    const { POST } = createMcpHandlers({
      config,
      getSession: async () => ({ userId: 'u1', clientId: 'client-1', scopes: ['read'] }),
      getContext: async (session) => database.context(session ?? null),
    })
    const response = await POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'list_idea_query', arguments: { fields } },
        }),
      }),
    )
    const body: { result: ToolResult } = JSON.parse(await response.text())
    return body.result
  }

  test(
    'returns the far side of each link by its foreign key',
    async () => {
      const result = await query({ title: true, projects: { fields: { projectId: true } } })
      expect(result.isError).not.toBe(true)
      const payload: { items: Array<{ projects: Array<{ projectId: string }> }> } = JSON.parse(
        result.content[0].text,
      )
      expect(payload.items[0].projects.map((link) => link.projectId)).toEqual([projectId])
    },
    BOOT,
  )

  test(
    'keeps a foreign key out when its relationship field denies the session',
    async () => {
      const result = await query({ projects: { fields: { ownerId: true } } })
      expect(result.isError).toBe(true)
      expect(result.content[0].text).toContain('ownerId')
    },
    BOOT,
  )

  test(
    'still refuses the relation itself two levels deep',
    async () => {
      const result = await query({ projects: { fields: { project: true } } })
      expect(result.isError).toBe(true)
    },
    BOOT,
  )
})
