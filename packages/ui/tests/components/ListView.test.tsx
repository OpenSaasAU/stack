// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  engineContextOf,
  type AccessContext,
  type OpenSaasConfig,
  type Session,
} from '@opensaas/stack-core'
import {
  checkbox,
  json,
  password,
  relationship,
  text,
  timestamp,
  virtual,
} from '@opensaas/stack-core/fields'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { RELATIONSHIP_OPTIONS_MAX_TAKE } from '@opensaas/stack-core/internal'
import { notFound, redirect } from 'next/navigation.js'
import { ListView } from '../../src/components/ListView.js'
import { ListViewClient, type ListViewClientProps } from '../../src/components/ListViewClient.js'
import { untypedRule } from '../untyped-rule.js'

vi.mock('next/navigation.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation.js')>()),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/admin/fragile',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@opensaas/stack-core/internal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@opensaas/stack-core/internal')>()),
  RELATIONSHIP_OPTIONS_MAX_TAKE: 2,
}))

vi.mock('next/link.js', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const BOOT = 120_000
const INTERNAL_FAILURE = 'relation "internal_table" does not exist'
let readsFail = false
let controlFlow: () => void = () => undefined
let countedReadRules = 0

const returnsNull = untypedRule(() => null)

const returnsUndefined = untypedRule(() => undefined)

function titlesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row: unknown) =>
    typeof row === 'object' && row !== null && 'title' in row ? [String(row.title)] : [],
  )
}

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        name: text({ validation: { isRequired: true } }),
        billingAddress: text({ access: { read: () => false } }),
        fullName: virtual({
          type: 'string',
          hooks: { resolveOutput: ({ item }) => String(item.name ?? '') },
        }),
        posts: relationship({ ref: 'Post.author', many: true }),
        drafts: relationship({
          ref: 'Draft.owner',
          many: true,
          ui: { listView: { defaultColumn: false } },
        }),
        draftTitles: virtual({
          type: 'string',
          needs: ['drafts'],
          hooks: { resolveOutput: ({ item }) => titlesOf(item.drafts).sort().join(',') },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Draft: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        owner: relationship({ ref: 'User.drafts' }),
      },
      access: { operation: { query: () => true } },
    },
    Editor: {
      fields: {
        name: text(),
        email: text(),
        posts: relationship({ ref: 'Post.editor', many: true }),
      },
      ui: { labelField: 'email' },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
        editor: relationship({ ref: 'Editor.posts' }),
        vault: relationship({ ref: 'Vault.posts' }),
      },
      access: {
        operation: {
          query: ({ session }) =>
            typeof session?.userId === 'string' ? true : { published: { equals: true } },
        },
      },
    },
    Vault: {
      fields: {
        note: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.vault', many: true }),
      },
    },
    Shelf: {
      fields: {
        name: text(),
        crates: relationship({ ref: 'Crate.shelf', many: true }),
      },
      access: { operation: { query: () => true } },
    },
    Crate: {
      fields: { name: text(), shelf: relationship({ ref: 'Shelf.crates' }) },
    },
    Bin: {
      fields: {
        name: text(),
        boxes: relationship({ ref: 'Box.bin', many: true }),
        notices: relationship({ ref: 'Notice.bin', many: true }),
      },
      access: { operation: { query: () => true } },
    },
    Box: {
      fields: {
        name: text(),
        bin: relationship({
          ref: 'Bin.boxes',
          access: {
            read: () => {
              throw new Error('box rule failed')
            },
          },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Notice: {
      fields: { body: text(), bin: relationship({ ref: 'Bin.notices' }) },
      access: { operation: { query: () => true } },
      isSingleton: true,
    },
    Gadget: {
      fields: {
        name: text({ validation: { isRequired: true } }),
        active: checkbox({ defaultValue: false }),
        meta: json(),
        secret: password(),
      },
      db: { timestamps: false },
      access: { operation: { query: () => true } },
    },
    Gated: {
      fields: {
        title: text({
          access: {
            read: ({ session }) => {
              if (session === null) throw new TypeError('no session to read')
              return true
            },
          },
        }),
      },
      access: { operation: { query: ({ session }) => session !== null } },
    },
    Controlled: {
      fields: { title: text() },
      access: {
        operation: {
          query: () => {
            controlFlow()
            return true
          },
        },
      },
    },
    Inbox: {
      fields: { body: text() },
      access: { operation: { query: () => false, create: () => true } },
    },
    Redirecting: {
      fields: {
        title: text({
          access: {
            read: () => {
              controlFlow()
              return true
            },
          },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Ledger: {
      fields: {
        name: text(),
        secret: text({ access: { read: () => false } }),
        ownNote: text({ access: { read: ({ item }) => item.name === 'Mine' } }),
        audit: text({ access: { read: ({ session }) => session?.role === 'admin' } }),
      },
      access: { operation: { query: () => true } },
    },
    Dossier: {
      fields: {
        title: text(),
        codename: text({ access: { read: () => false } }),
        handlerAgent: relationship({ ref: 'Operative', access: { read: () => false } }),
        ownMemo: text({ access: { read: ({ item }) => item.title === 'Mine' } }),
      },
      access: { operation: { query: () => true } },
      ui: { labelField: 'codename', avatar: true },
    },
    Operative: {
      fields: { name: text() },
      access: { operation: { query: () => true } },
    },
    Brittle: {
      fields: {
        name: text(),
        meta: json({
          access: {
            read: () => {
              throw new Error('rule boom')
            },
          },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Sealed: {
      fields: {
        secret: text({ access: { read: () => false } }),
        hidden: text({ ui: { listView: { defaultColumn: false } } }),
      },
      access: { operation: { query: () => true } },
    },
    Catalog: {
      fields: {
        name: text(),
        sku: text({ isFilterable: false }),
        cost: text({ access: { read: () => false } }),
        ownLabel: text({ access: { read: ({ item }) => item.name === 'Mine' } }),
        counted: text({
          access: {
            read: () => {
              countedReadRules += 1
              return true
            },
          },
        }),
      },
      db: { timestamps: false },
      access: { operation: { query: () => true } },
      ui: {
        listView: {
          presets: [
            {
              key: 'cheap',
              label: 'Cheap',
              search: 'cost:5 name:Mine',
              sort: { field: 'ownLabel', direction: 'asc' },
            },
            { key: 'own', label: 'Own', search: 'ownLabel:Mine sku:A1 name:Mine' },
          ],
        },
      },
    },
    Hub: {
      fields: {
        name: text(),
        nulls: relationship({ ref: 'NullSpoke.hub', many: true }),
        undefs: relationship({ ref: 'UndefSpoke.hub', many: true }),
      },
      access: { operation: { query: () => true } },
    },
    NullSpoke: {
      fields: { name: text(), hub: relationship({ ref: 'Hub.nulls' }) },
      access: { operation: { query: returnsNull } },
    },
    UndefSpoke: {
      fields: { name: text(), hub: relationship({ ref: 'Hub.undefs' }) },
      access: { operation: { query: returnsUndefined } },
    },
    Pin: {
      fields: {
        name: text(),
        nullSpoke: relationship({ ref: 'NullSpoke' }),
        undefSpoke: relationship({ ref: 'UndefSpoke' }),
      },
      access: { operation: { query: () => true } },
    },
    Fragile: {
      fields: {
        name: text({
          hooks: {
            resolveOutput: ({ value }) => {
              if (readsFail) throw new Error(INTERNAL_FAILURE)
              return value
            },
          },
        }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

let database: TestDatabase
let ada: Session = {}
let vaultId = ''

function findListViewClientProps(tree: React.ReactElement): ListViewClientProps {
  const outer = tree as React.ReactElement<{ children: React.ReactNode }>
  const children = React.Children.toArray(outer.props.children)
  const client = children.find(
    (child): child is React.ReactElement<ListViewClientProps> =>
      React.isValidElement(child) && child.type === ListViewClient,
  )
  if (!client) throw new Error('ListViewClient not found in ListView output')
  return client.props
}

function contextAt(session: Session | null): AccessContext {
  return database.context(session) as unknown as AccessContext
}

async function render(
  session: Session | null,
  props: Omit<Parameters<typeof ListView>[0], 'context' | 'config' | 'basePath'>,
): Promise<ListViewClientProps> {
  return findListViewClientProps(
    await ListView({ context: contextAt(session), config, basePath: '/admin', ...props }),
  )
}

async function renderHtml(
  session: Session | null,
  listKey: string,
  props: Omit<Parameters<typeof ListView>[0], 'context' | 'config' | 'basePath' | 'listKey'> = {},
): Promise<string> {
  return renderToStaticMarkup(
    await ListView({ context: contextAt(session), config, basePath: '/admin', listKey, ...props }),
  )
}

async function create(
  listKey: string,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const created = await database.context(null).sudo().db[listKey].create({ data })
  if (!created) throw new Error(`seeding ${listKey} was denied`)
  return created
}

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  const author = await create('User', { name: 'Ada', billingAddress: '12 Analytical Way' })
  ada = { userId: author.id }
  await create('User', { name: 'Grace' })
  const editor = await create('Editor', { name: 'Editor', email: 'editor@example.com' })
  const vault = await create('Vault', { note: 'sealed' })
  vaultId = String(vault.id)
  await create('Post', {
    title: 'On Engines',
    published: true,
    author: { connect: { id: author.id } },
    editor: { connect: { id: editor.id } },
    vault: { connect: { id: vault.id } },
  })
  await create('Post', {
    title: 'On Looms',
    published: true,
    author: { connect: { id: author.id } },
  })
  await create('Post', { title: 'Unfinished', published: false })
  await create('Draft', { title: 'Notes', owner: { connect: { id: author.id } } })
  await create('Draft', { title: 'Sketches', owner: { connect: { id: author.id } } })
  await create('Ledger', { name: 'Mine', secret: 's1', ownNote: 'n1', audit: 'a1' })
  await create('Ledger', { name: 'Theirs', secret: 's2', ownNote: 'n2', audit: 'a2' })
  const operative = await create('Operative', { name: 'Smiley' })
  await create('Dossier', {
    title: 'Mine',
    codename: 'Karla',
    ownMemo: 'm1',
    handlerAgent: { connect: { id: operative.id } },
  })
  await create('Dossier', { title: 'Theirs', codename: 'Gerald', ownMemo: 'm2' })
  await create('Gadget', { name: 'Anvil', active: true, meta: { a: 1 }, secret: 'hunter2hunter2' })
  await create('Gadget', {
    name: 'Bellows',
    active: false,
    meta: { a: 2 },
    secret: 'hunter3hunter3',
  })
})

describe('ListView relationship label resolution (shared label seam)', () => {
  it(
    'resolves a to-one relationship to { id, label }, defaulting to "name"',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'title:Engines' })
      expect(props.items[0].author).toEqual({ id: String(ada.userId), label: 'Ada' })
    },
    BOOT,
  )

  it(
    'honours a configured ui.labelField on the related list',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'title:Engines' })
      expect(props.items[0].editor).toMatchObject({ label: 'editor@example.com' })
    },
    BOOT,
  )

  it(
    'resolves an absent to-one relationship to null, preserving the dash rendered downstream',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'title:Looms' })
      expect(props.items[0].editor).toBeNull()
    },
    BOOT,
  )

  it(
    'resolves a to-many relationship to its access-visible count, through the native reducer',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      const byName = Object.fromEntries(props.items.map((item) => [item.name, item]))
      expect(byName.Ada.posts).toBe(2)
      expect(byName.Grace.posts).toBe(0)
      expect(byName.Ada._count).toBeUndefined()
    },
    BOOT,
  )

  it(
    'leaves a to-many the view does not display unreduced, so a computed field over it still sees its rows',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      const byName = Object.fromEntries(props.items.map((item) => [item.name, item]))
      expect(byName.Ada.draftTitles).toBe('Notes,Sketches')
      expect(byName.Grace.draftTitles).toBe('')
      expect(byName.Ada.drafts).toBeUndefined()
    },
    BOOT,
  )
})

describe('ListView total (aggregate over the scoped read)', () => {
  it(
    'the total equals the count of rows the session may see',
    async () => {
      const anonymous = await render(null, { listKey: 'Post' })
      expect(anonymous.total).toBe(2)
      expect(anonymous.items).toHaveLength(2)

      const authored = await render(ada, { listKey: 'Post' })
      expect(authored.total).toBe(3)
      expect(authored.items).toHaveLength(3)
    },
    BOOT,
  )

  it(
    'the total counts the whole scoped read, not the page',
    async () => {
      const firstPage = await render(ada, { listKey: 'Post', pageSize: 1 })
      expect(firstPage.items).toHaveLength(1)
      expect(firstPage.total).toBe(3)
    },
    BOOT,
  )
})

describe('ListView page clamping', () => {
  it.each([Number.NaN, 0, -1, 1.5, Number.POSITIVE_INFINITY, 1e22])(
    'renders page 1 for page=%s',
    async (page) => {
      const props = await render(ada, { listKey: 'Post', page })
      expect(props.items).toHaveLength(3)
      expect(props.page).toBe(1)
    },
    BOOT,
  )

  it(
    'clamps a page past the last one to the last page',
    async () => {
      const props = await render(ada, { listKey: 'Post', page: 9, pageSize: 2 })
      expect(props.page).toBe(2)
      expect(props.requestedPage).toBe(9)
      expect(props.items).toHaveLength(1)
      expect(props.total).toBe(3)
    },
    BOOT,
  )
})

describe('ListView server-side filtering (filter engine over the secured surface)', () => {
  it(
    'matches a text token case-insensitively: name:ada finds Ada',
    async () => {
      const props = await render(ada, { listKey: 'User', search: 'name:ada' })
      expect(props.items.map((item) => item.name)).toEqual(['Ada'])
      expect(props.total).toBe(1)
    },
    BOOT,
  )

  it(
    'maps a bare word to a free-text search across the list',
    async () => {
      const props = await render(ada, { listKey: 'User', search: 'GRACE' })
      expect(props.items.map((item) => item.name)).toEqual(['Grace'])
    },
    BOOT,
  )

  it(
    'filters by a to-one label through the relation',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'author:ada' })
      expect(props.items.map((item) => item.title).sort()).toEqual(['On Engines', 'On Looms'])
    },
    BOOT,
  )

  it(
    'returns no rows and no error for a relationship filter over a list the session cannot query',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'vault:sealed' })
      expect(props.items).toEqual([])
      expect(props.total).toBe(0)
    },
    BOOT,
  )
})

