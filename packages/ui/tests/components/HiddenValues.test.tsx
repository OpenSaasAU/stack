import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { checkbox, password, relationship, text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { ListView } from '../../src/components/ListView.js'
import { RelationshipTable } from '../../src/components/RelationshipTable.js'
import { ItemForm } from '../../src/components/ItemForm.js'

vi.mock('next/navigation.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation.js')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin',
  useSearchParams: () => new URLSearchParams(),
}))

const BOOT = 120_000
const HIDDEN = "You can't view this value"
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }
const ownRow = ({ session, item }: { session: unknown; item?: { owner?: unknown } }) =>
  typeof session === 'object' &&
  session !== null &&
  'userId' in session &&
  item?.owner === session.userId

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Person: list({
      fields: { name: text(), vaults: relationship({ ref: 'Vault.holder', many: true }) },
      access: { operation: OPEN },
    }),
    Vault: list({
      fields: {
        title: text(),
        owner: text(),
        code: text({ access: { read: () => false } }),
        note: text({ access: { read: ownRow } }),
        pin: password({ access: { read: ownRow } }),
        locked: text({ access: { read: ownRow, update: () => false } }),
        armed: checkbox({ access: { read: ownRow } }),
        holder: relationship({ ref: 'Person.vaults' }),
        keeper: relationship({ ref: 'Person', access: { read: () => false } }),
      },
      access: { operation: OPEN },
    }),
    Safe: list({
      fields: { code: text() },
      access: { operation: { ...OPEN, query: () => false } },
    }),
    Key: list({
      fields: {
        label: text(),
        owner: text(),
        opens: relationship({ ref: 'Safe', access: { read: ownRow } }),
        lentTo: relationship({ ref: 'Person', access: { read: ownRow } }),
      },
      access: { operation: OPEN },
    }),
  },
}

let harness: TestContext
let context: AccessContext
let mine: string
let theirs: string
let other: string

beforeAll(async () => {
  harness = await createTestContext(config, { userId: 'me' })
  context = harness.context as unknown as AccessContext
  const db = harness.context.db
  const keeper = await db.Person.create({ data: { name: 'Ada' } })
  const create = async (title: string, owner: string, note: string | null) => {
    const row = await db.Vault.create({
      data: {
        title,
        owner,
        code: 'top',
        note,
        pin: 'hunter22',
        locked: 'shut',
        armed: true,
        keeper: { connect: { id: keeper?.id } },
      },
    })
    return String(row?.id)
  }
  mine = await create('Mine', 'me', null)
  other = await create('Other', 'them', 'another note')
  theirs = await create('Theirs', 'them', 'secret note')
}, BOOT)

afterAll(async () => {
  await harness?.close()
})

async function editPage(itemId: string) {
  const { container } = render(
    <>
      {await ItemForm({
        context,
        config,
        listKey: 'Vault',
        mode: 'edit',
        itemId,
        basePath: '/admin',
        serverAction: harness.context.serverAction,
      })}
    </>,
  )
  return (fieldName: string) => {
    const field = container.querySelector<HTMLElement>(`[data-field-name="${fieldName}"]`)
    if (!field) throw new Error(`No "${fieldName}" on the page`)
    return within(field)
  }
}

const stored = async (id: string) =>
  await harness.context
    .sudo()
    .db.Vault.where({ id: { equals: id } })
    .include('keeper')
    .first()

