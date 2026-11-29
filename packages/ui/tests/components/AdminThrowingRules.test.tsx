// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { OpenSaasConfig, Session } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { ListView } from '../../src/components/ListView.js'
import { RelationshipTable } from '../../src/components/RelationshipTable.js'
import { ItemFormClient } from '../../src/components/ItemFormClient.js'
import { ItemForm } from '../../src/components/ItemForm.js'
import { untypedRule } from '../untyped-rule.js'

vi.mock('next/navigation.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation.js')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('next/link.js', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const BOOT = 120_000

type RuleArgs = { session: Session | null }

const throwsForLow = untypedRule(({ session }: RuleArgs) => {
  if (session?.role === 'low') throw new Error('boom')
  return true
})

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Article: {
      fields: {
        title: text(),
        secret: text({ access: { read: throwsForLow } }),
        comments: relationship({ ref: 'Comment.article', many: true }),
      },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
    Comment: {
      fields: { body: text(), article: relationship({ ref: 'Article.comments' }) },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
    Owner: {
      fields: { name: text(), ghosts: relationship({ ref: 'Ghost.owner', many: true }) },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
    Ghost: {
      fields: {
        name: text(),
        owner: relationship({ ref: 'Owner.ghosts' }),
        notes: relationship({ ref: 'Note.ghost', many: true }),
      },
      access: { operation: { query: throwsForLow, create: () => true, update: () => true } },
    },
    Note: {
      fields: { body: text(), ghost: relationship({ ref: 'Ghost.notes' }) },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
  },
}

let database: TestDatabase
let articleId: string
let noteId: string
let ownerId: string

beforeAll(async () => {
  database = await createTestDatabase(config)
  const sudo = database.context(null).sudo()
  const article = await sudo.db.Article.create({ data: { title: 'An article', secret: 'hush' } })
  articleId = String(article?.id)
  await sudo.db.Comment.create({
    data: { body: 'A comment', article: { connect: { id: articleId } } },
  })
  const owner = await sudo.db.Owner.create({ data: { name: 'An owner' } })
  ownerId = String(owner?.id)
  const ghost = await sudo.db.Ghost.create({
    data: { name: 'A ghost', owner: { connect: { id: ownerId } } },
  })
  const note = await sudo.db.Note.create({
    data: { body: 'A note', ghost: { connect: { id: String(ghost?.id) } } },
  })
  noteId = String(note?.id)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

const low: Session = { role: 'low' }

function listView(listKey: string) {
  return ListView({ context: database.context(low), config, listKey, basePath: '/admin' })
}

async function collect(
  node: React.ReactNode,
  found: Array<Record<string, unknown>> = [],
): Promise<Array<Record<string, unknown>>> {
  if (!React.isValidElement<Record<string, unknown>>(node)) return found
  if (node.type === ItemFormClient) {
    found.push(node.props)
    return found
  }
  if (node.type === RelationshipTable) return found
  if (typeof node.type === 'function') {
    const render = node.type as (props: unknown) => React.ReactNode | Promise<React.ReactNode>
    await collect(await render(node.props), found)
    return found
  }
  for (const child of React.Children.toArray(node.props.children as React.ReactNode)) {
    await collect(child, found)
  }
  return found
}

function itemForm(listKey: string, itemId: string) {
  return ItemForm({
    context: database.context(low),
    config,
    listKey,
    mode: 'edit',
    itemId,
    basePath: '/admin',
    serverAction: async () => ({}),
  })
}

describe('a field read rule that throws for the session', () => {
  it(
    'renders the Article list without the field',
    async () => {
      const html = renderToStaticMarkup(await listView('Article'))
      expect(html).not.toContain('could not be loaded')
      expect(html).toContain('An article')
      expect(html).not.toContain('hush')
    },
    BOOT,
  )

  it(
    'renders the Comment list that includes the Article',
    async () => {
      const html = renderToStaticMarkup(await listView('Comment'))
      expect(html).not.toContain('could not be loaded')
      expect(html).toContain('A comment')
    },
    BOOT,
  )

  it(
    'renders the Article item form',
    async () => {
      const [form] = await collect(await itemForm('Article', articleId))
      expect(form).toBeDefined()
      expect(JSON.stringify(form.initialData)).toContain('An article')
      expect(JSON.stringify(form.initialData)).not.toContain('hush')
    },
    BOOT,
  )
})

describe('a related list whose query rule throws for the session', () => {
  it(
    'renders the Owner item page with its to-many table unavailable',
    async () => {
      const [form] = await collect(await itemForm('Owner', ownerId))
      expect(form).toBeDefined()
      expect(JSON.stringify(form.initialData)).toContain('An owner')
    },
    BOOT,
  )

  it(
    'renders the Note list with the relationship unavailable',
    async () => {
      const html = renderToStaticMarkup(await listView('Note'))
      expect(html).not.toContain('could not be loaded')
      expect(html).toContain('A note')
    },
    BOOT,
  )

  it(
    'renders the Note item form',
    async () => {
      const html = renderToStaticMarkup(await itemForm('Note', noteId))
      expect(html).not.toContain('not found')
      expect(html).toContain('A note')
    },
    BOOT,
  )
})