describe('ListView relationship lookup by id', () => {
  it(
    'filters to exactly the record a `field:#id` token names and resolves its label',
    async () => {
      await create('User', { name: 'Ada Reed' })
      const props = await render(ada, { listKey: 'Post', search: `author:#${ada.userId}` })
      expect(props.items.map((item) => item.title).sort()).toEqual(['On Engines', 'On Looms'])
      expect(props.recordLabels).toEqual({ author: [{ id: String(ada.userId), label: 'Ada' }] })
    },
    BOOT,
  )

  it(
    'excludes the record a negated `-field:#id` names and resolves its label',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: `-author:#${ada.userId}` })
      const titles = props.items.map((item) => item.title)
      expect(titles).not.toContain('On Engines')
      expect(titles).not.toContain('On Looms')
      expect(props.recordLabels).toEqual({ author: [{ id: String(ada.userId), label: 'Ada' }] })
    },
    BOOT,
  )

  it(
    'resolves each label of a `field:#a,#b` token',
    async () => {
      const props = await render(ada, {
        listKey: 'Post',
        search: `author:#${ada.userId},#0190a3c2-7b1e-7000-8000-000000000001`,
      })
      expect(props.items.map((item) => item.title).sort()).toEqual(['On Engines', 'On Looms'])
      expect(props.recordLabels).toEqual({
        author: [
          { id: String(ada.userId), label: 'Ada' },
          { id: '0190a3c2-7b1e-7000-8000-000000000001', label: null },
        ],
      })
    },
    BOOT,
  )

  it(
    'matches nothing and resolves no label for a record the session cannot read',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: `vault:#${vaultId}` })
      expect(props.items).toEqual([])
      expect(props.recordLabels).toEqual({})
    },
    BOOT,
  )

  it(
    'resolves no label for an id the related list cannot hold, which searches as text',
    async () => {
      const props = await render(ada, { listKey: 'Post', search: 'author:#nope' })
      expect(props.items).toEqual([])
      expect(props.recordLabels).toEqual({})
    },
    BOOT,
  )

  it(
    'reads labels for at most RELATIONSHIP_OPTIONS_MAX_TAKE ids, and past that shows the raw id',
    async () => {
      expect(RELATIONSHIP_OPTIONS_MAX_TAKE).toBe(2)
      const unknownIds = [
        '0190a3c2-7b1e-7000-8000-000000000001',
        '0190a3c2-7b1e-7000-8000-000000000002',
      ]
      const adaId = String(ada.userId)
      const search = [...unknownIds, adaId].map((id) => `author:#${id}`).join(' ')
      const props = await render(ada, { listKey: 'Post', search })
      const records = props.recordLabels?.author ?? []
      expect(records).toHaveLength(RELATIONSHIP_OPTIONS_MAX_TAKE + 1)
      expect(records.every((record) => record.label === null)).toBe(true)
      expect(records.at(-1)).toEqual({ id: adaId, label: null })

      const within = await render(ada, { listKey: 'Post', search: `author:#${adaId}` })
      expect(within.recordLabels).toEqual({ author: [{ id: adaId, label: 'Ada' }] })
    },
    BOOT,
  )

  it(
    'links a to-many count to the other list filtered by the row id',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      expect(props.countLinks).toEqual({ posts: { urlKey: 'post', field: 'author' } })
      const markup = renderToStaticMarkup(<ListViewClient {...props} />)
      expect(markup).toContain(
        `href="/admin/post?search=${encodeURIComponent(`author:#${ada.userId}`)}"`,
      )
    },
    BOOT,
  )

  it(
    'links no count whose other list the session cannot filter',
    async () => {
      await create('Shelf', { name: 'Top' })
      const props = await render(ada, { listKey: 'Shelf' })
      expect(props.items.map((item) => item.crates)).toEqual([null])
      expect(props.countLinks).toEqual({})
    },
    BOOT,
  )

  it(
    'renders without a link when the other list’s field rule throws, and links no singleton',
    async () => {
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        await create('Bin', { name: 'Blue' })
        const props = await render(ada, { listKey: 'Bin', columns: ['name', 'boxes', 'notices'] })
        expect(props.items.map((item) => item.name)).toEqual(['Blue'])
        expect(props.countLinks).toEqual({})
        expect(consoleWarn).toHaveBeenCalledWith(
          expect.stringContaining('"Box.bin (read)"'),
          expect.any(Error),
        )
      } finally {
        consoleWarn.mockRestore()
      }
    },
    BOOT,
  )
})