describe('a value the session cannot read, on the edit form', () => {
  it(
    'says it is hidden instead of showing an empty control',
    async () => {
      const field = await editPage(theirs)

      for (const name of ['code', 'note', 'pin', 'armed', 'keeper']) {
        expect(field(name).getByText(HIDDEN)).toBeInTheDocument()
        expect(field(name).queryByRole('textbox')).not.toBeInTheDocument()
        expect(field(name).getByRole('button')).toHaveAccessibleName(/^Replace /)
      }
    },
    BOOT,
  )

  it(
    'offers no Replace on a hidden value the session may not write either',
    async () => {
      const field = await editPage(theirs)

      expect(field('locked').getByText(HIDDEN)).toBeInTheDocument()
      expect(field('locked').queryByRole('button')).not.toBeInTheDocument()
    },
    BOOT,
  )

  it(
    'leaves an empty value the session can read as an ordinary empty control',
    async () => {
      const field = await editPage(mine)

      expect(field('note').getByRole('textbox')).toHaveValue('')
      expect(field('note').queryByText(HIDDEN)).not.toBeInTheDocument()
    },
    BOOT,
  )

  it(
    'keeps every hidden value when the form is saved without touching them',
    async () => {
      const user = userEvent.setup()
      const before = await stored(theirs)
      const field = await editPage(theirs)

      await user.click(field('note').getByRole('button', { name: 'Replace Note' }))
      await user.click(field('keeper').getByRole('button', { name: 'Replace Keeper' }))
      await user.type(field('title').getByRole('textbox'), ' renamed')
      await user.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(async () => expect((await stored(theirs))?.title).toBe('Theirs renamed'))
      expect(await stored(theirs)).toEqual({ ...before, title: 'Theirs renamed' })
    },
    BOOT,
  )

  it(
    'writes a replacement, and drops one that was cancelled',
    async () => {
      const user = userEvent.setup()
      const field = await editPage(theirs)

      await user.click(field('note').getByRole('button', { name: 'Replace Note' }))
      expect(field('note').getByRole('textbox')).toHaveFocus()
      await user.keyboard('dropped')
      await user.click(field('note').getByRole('button', { name: 'Keep the current Note' }))
      expect(field('note').getByText(HIDDEN)).toBeInTheDocument()

      await user.click(field('code').getByRole('button', { name: 'Replace Code' }))
      await user.keyboard('replaced')
      await user.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(async () => expect((await stored(theirs))?.code).toBe('replaced'))
      expect((await stored(theirs))?.note).toBe('secret note')

      await user.click(field('code').getByRole('button', { name: 'Keep the current Code' }))
      await user.type(field('title').getByRole('textbox'), '!')
      await user.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(async () => expect((await stored(theirs))?.title).toMatch(/!$/))
      expect((await stored(theirs))?.code).toBe('replaced')
    },
    BOOT,
  )
})

describe('a value the session cannot read, in a table', () => {
  const columns = ['title', 'note', 'pin', 'armed']

  it(
    'marks a denied cell apart from an empty one in the list view',
    async () => {
      const page = await ListView({
        context,
        config,
        listKey: 'Vault',
        basePath: '/admin',
        columns,
        serverAction: harness.context.serverAction,
      })
      render(<>{page}</>)
      const row = (title: RegExp) => within(screen.getByRole('row', { name: title }))

      expect(row(/Theirs/).getAllByText(HIDDEN)).toHaveLength(3)
      expect(row(/Mine/).queryByText(HIDDEN)).not.toBeInTheDocument()
      expect(row(/Mine/).getByText('-')).toBeInTheDocument()
    },
    BOOT,
  )

  it(
    'leaves a to-one the read did not ask for unmarked, and marks the one access refused',
    async () => {
      await context.db.Key.create({ data: { label: 'Spare', owner: 'them' } })
      render(
        await ListView({
          context,
          config,
          listKey: 'Key',
          basePath: '/admin',
          columns: ['label', 'opens', 'lentTo'],
          serverAction: harness.context.serverAction,
        }),
      )

      const cells = within(screen.getByRole('row', { name: /Spare/ })).getAllByRole('cell')
      const marked = cells.map((cell) => within(cell).queryByText(HIDDEN) !== null)
      const label = cells.findIndex((cell) => cell.textContent === 'Spare')
      expect(marked.slice(label, label + 3)).toEqual([false, false, true])
    },
    BOOT,
  )

  it(
    'marks a denied cell in a relationship table, and edits it only once something is typed',
    async () => {
      const user = userEvent.setup()
      const serverAction = vi.fn(harness.context.serverAction)
      const rows = await context.db.Vault.where({ id: { equals: other } }).all()
      const table = await RelationshipTable({
        config,
        section: {
          fieldName: 'vaults',
          ref: 'Vault.holder',
          relatedListKey: 'Vault',
          backReferenceField: 'holder',
          columns: ['title', 'note', 'pin'],
          take: 10,
          sumColumns: [],
          removeAction: 'disconnect',
          disconnectable: true,
        },
        rows,
        total: rows.length,
        basePath: '/admin',
        context,
        parentListKey: 'Person',
        parentId: 'person-1',
        serverAction,
      })
      render(<>{table}</>)
      expect(screen.getAllByText(HIDDEN)).toHaveLength(2)

      await user.click(screen.getByTitle('Edit Note'))
      expect(screen.getByRole('textbox')).toHaveValue('')
      await user.keyboard('{Enter}')
      expect(serverAction).not.toHaveBeenCalled()
      expect(screen.getAllByText(HIDDEN)).toHaveLength(2)

      await user.click(screen.getByTitle('Edit Note'))
      await user.keyboard('typed{Enter}')
      await waitFor(async () => expect((await stored(other))?.note).toBe('typed'))
    },
    BOOT,
  )
})
