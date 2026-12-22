import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen } from '@testing-library/react'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { json, relationship, text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { ItemForm } from '../../src/components/ItemForm.js'
import { ItemFormClient } from '../../src/components/ItemFormClient.js'
import { SingletonView } from '../../src/components/SingletonView.js'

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
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }
const MARKER = 'graph-blob-marker'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Graph: list({
      fields: {
        repository: text(),
        nodes: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
      },
      access: { operation: OPEN },
    }),
    Repo: list({
      fields: {
        name: text(),
        payload: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
        commits: relationship({ ref: 'Commit.repo', many: true }),
      },
      access: { operation: OPEN },
    }),
    Commit: list({
      fields: { sha: text(), repo: relationship({ ref: 'Repo.commits' }) },
      access: { operation: OPEN },
    }),
    Article: list({
      ownedBy: 'writer',
      fields: {
        title: text(),
        stage: text({ defaultValue: 'draft', ui: { itemView: { fieldMode: 'read' } } }),
        writer: relationship({ ref: 'Writer', ui: { itemView: { fieldMode: 'read' } } }),
      },
      access: { operation: OPEN },
    }),
    Writer: list({ fields: { name: text() }, access: { operation: OPEN } }),
    Vendor: list({
      fields: {
        name: text(),
        invoices: relationship({ ref: 'Invoice.vendor', many: true }),
        orders: relationship({ ref: 'Order.vendor', many: true }),
      },
      access: { operation: OPEN },
    }),
    Invoice: list({
      fields: { code: text(), vendor: relationship({ ref: 'Vendor.invoices' }) },
      access: { operation: { ...OPEN, query: () => false } },
    }),
    Order: list({
      fields: { code: text(), vendor: relationship({ ref: 'Vendor.orders' }) },
      access: { operation: { ...OPEN, query: () => ({ code: { equals: 'none' } }) } },
    }),
    Settings: list({
      isSingleton: { autoCreate: false },
      fields: {
        siteName: text(),
        secrets: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
      },
      access: { operation: OPEN },
    }),
  },
}

let harness: TestContext
let context: AccessContext
const ids: Record<string, string> = {}

beforeAll(async () => {
  harness = await createTestContext(config, { userId: 'admin' })
  context = harness.context as unknown as AccessContext
  const db = harness.context.db
  ids.graph = String(
    (await db.Graph.create({ data: { repository: 'acme/app', nodes: { marker: MARKER } } }))?.id,
  )
  ids.repo = String(
    (await db.Repo.create({ data: { name: 'acme', payload: { marker: MARKER } } }))?.id,
  )
  await db.Settings.create({ data: { siteName: 'Acme', secrets: { marker: MARKER } } })
}, BOOT)

afterAll(async () => {
  await harness?.close()
})

type ServerElement = React.ReactElement<Record<string, unknown>> & {
  type: (props: Record<string, unknown>) => unknown
}

function isServerElement(node: unknown): node is ServerElement {
  return (
    React.isValidElement(node) &&
    typeof node.type === 'function' &&
    node.type.constructor.name === 'AsyncFunction'
  )
}

async function resolveServer(node: React.ReactNode): Promise<React.ReactNode> {
  if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return node
  if (isServerElement(node)) {
    const output: unknown = await node.type(node.props)
    return React.isValidElement(output) ? resolveServer(output) : node
  }
  const children = node.props.children
  if (children === undefined) return node
  const resolved = await Promise.all(React.Children.toArray(children).map(resolveServer))
  return React.cloneElement(node, undefined, ...resolved)
}

function formClientProps(node: React.ReactNode): Record<string, unknown> | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<Record<string, unknown>>(child)) continue
    if (child.type === ItemFormClient) return child.props
    const found = formClientProps(child.props.children as React.ReactNode)
    if (found) return found
  }
  return undefined
}

async function page(listKey: string, mode: 'create' | 'edit', itemId?: string) {
  const tree = await resolveServer(
    await ItemForm({
      context,
      config,
      listKey,
      mode,
      itemId,
      basePath: '/admin',
      serverAction: harness.context.serverAction,
    }),
  )
  render(<>{tree}</>)
  return formClientProps(tree)
}

describe('a field hidden from the item view', () => {
  it(
    'is left off the edit page and out of what the page sends the browser',
    async () => {
      const props = await page('Graph', 'edit', ids.graph)

      expect(screen.getByLabelText('Repository')).toBeInTheDocument()
      expect(screen.queryByText('Nodes')).not.toBeInTheDocument()
      expect(props?.fields).not.toHaveProperty('nodes')
      expect(props?.initialData).not.toHaveProperty('nodes')
      expect(JSON.stringify(props)).not.toContain(MARKER)
    },
    BOOT,
  )

  it(
    'is left off an edit page laid out with relationship tables',
    async () => {
      const props = await page('Repo', 'edit', ids.repo)

      expect(screen.getByLabelText('Name')).toBeInTheDocument()
      expect(screen.queryByText('Payload')).not.toBeInTheDocument()
      expect(JSON.stringify(props)).not.toContain(MARKER)
    },
    BOOT,
  )

  it(
    'is left off a singleton edit page',
    async () => {
      const tree = await resolveServer(
        await SingletonView({
          context,
          config,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: harness.context.serverAction,
        }),
      )
      render(<>{tree}</>)
      const props = formClientProps(tree)

      expect(screen.getByLabelText('Site Name')).toBeInTheDocument()
      expect(screen.queryByText('Secrets')).not.toBeInTheDocument()
      expect(props?.fields).not.toHaveProperty('secrets')
      expect(JSON.stringify(props)).not.toContain(MARKER)
    },
    BOOT,
  )

  it(
    'still appears on the create form',
    async () => {
      const props = await page('Graph', 'create')

      expect(props?.fields).toHaveProperty('nodes')
    },
    BOOT,
  )

  it(
    'stays readable through context.db',
    async () => {
      const row = await harness.context.db.Graph.where({ id: { equals: ids.graph } }).first()

      expect(row?.nodes).toEqual({ marker: MARKER })
    },
    BOOT,
  )
})

describe('a field shown read-only on the item view', () => {
  async function article() {
    const db = harness.context.db
    const writer = await db.Writer.create({ data: { name: 'Ada' } })
    const created = await harness.context.sudo().db.Article.create({
      data: { title: 'One', writer: { connect: { id: String(writer?.id) } } },
    })
    return String(created?.id)
  }

  it(
    'shows its value with no control on the edit page',
    async () => {
      const props = await page('Article', 'edit', await article())

      expect(props?.fields).toMatchObject({ stage: { readOnly: true }, writer: { readOnly: true } })
      expect(screen.getByRole('textbox', { name: 'Title' })).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: 'Stage' })).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      expect(screen.getByText('Ada')).toBeInTheDocument()
    },
    BOOT,
  )

  it(
    'is left off the create form, which has no value to show',
    async () => {
      const props = await page('Article', 'create')

      expect(Object.keys(props?.fields ?? {})).toEqual(['title'])
    },
    BOOT,
  )
})

describe('the related tables of an item', () => {
  it(
    'leave out a list the session can never query, and keep one it queries through a filter',
    async () => {
      const vendor = await harness.context.db.Vendor.create({ data: { name: 'Acme' } })
      await page('Vendor', 'edit', String(vendor?.id))

      expect(screen.queryByRole('heading', { name: 'Invoices' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument()
    },
    BOOT,
  )
})