describe('ListView keeps a stable order (#2186)', () => {
  it(
    'lists rows by id when no sort is given',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      const ids = props.items.map((item) => String(item.id))
      expect(ids).toEqual([...ids].sort())
    },
    BOOT,
  )

  it(
    'breaks ties on a sorted column by id',
    async () => {
      const props = await render(ada, {
        listKey: 'Post',
        sort: { field: 'published', direction: 'desc' },
      })
      const tied = props.items
        .filter((item) => item.published === true)
        .map((item) => String(item.id))
      expect(tied.length).toBeGreaterThan(1)
      expect(tied).toEqual([...tied].sort())
    },
    BOOT,
  )
})

describe('ListView excludes read-denied fields from filtering and sorting (#915)', () => {
  it(
    'drops a read-denied field from the collected filter suggestions',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      expect(props.filterSuggestions).toBeDefined()
      expect(props.filterSuggestions!.map((s) => s.field)).not.toContain('billingAddress')
      expect(props.filterSuggestions!.map((s) => s.field)).toContain('name')
    },
    BOOT,
  )

  it(
    'degrades a `field:value` token for a read-denied field to free text',
    async () => {
      const props = await render(ada, { listKey: 'User', search: 'billingAddress:Analytical' })
      expect(props.items).toEqual([])
    },
    BOOT,
  )

  it(
    'ignores a sort request naming a read-denied field',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        sort: { field: 'billingAddress', direction: 'asc' },
      })
      expect(props.items.map((item) => item.name).sort()).toEqual(['Ada', 'Grace'])
      expect(props.initialSort).toBeUndefined()
    },
    BOOT,
  )

  it(
    'leaves a readable scalar field filterable and sortable',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        sort: { field: 'name', direction: 'desc' },
      })
      expect(props.items.map((item) => item.name)).toEqual(['Grace', 'Ada'])
      expect(props.initialSort).toEqual({ field: 'name', direction: 'desc' })
    },
    BOOT,
  )
})

describe('ListView to-many relationship count: presence filter, no count sort (ADR-0055)', () => {
  it(
    'ignores a sort naming a to-many count while the count column still displays',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        sort: { field: 'posts', direction: 'desc' },
      })
      expect(props.initialSort).toBeUndefined()
      const byName = Object.fromEntries(props.items.map((item) => [item.name, item]))
      expect(byName.Ada.posts).toBe(2)
      expect(byName.Grace.posts).toBe(0)
    },
    BOOT,
  )

  it(
    'ignores a sort on a virtual field',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        sort: { field: 'fullName', direction: 'asc' },
      })
      expect(props.initialSort).toBeUndefined()
      expect(props.items).toHaveLength(2)
    },
    BOOT,
  )

  it(
    'shrinks a count filter to presence',
    async () => {
      expect(
        (await render(ada, { listKey: 'User', search: 'posts:>0' })).items.map((i) => i.name),
      ).toEqual(['Ada'])
      expect(
        (await render(ada, { listKey: 'User', search: 'posts:0' })).items.map((i) => i.name),
      ).toEqual(['Grace'])
    },
    BOOT,
  )

  it(
    'degrades any other count comparison to free text rather than breaking the page',
    async () => {
      const props = await render(ada, { listKey: 'User', search: 'posts:>5' })
      expect(props.items).toEqual([])
      expect(props.total).toBe(0)
    },
    BOOT,
  )
})

describe('ListView ?columns= resolution', () => {
  it(
    'shows the chosen columns, in order, and counts a to-many the defaults leave out',
    async () => {
      const props = await render(ada, { listKey: 'User', visibleColumns: ['drafts', 'name'] })
      expect(props.columns).toEqual(['drafts', 'name'])
      expect(props.columnsChosen).toBe(true)
      const byName = Object.fromEntries(props.items.map((item) => [item.name, item]))
      expect(byName.Ada.drafts).toBe(2)
      expect(byName.Grace.drafts).toBe(0)
      expect(byName.Ada.posts).toBeUndefined()
    },
    BOOT,
  )

  it(
    'does not offer a column the session can never read, even when the URL names it',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        visibleColumns: ['name', 'billingAddress'],
        urlControls: true,
      })
      expect(props.columns).toEqual(['name'])
      expect(props.availableColumns).not.toContain('billingAddress')
      expect(JSON.stringify(props.items)).not.toContain('Analytical')
    },
    BOOT,
  )

  it(
    'ignores names the list does not display, falling back to the defaults when none remain',
    async () => {
      const some = await render(ada, { listKey: 'User', visibleColumns: ['nope', 'name', 'name'] })
      expect(some.columns).toEqual(['name'])

      const none = await render(ada, { listKey: 'User', visibleColumns: ['nope', 'constructor'] })
      expect(none.columnsChosen).toBe(false)
      expect(none.columns).toEqual(['name', 'fullName', 'posts', 'draftTitles'])
    },
    BOOT,
  )

  it(
    'falls back to the configured columns when nothing valid was chosen',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        columns: ['name', 'posts'],
        visibleColumns: ['nope'],
      })
      expect(props.columns).toEqual(['name', 'posts'])
      expect(props.columnsChosen).toBe(false)
    },
    BOOT,
  )

  it(
    'ignores a chosen column whose read rule always denies this session',
    async () => {
      const props = await render(ada, {
        listKey: 'User',
        visibleColumns: ['name', 'billingAddress'],
        urlControls: true,
      })
      expect(props.columns).toEqual(['name'])
      for (const item of props.items) expect(item.billingAddress ?? null).toBeNull()
    },
    BOOT,
  )

  it(
    'offers no column picker or size control to a host that does not read the params back',
    async () => {
      const props = await render(ada, { listKey: 'User' })
      expect(props.availableColumns).toBeUndefined()
      expect(props.pageSizeControl).toBe(false)
    },
    BOOT,
  )

  it(
    'offers every displayable field this session can read to the column picker',
    async () => {
      const props = await render(ada, { listKey: 'User', urlControls: true })
      expect(props.pageSizeControl).toBe(true)
      expect(props.availableColumns).toEqual(expect.arrayContaining(['name', 'posts', 'drafts']))
      expect(props.availableColumns).not.toContain('billingAddress')
    },
    BOOT,
  )

  it(
    'keeps a configured column outside the fields pickable and choosable',
    async () => {
      const configured = await render(ada, {
        listKey: 'User',
        columns: ['id', 'name'],
        urlControls: true,
      })
      expect(configured.columns).toEqual(['id', 'name'])
      expect(configured.defaultColumns).toEqual(['id', 'name'])
      expect(configured.availableColumns?.slice(0, 2)).toEqual(['id', 'name'])

      const toggled = await render(ada, {
        listKey: 'User',
        columns: ['id', 'name'],
        visibleColumns: ['id', 'name', 'posts'],
      })
      expect(toggled.columns).toEqual(['id', 'name', 'posts'])
      expect(toggled.columnsChosen).toBe(true)
      expect(toggled.items.every((item) => typeof item.id === 'string')).toBe(true)
    },
    BOOT,
  )

  it(
    'marks a chosen column sortable when the read can order by it',
    async () => {
      const props = await render(ada, { listKey: 'User', visibleColumns: ['name', 'drafts'] })
      expect(props.sortableFields).toEqual({ name: true, drafts: false })
    },
    BOOT,
  )
})

describe('ListView default-column curation (issue #1018)', () => {
  const timestamped: OpenSaasConfig = {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: { title: text(), createdAt: timestamp(), updatedAt: timestamp() },
        access: { operation: { query: () => true } },
      },
    },
  }

  it(
    "bakes ui.listView.defaultColumn: false into createdAt/updatedAt when the list's timestamps resolve enabled",
    async () => {
      const props = findListViewClientProps(
        await ListView({
          context: contextAt(null),
          config: timestamped,
          listKey: 'Post',
          basePath: '/admin',
        }),
      )
      expect(props.fields?.createdAt?.ui?.listView?.defaultColumn).toBe(false)
      expect(props.fields?.updatedAt?.ui?.listView?.defaultColumn).toBe(false)
      expect(props.fields?.title?.ui?.listView?.defaultColumn).toBeUndefined()
    },
    BOOT,
  )

  it(
    "leaves a field literally named createdAt alone when the list's timestamps are not enabled",
    async () => {
      const untimestamped: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text(), createdAt: text() },
            access: { operation: { query: () => true } },
          },
        },
      }
      const props = findListViewClientProps(
        await ListView({
          context: contextAt(null),
          config: untimestamped,
          listKey: 'Post',
          basePath: '/admin',
        }),
      )
      expect(props.fields?.createdAt?.ui?.listView?.defaultColumn).toBeUndefined()
    },
    BOOT,
  )
})

describe('ListView sorts only by what the read can order by (#2180)', () => {
  it.each([
    ['a boolean column', 'active'],
    ['a json column', 'meta'],
    ['a password', 'secret'],
    ['an unknown field', 'nope'],
    ['an inherited object member', 'constructor'],
    ['the prototype accessor', '__proto__'],
  ])(
    'ignores a ?sort= naming %s and still lists the rows',
    async (_label, field) => {
      const props = await render(ada, { listKey: 'Gadget', sort: { field, direction: 'asc' } })
      expect(props.items.map((item) => item.name).sort()).toEqual(['Anvil', 'Bellows'])
      expect(props.total).toBe(2)
      expect(props.initialSort).toBeUndefined()
    },
    BOOT,
  )

  it.each(['createdAt', 'updatedAt'])(
    'ignores %s on a list without timestamps, wherever it is named',
    async (field) => {
      const sort = { field, direction: 'desc' } as const
      const fromUrl = await render(ada, { listKey: 'Gadget', sort })
      expect(fromUrl.items).toHaveLength(2)
      expect(fromUrl.initialSort).toBeUndefined()

      const fromConfig = await render(ada, { listKey: 'Gadget', initialSort: sort })
      expect(fromConfig.items).toHaveLength(2)

      const asColumn = await render(ada, { listKey: 'Gadget', columns: ['name', field] })
      expect(asColumn.items).toHaveLength(2)
      expect(asColumn.sortableFields).toEqual({ name: true, [field]: false })
    },
    BOOT,
  )

  it(
    'falls back to initialSort, and past one that cannot be ordered either',
    async () => {
      const sort = { field: 'active', direction: 'asc' } as const
      const fallback = await render(ada, {
        listKey: 'Gadget',
        sort,
        initialSort: { field: 'name', direction: 'desc' },
      })
      expect(fallback.items.map((item) => item.name)).toEqual(['Bellows', 'Anvil'])
      expect(fallback.initialSort).toEqual({ field: 'name', direction: 'desc' })

      const neither = await render(ada, { listKey: 'Gadget', sort, initialSort: sort })
      expect(neither.items).toHaveLength(2)
      expect(neither.initialSort).toBeUndefined()
    },
    BOOT,
  )

  it(
    'tells the client which displayed columns sort, one boolean each',
    async () => {
      const props = await render(ada, {
        listKey: 'Gadget',
        columns: ['name', 'active', 'meta', 'secret'],
      })
      expect(props.sortableFields).toEqual({
        name: true,
        active: false,
        meta: false,
        secret: false,
      })
    },
    BOOT,
  )

  it(
    'offers no sort on a to-one, a to-many, a virtual or a read-denied column',
    async () => {
      const user = await render(ada, { listKey: 'User' })
      expect(user.sortableFields).toMatchObject({
        name: true,
        posts: false,
        fullName: false,
      })
      expect(user.sortableFields).not.toHaveProperty('billingAddress')
      const post = await render(ada, { listKey: 'Post' })
      expect(post.sortableFields).toMatchObject({ title: true, author: false })
    },
    BOOT,
  )

  it(
    'drops a read-denied configured column from the columns and the sortable set',
    async () => {
      const denied = await render(ada, {
        listKey: 'User',
        columns: ['name', 'billingAddress'],
        sort: { field: 'billingAddress', direction: 'desc' },
        initialSort: { field: 'name', direction: 'asc' },
      })
      const absent = await render(ada, {
        listKey: 'User',
        columns: ['name', 'nope'],
        sort: { field: 'nope', direction: 'desc' },
        initialSort: { field: 'name', direction: 'asc' },
      })
      expect(denied.items).toEqual(absent.items)
      expect(denied.initialSort).toEqual(absent.initialSort)
      expect(denied.columns).toEqual(['name'])
      expect(denied.sortableFields).not.toHaveProperty('billingAddress')
    },
    BOOT,
  )
})

describe('ListView when the read fails (#2180)', () => {
  async function renderFailedRead(): Promise<string> {
    await create('Fragile', { name: 'Breaks on read' })
    readsFail = true
    try {
      const tree = await ListView({
        context: contextAt(ada),
        config,
        basePath: '/admin',
        listKey: 'Fragile',
      })
      return renderToStaticMarkup(tree)
    } finally {
      readsFail = false
    }
  }

  it(
    'shows an error state in place of the first-run empty state',
    async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const html = await renderFailedRead()
      log.mockRestore()

      expect(html).toContain('role="alert"')
      expect(html).toContain('This list could not be loaded')
      expect(html).toContain('href="/admin/fragile"')
      expect(html).not.toContain('No items yet')
      expect(html).not.toContain('0 items')
      expect(html).not.toContain('Create')
    },
    BOOT,
  )

  it(
    'offers Clear filters when the failed read carried a search',
    async () => {
      await create('Fragile', { name: 'Breaks on read' })
      readsFail = true
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      let html: string
      try {
        html = renderToStaticMarkup(
          await ListView({
            context: contextAt(ada),
            config,
            basePath: '/admin',
            listKey: 'Fragile',
            search: 'name:Breaks',
          }),
        )
      } finally {
        readsFail = false
        log.mockRestore()
      }
      expect(html).toContain('This list could not be loaded')
      expect(html).toContain('Clear filters')
      expect(html).toContain('Reload list')
      expect(html).toContain('href="/admin/fragile?search=name%3ABreaks"')
      expect(html).toContain('href="/admin/fragile"')
    },
    BOOT,
  )

  it(
    'keeps the cause in the server log and out of the page',
    async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const html = await renderFailedRead()
      const logged = log.mock.calls.flat().map(String).join(' ')
      log.mockRestore()

      expect(logged).toContain(INTERNAL_FAILURE)
      expect(html).not.toContain('internal_table')
    },
    BOOT,
  )

  it(
    'shows a session denied query the unavailable state even when a read rule would throw on it',
    async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const plain = await renderHtml(null, 'Gated')
      const searched = await renderHtml(null, 'Gated', { search: 'title:x' })
      const logged = log.mock.calls.length + warn.mock.calls.length
      log.mockRestore()
      warn.mockRestore()

      for (const html of [plain, searched]) {
        expect(html).toContain('Gateds can&#x27;t be shown here.')
        expect(html).not.toContain('could not be loaded')
      }
      expect(logged).toBe(0)
    },
    BOOT,
  )

  it.each([
    ['redirect()', () => redirect('/sign-in'), 'NEXT_REDIRECT'],
    ['notFound()', () => notFound(), 'NEXT_HTTP_ERROR_FALLBACK;404'],
  ])(
    'lets %s from an access rule through to Next',
    async (_label, thrower, digest) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      controlFlow = thrower
      try {
        await expect(
          ListView({ context: contextAt(ada), config, basePath: '/admin', listKey: 'Controlled' }),
        ).rejects.toMatchObject({ digest: expect.stringContaining(digest) })
        expect(log).not.toHaveBeenCalled()
      } finally {
        controlFlow = () => undefined
        log.mockRestore()
      }
    },
    BOOT,
  )

  it(
    'shows a session denied query that it cannot see the list, which is not a failure',
    async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const html = await renderHtml(ada, 'Vault')
      const logged = log.mock.calls.length
      log.mockRestore()

      expect(html).toContain('data-slot="list-view-unavailable"')
      expect(html).toContain('Vaults can&#x27;t be shown here.')
      expect(html).not.toContain('role="alert"')
      expect(html).not.toContain('/admin/vault/create')
      expect(html).not.toContain('sealed')
      expect(logged).toBe(0)
    },
    BOOT,
  )

  it(
    'keeps Create on a list the session may create in but not query',
    async () => {
      await create('Inbox', { body: 'private submission' })
      const html = await renderHtml(ada, 'Inbox')
      expect(html).toContain('Inboxes can&#x27;t be shown here.')
      expect(html).toContain('href="/admin/inbox/create"')
      expect(html).toContain('Create Inbox</a>')
      expect(html).not.toContain('private submission')
      expect(html).not.toContain('<table')
    },
    BOOT,
  )

  it(
    'shows the could-not-be-loaded state for a context that carries no session vocabulary',
    async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const engine = engineContextOf(contextAt(ada))
      const bare: AccessContext = { ...engine, _sessionVocabulary: undefined }
      const html = renderToStaticMarkup(
        await ListView({ context: bare, config, basePath: '/admin', listKey: 'Post' }),
      )
      const logged = log.mock.calls.length
      log.mockRestore()

      expect(html).toContain('This list could not be loaded')
      expect(logged).toBe(1)
    },
    BOOT,
  )

  it.each([
    ['redirect()', () => redirect('/sign-in'), 'NEXT_REDIRECT'],
    ['notFound()', () => notFound(), 'NEXT_HTTP_ERROR_FALLBACK;404'],
  ])(
    'lets %s from a field read rule through to Next',
    async (_label, thrower, digest) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      controlFlow = thrower
      try {
        await expect(
          ListView({ context: contextAt(ada), config, basePath: '/admin', listKey: 'Redirecting' }),
        ).rejects.toMatchObject({ digest: expect.stringContaining(digest) })
        expect(log).not.toHaveBeenCalled()
        expect(warn).not.toHaveBeenCalled()
      } finally {
        controlFlow = () => undefined
        log.mockRestore()
        warn.mockRestore()
      }
    },
    BOOT,
  )
})

describe('ListView column picker offers only fields this session can read (#2262)', () => {
  const admin: Session = { role: 'admin' }

  it(
    'leaves an always-denied field out of the picker, the defaults and `?columns=`',
    async () => {
      const props = await render(ada, {
        listKey: 'Ledger',
        urlControls: true,
        visibleColumns: ['name', 'secret'],
      })
      expect(props.availableColumns).not.toContain('secret')
      expect(props.defaultColumns).not.toContain('secret')
      expect(props.columns).toEqual(['name'])

      const only = await render(ada, {
        listKey: 'Ledger',
        urlControls: true,
        visibleColumns: ['secret'],
      })
      expect(only.columnsChosen).toBe(false)
      expect(only.columns).not.toContain('secret')
    },
    BOOT,
  )

  it(
    'still offers a field whose read rule depends on the row',
    async () => {
      const props = await render(ada, {
        listKey: 'Ledger',
        urlControls: true,
        visibleColumns: ['name', 'ownNote'],
      })
      expect(props.availableColumns).toContain('ownNote')
      expect(props.columns).toEqual(['name', 'ownNote'])
      const byName = Object.fromEntries(props.items.map((item) => [item.name, item]))
      expect(byName.Mine.ownNote).toBe('n1')
      expect(byName.Theirs.ownNote).toEqual({ hiddenFromSession: true })
    },
    BOOT,
  )

  it(
    'offers a field to the session its rule allows and withholds it from another',
    async () => {
      const allowed = await render(admin, {
        listKey: 'Ledger',
        urlControls: true,
        visibleColumns: ['name', 'audit'],
      })
      expect(allowed.availableColumns).toContain('audit')
      expect(allowed.columns).toEqual(['name', 'audit'])
      expect(allowed.items.map((item) => item.audit).sort()).toEqual(['a1', 'a2'])

      const denied = await render(ada, {
        listKey: 'Ledger',
        urlControls: true,
        visibleColumns: ['name', 'audit'],
      })
      expect(denied.availableColumns).not.toContain('audit')
      expect(denied.columns).toEqual(['name'])
    },
    BOOT,
  )
})

describe('ListView columns over a read rule that throws or hides every default (#2262)', () => {
  it(
    'renders an empty list and hides the field whose rule throws',
    async () => {
      const props = await render(ada, {
        listKey: 'Brittle',
        urlControls: true,
        visibleColumns: ['name', 'meta'],
      })
      expect(props.items).toEqual([])
      expect(props.availableColumns).not.toContain('meta')
      expect(props.defaultColumns).not.toContain('meta')
      expect(props.columns).toEqual(['name'])
    },
    BOOT,
  )

  it(
    'renders the row without the field once a row exists',
    async () => {
      await create('Brittle', { name: 'Has a row', meta: { a: 1 } })
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const html = renderToStaticMarkup(
        await ListView({ context: contextAt(ada), config, basePath: '/admin', listKey: 'Brittle' }),
      )
      log.mockRestore()

      expect(html).not.toContain('This list could not be loaded')
      expect(html).toContain('Has a row')
      expect(html).not.toContain('rule boom')
    },
    BOOT,
  )

  it(
    'falls back to the first readable field when every default column is unreadable',
    async () => {
      const computed = await render(ada, { listKey: 'Sealed', urlControls: true })
      expect(computed.defaultColumns).toEqual(['hidden'])
      expect(computed.columns).toEqual(['hidden'])

      const configured = await render(ada, {
        listKey: 'User',
        columns: ['billingAddress'],
        urlControls: true,
      })
      expect(configured.defaultColumns).toEqual(['name'])
      expect(configured.columns).toEqual(['name'])
    },
    BOOT,
  )
})

describe('ListView sends no field the session can never read to the client (#2290)', () => {
  const NEVER_READABLE = ['codename', 'handlerAgent']

  it(
    'leaves an always-denied field name out of every client prop and keeps a row-dependent one',
    async () => {
      const props = await render(ada, {
        listKey: 'Dossier',
        urlControls: true,
        visibleColumns: ['title', 'codename', 'handlerAgent', 'ownMemo'],
      })
      const payload = JSON.stringify(props)
      for (const name of NEVER_READABLE) expect(payload).not.toContain(name)
      expect(payload).not.toContain('Karla')
      expect(Object.keys(props.fieldTypes)).toContain('ownMemo')
      expect(Object.keys(props.fields ?? {})).toContain('ownMemo')
      expect(props.columns).toContain('ownMemo')
    },
    BOOT,
  )

  it(
    'withholds a session-dependent field from a session its rule denies and sends it to one it allows',
    async () => {
      const props = await render(ada, { listKey: 'Ledger' })
      expect(Object.keys(props.fieldTypes)).not.toContain('secret')
      expect(Object.keys(props.fieldTypes)).not.toContain('audit')
      expect(Object.keys(props.fieldTypes)).toContain('ownNote')

      const admin = await render({ role: 'admin' }, { listKey: 'Ledger' })
      expect(Object.keys(admin.fieldTypes)).toContain('audit')
      expect(Object.keys(admin.fields ?? {})).toContain('audit')
    },
    BOOT,
  )
})

describe('ListView reads the Session vocabulary (#2397)', () => {
  it(
    'shows a row-dependent readable field but neither filters nor sorts by it',
    async () => {
      const props = await render(ada, {
        listKey: 'Catalog',
        columns: ['name', 'ownLabel'],
        sort: { field: 'ownLabel', direction: 'asc' },
      })
      expect(props.columns).toEqual(['name', 'ownLabel'])
      expect(props.filterSuggestions?.map((s) => s.field)).not.toContain('ownLabel')
      expect(props.sortableFields).toEqual({ name: true, ownLabel: false })
      expect(props.initialSort).toBeUndefined()
    },
    BOOT,
  )

  it(
    'offers no filter on an isFilterable: false field, while still showing it',
    async () => {
      const props = await render(ada, { listKey: 'Catalog', columns: ['name', 'sku'] })
      expect(props.filterSuggestions?.map((s) => s.field)).toEqual(['name', 'counted'])
      expect(props.columns).toContain('sku')
    },
    BOOT,
  )

  it(
    'leaves a field the session cannot read out of a Preset view, and its sort to the vocabulary',
    async () => {
      const props = await render(ada, { listKey: 'Catalog', preset: 'cheap' })
      expect(props.activePreset).toBe('cheap')
      expect(props.search).toBe('name:Mine')
      expect(props.initialSort).toBeUndefined()
      expect(JSON.stringify(props)).not.toContain('cost')
    },
    BOOT,
  )

  it(
    'leaves out of a Preset view every token naming a field the session cannot filter by',
    async () => {
      const props = await render(ada, { listKey: 'Catalog', preset: 'own' })
      expect(props.activePreset).toBe('own')
      expect(props.search).toBe('name:Mine')
    },
    BOOT,
  )

  it(
    'asks each field rule once for what the list view offers, and once more for the read’s projection',
    async () => {
      countedReadRules = 0
      const props = await render(ada, { listKey: 'Catalog', columns: ['name', 'counted'] })
      expect(props.sortableFields).toEqual({ name: true, counted: true })
      expect(props.filterSuggestions?.map((s) => s.field)).toContain('counted')
      expect(countedReadRules).toBe(2)
    },
    BOOT,
  )

  it(
    'hides the field whose read rule throws, logs it, and still renders',
    async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      try {
        const props = await render(ada, { listKey: 'Brittle', search: 'meta:x' })
        expect(props.items).toEqual([])
        expect(Object.keys(props.fieldTypes)).not.toContain('meta')
        expect(props.filterSuggestions?.map((s) => s.field)).toEqual(['name'])
        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining('"Brittle.meta (read)"'),
          expect.any(Error),
        )
      } finally {
        warn.mockRestore()
      }
    },
    BOOT,
  )
})

describe('ListView reads the related list’s vocabulary for links and labels (#2397, #2382)', () => {
  it(
    'links no count to a list whose query rule returns null or undefined',
    async () => {
      const hub = await create('Hub', { name: 'Centre' })
      await create('NullSpoke', { name: 'Hidden one', hub: { connect: { id: hub.id } } })
      await create('UndefSpoke', { name: 'Hidden two', hub: { connect: { id: hub.id } } })
      const props = await render(ada, { listKey: 'Hub', columns: ['name', 'nulls', 'undefs'] })
      expect(props.items.map((item) => item.name)).toEqual(['Centre'])
      expect(props.countLinks).toEqual({})
    },
    BOOT,
  )

  it(
    'treats a related list with no vocabulary as no link and no label, logging nothing',
    async () => {
      const hub = await create('Hub', { name: 'Centre' })
      await create('NullSpoke', { name: 'Hidden one', hub: { connect: { id: hub.id } } })
      const engine = engineContextOf(contextAt(ada))
      const ownOnly = (listKey: string): AccessContext => ({
        ...engine,
        _sessionVocabulary: async (asked) =>
          asked === listKey ? ((await engine._sessionVocabulary?.(asked)) ?? null) : null,
        _sessionVocabularyQuestions: (asked) =>
          asked === listKey ? (engine._sessionVocabularyQuestions?.(asked) ?? null) : null,
      })
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        const hubProps = findListViewClientProps(
          await ListView({
            context: ownOnly('Hub'),
            config,
            basePath: '/admin',
            listKey: 'Hub',
            columns: ['name', 'nulls', 'undefs'],
          }),
        )
        expect(hubProps.countLinks).toEqual({})

        const author = String(ada.userId)
        const postProps = findListViewClientProps(
          await ListView({
            context: ownOnly('Post'),
            config,
            basePath: '/admin',
            listKey: 'Post',
            search: `author:#${author}`,
          }),
        )
        expect(postProps.recordLabels).toEqual({ author: [{ id: author, label: null }] })
        expect(log).not.toHaveBeenCalled()
      } finally {
        log.mockRestore()
      }
    },
    BOOT,
  )

  it.each([
    ['null', 'NullSpoke', 'nullSpoke'],
    ['undefined', 'UndefSpoke', 'undefSpoke'],
  ])(
    'resolves no filter-chip label from a list whose query rule returns %s',
    async (_label, listKey, field) => {
      const spoke = await create(listKey, { name: 'Classified' })
      const id = String(spoke.id)
      const props = await render(ada, { listKey: 'Pin', search: `${field}:#${id}` })
      expect(props.recordLabels).toEqual({ [field]: [{ id, label: null }] })
      expect(JSON.stringify(props)).not.toContain('Classified')
    },
    BOOT,
  )
})

describe('ListView sort', () => {
  it(
    'puts empty values last on a descending sort, as on an ascending one',
    async () => {
      await create('Editor', { email: 'nameless@example.com' })
      const descending = await render(ada, {
        listKey: 'Editor',
        sort: { field: 'name', direction: 'desc' },
      })
      expect(descending.items.map((item) => item.email)).toEqual([
        'editor@example.com',
        'nameless@example.com',
      ])
      const ascending = await render(ada, {
        listKey: 'Editor',
        sort: { field: 'name', direction: 'asc' },
      })
      expect(ascending.items.map((item) => item.email)).toEqual([
        'editor@example.com',
        'nameless@example.com',
      ])
    },
    BOOT,
  )
})
