import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import * as z from 'zod'
import type { AccessContext, AccessControlledDB, Session } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { integer, relationship, text, virtual } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { createProcedureBuilder, type AccessOverrides, type ProcedureContext } from './procedure.js'
import { runProcedure } from './run.js'

const BOOT = 120_000

type Ctx = StackContext<AccessControlledDB>

const isAdmin = ({ session }: { session: Session | null }) => session?.role === 'admin'
const adminOnly = { query: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin }
const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

let onInvoiceWrite: (context: AccessContext) => Promise<void> = async () => undefined
let onInvoiceOpening: (context: AccessContext) => Promise<void> = async () => undefined
let onInvoiceSettled: (context: AccessContext) => Promise<void> = async () => undefined
let onInvoiceRead: (context: AccessContext) => Promise<string> = async () => ''

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Account: { fields: { name: text() }, access: { operation: open } },
    AuditEntry: { fields: { message: text() }, access: { operation: adminOnly } },
    Invoice: {
      fields: {
        total: integer(),
        note: text({ access: { create: isAdmin, read: isAdmin } }),
        stamp: text({ access: { write: 'hooks' } }),
        account: relationship({ ref: 'Account' }),
        lines: relationship({ ref: 'InvoiceLine.invoice', many: true }),
        seen: virtual({
          type: 'string',
          hooks: { resolveOutput: ({ context }) => onInvoiceRead(context) },
        }),
      },
      access: { operation: adminOnly },
      hookContext: { reason: 'string' },
      hooks: {
        beforeTransaction: ({ context }) => onInvoiceOpening(context),
        afterOperation: ({ context }) => onInvoiceWrite(context),
        afterTransaction: ({ context }) => onInvoiceSettled(context),
      },
    },
    InvoiceLine: {
      fields: { label: text(), invoice: relationship({ ref: 'Invoice.lines' }) },
      access: { operation: adminOnly },
    },
  },
}

const procedure = createProcedureBuilder<Ctx>()

const ownAccount = ({ session }: { session: Session | null }) =>
  session?.accountId != null && { accountId: { equals: session.accountId } }

const raisesInvoices: AccessOverrides<Ctx> = {
  Invoice: {
    query: ownAccount,
    create: ({ session, inputData }) =>
      session?.accountId != null && inputData.accountId === session.accountId,
  },
  InvoiceLine: { create: ({ session }) => session?.accountId != null },
}

describe('a procedure that overrides list access', () => {
  let database: TestDatabase
  let ownId = ''
  let otherId = ''
  let otherInvoiceId = ''

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    onInvoiceWrite = async () => undefined
    onInvoiceRead = async () => ''
    onInvoiceOpening = async () => undefined
    onInvoiceSettled = async () => undefined
    await database.truncate()
    const { db } = database.context().sudo()
    ownId = String((await db.Account.create({ data: { name: 'Mine' } }))?.id)
    otherId = String((await db.Account.create({ data: { name: 'Theirs' } }))?.id)
    otherInvoiceId = String(
      (await db.Invoice.create({ data: { total: 1, account: { connect: { id: otherId } } } }))?.id,
    )
  })

  async function runAs<T>(
    accessOverrides: AccessOverrides<Ctx> | undefined,
    run: (context: ProcedureContext<Ctx>) => Promise<T>,
  ): Promise<T> {
    const returned: T[] = []
    const errors: unknown[] = []
    const result = await runProcedure<Ctx>({
      name: 'underTest',
      procedure: procedure({
        description: 'Under test',
        input: z.object({}),
        output: z.object({}),
        access: () => true,
        expose: ['web'],
        accessOverrides,
        run: async ({ context }) => {
          returned.push(await run(context))
          return {}
        },
      }),
      context: async () => database.context({ accountId: ownId }),
      readInput: () => ({ ok: true, value: {} }),
      onUnexpectedError: (error) => errors.push(error),
    })
    if (errors.length > 0) throw errors[0]
    if (!result.success) throw new Error(result.error.message)
    return returned[0]
  }

  const ownInvoice = () => ({ total: 5, account: { connect: { id: ownId } } })

  test('creates a row its caller cannot create anywhere else', async () => {
    expect(
      await runAs(raisesInvoices, ({ db }) => db.Invoice.create({ data: ownInvoice() })),
    ).toMatchObject({ total: 5 })
    expect(await runAs(undefined, ({ db }) => db.Invoice.create({ data: ownInvoice() }))).toBeNull()
    const { db } = database.context({ accountId: ownId })
    expect(await db.Invoice.create({ data: ownInvoice() })).toBeNull()
  })

  test('leaves operations and lists it does not name under their normal rules', async () => {
    await runAs(raisesInvoices, async ({ db }) => {
      const invoice = await db.Invoice.create({ data: ownInvoice() })
      const where = { id: String(invoice?.id) }
      expect(await db.Invoice.update({ where, data: { total: 9 } })).toBeNull()
      expect(await db.Invoice.delete({ where })).toBeNull()
      expect(await db.AuditEntry.create({ data: { message: 'x' } })).toBeNull()
    })
  })

  test('leaves the other operations of a list open when it names only one of them', async () => {
    const readOnly: AccessOverrides<Ctx> = { Account: { update: () => false } }
    const { renamed, names } = await runAs(readOnly, async ({ db }) => ({
      renamed: await db.Account.update({ where: { id: ownId }, data: { name: 'Changed' } }),
      names: (await db.Account.all()).map(({ name }) => name),
    }))
    expect(renamed).toBeNull()
    expect(new Set(names)).toEqual(new Set(['Mine', 'Theirs']))
  })

  test('compares the new row with the session', async () => {
    const theirs = { total: 5, account: { connect: { id: otherId } } }
    expect(await runAs(raisesInvoices, ({ db }) => db.Invoice.create({ data: theirs }))).toBeNull()
  })

  test('reaches only the rows an overridden filter matches', async () => {
    const overrides: AccessOverrides<Ctx> = {
      Invoice: { query: ownAccount, update: ownAccount, delete: ownAccount },
    }
    const { db } = database.context().sudo()
    const mine = String((await db.Invoice.create({ data: ownInvoice() }))?.id)
    await runAs(overrides, async (context) => {
      const rows = await context.db.Invoice.all()
      expect(rows.map((row) => row.id)).toEqual([mine])
      const theirs = { id: otherInvoiceId }
      expect(await context.db.Invoice.update({ where: theirs, data: { total: 9 } })).toBeNull()
      expect(await context.db.Invoice.delete({ where: theirs })).toBeNull()
      expect(
        await context.db.Invoice.update({ where: { id: mine }, data: { total: 9 } }),
      ).toMatchObject({ total: 9 })
      expect(await context.db.Invoice.delete({ where: { id: mine } })).not.toBeNull()
    })
  })

  test('scopes a relation read through another list by the overridden query', async () => {
    const { db } = database.context().sudo()
    const lineId = String(
      (
        await db.InvoiceLine.create({
          data: { label: 'theirs', invoice: { connect: { id: otherInvoiceId } } },
        })
      )?.id,
    )
    const row = await runAs(
      { Invoice: { query: ownAccount }, InvoiceLine: { query: () => true } },
      (context) =>
        context.db.InvoiceLine.where({ id: { equals: lineId } })
          .include('invoice')
          .first(),
    )
    expect(row).toMatchObject({ label: 'theirs', invoice: null })
  })

  test('connects a second new row to the first inside one transaction', async () => {
    await runAs(raisesInvoices, ({ transaction }) =>
      transaction(async (tx) => {
        const invoice = await tx.db.Invoice.create({ data: ownInvoice() })
        const line = await tx.db.InvoiceLine.create({
          data: { label: 'fee', invoice: { connect: { id: invoice?.id } } },
        })
        expect(line).not.toBeNull()
        await tx.transaction(async (inner) => {
          expect(await inner.db.Invoice.create({ data: ownInvoice() })).not.toBeNull()
        })
      }),
    )
    const { db } = database.context().sudo()
    expect(await db.InvoiceLine.all()).toHaveLength(1)
  })

  test('rolls every write back when the transaction fails', async () => {
    await expect(
      runAs(raisesInvoices, ({ transaction }) =>
        transaction(async (tx) => {
          await tx.db.Invoice.create({ data: ownInvoice() })
          throw new Error('payment provider is down')
        }),
      ),
    ).rejects.toThrow('payment provider is down')
    const { db } = database.context().sudo()
    expect(await db.Invoice.all()).toHaveLength(1)
  })

  describe('hands the normal rules to', () => {
    const reachable = async (context: AccessContext): Promise<number> =>
      (await context.db.Invoice.all()).length

    test('a write hook, outside a transaction and inside one', async () => {
      const seen: number[] = []
      onInvoiceWrite = async (context) => {
        seen.push(await reachable(context))
      }
      await runAs(raisesInvoices, async (context) => {
        await context.db.Invoice.create({ data: ownInvoice() })
        await context.transaction((tx) => tx.db.Invoice.create({ data: ownInvoice() }))
        expect(await context.db.Invoice.all()).toHaveLength(2)
      })
      expect(seen).toEqual([0, 0])
    })

    test('an afterTransaction hook, outside a transaction and after one', async () => {
      const seen: number[] = []
      onInvoiceSettled = async (context) => {
        seen.push(await reachable(context))
      }
      await runAs(raisesInvoices, async (context) => {
        await context.db.Invoice.create({ data: ownInvoice() })
        await context.transaction((tx) => tx.db.Invoice.create({ data: ownInvoice() }))
      })
      expect(seen).toEqual([0, 0])
    })

    test('every hook of a write that sends hookContext', async () => {
      await database.context().sudo().db.Invoice.create({ data: ownInvoice() })
      const seen: [string, number][] = []
      const recordAs = (phase: string) => async (context: AccessContext) => {
        seen.push([phase, await reachable(context)])
      }
      onInvoiceOpening = recordAs('beforeTransaction')
      onInvoiceWrite = recordAs('afterOperation')
      onInvoiceSettled = recordAs('afterTransaction')
      await runAs(raisesInvoices, async ({ db }) => {
        await db.Invoice.create({ data: ownInvoice(), hookContext: { reason: 'import' } })
        expect(await db.Invoice.all()).toHaveLength(2)
      })
      expect(seen).toEqual([
        ['beforeTransaction', 0],
        ['afterOperation', 0],
        ['afterTransaction', 0],
      ])
    })

    test('a resolveOutput hook, on a read and on a write', async () => {
      onInvoiceRead = async (context) => String(await reachable(context))
      await runAs(raisesInvoices, async ({ db }) => {
        expect(await db.Invoice.create({ data: ownInvoice() })).toMatchObject({ seen: '0' })
        expect(await db.Invoice.first()).toMatchObject({ seen: '0' })
      })
    })

    test('an access rule', async () => {
      const seen: number[] = []
      await runAs(
        {
          Invoice: {
            query: () => true,
            create: async ({ context }) => {
              seen.push(await reachable(context))
              return true
            },
          },
        },
        ({ db }) => db.Invoice.create({ data: ownInvoice() }),
      )
      expect(seen).toEqual([0])
    })

    test('its own access rule, which decides before the overrides apply', async () => {
      const seen: number[] = []
      await runProcedure<Ctx>({
        name: 'underTest',
        procedure: procedure({
          description: 'Count invoices in the access rule and in the run',
          input: z.object({}),
          output: z.object({}),
          expose: ['web'],
          accessOverrides: { Invoice: { query: () => true } },
          access: async ({ context }) => {
            seen.push((await context.db.Invoice.all()).length)
            return true
          },
          run: async ({ context }) => {
            seen.push((await context.db.Invoice.all()).length)
            return {}
          },
        }),
        context: async () => database.context({ accountId: ownId }),
        readInput: () => ({ ok: true, value: {} }),
        onUnexpectedError: () => undefined,
      })
      expect(seen).toEqual([0, 1])
    })

    test('a procedure it calls, which keeps to its own overrides', async () => {
      await runAs(raisesInvoices, async (context) => {
        const nested = await runAs(undefined, async ({ db }) => ({
          created: await db.Invoice.create({ data: ownInvoice() }),
          rows: await db.Invoice.all(),
        }))
        expect(nested).toEqual({ created: null, rows: [] })
        expect(await context.db.Invoice.create({ data: ownInvoice() })).not.toBeNull()
      })
    })
  })

  describe('and field access', () => {
    const withNote = () => ({ ...ownInvoice(), note: 'internal' })

    test('keeps a field refused and hidden when only the list is overridden', async () => {
      await expect(
        runAs(raisesInvoices, ({ db }) => db.Invoice.create({ data: withNote() })),
      ).rejects.toThrow('note')
      const row = await runAs({ Invoice: { query: () => true } }, ({ db }) => db.Invoice.first())
      expect(row).not.toHaveProperty('note')
    })

    test('replaces a field rule named under fields, and only that one', async () => {
      const row = await runAs(
        { Invoice: { ...raisesInvoices.Invoice, fields: { note: { create: () => true } } } },
        ({ db }) => db.Invoice.create({ data: withNote() }),
      )
      expect(row).not.toBeNull()
      expect(row).not.toHaveProperty('note')
      const { db } = database.context().sudo()
      const [stored] = await db.Invoice.where({ id: { equals: String(row?.id) } }).all()
      expect(stored).toMatchObject({ note: 'internal' })
    })

    test('shows a hidden field on a read and on a write when its read rule is replaced', async () => {
      await runAs(
        {
          Invoice: {
            ...raisesInvoices.Invoice,
            fields: { note: { create: () => true, read: () => true } },
          },
        },
        async ({ db }) => {
          expect(await db.Invoice.create({ data: withNote() })).toMatchObject({ note: 'internal' })
          expect(await db.Invoice.first()).toMatchObject({ note: 'internal' })
        },
      )
    })

    test('refuses to replace a write rule on a hook-only field', async () => {
      await expect(
        runAs({ Invoice: { fields: { stamp: { create: () => true } } } }, async () => undefined),
      ).rejects.toThrow('Invoice.stamp')
    })
  })

  test('leaves the narrowed context as narrow as it was', async () => {
    await runAs(raisesInvoices, async (context) => {
      expect(Object.keys(context).sort()).toEqual(
        ['db', 'plugins', 'session', 'storage', 'transaction'].sort(),
      )
    })
  })

  test('keeps the rules it was defined with when the definition is changed later', async () => {
    const invoice = { create: () => false }
    await runAs({ Invoice: invoice }, async ({ db }) => {
      invoice.create = () => true
      expect(await db.Invoice.create({ data: ownInvoice() })).toBeNull()
    })
  })

  test('refuses a list or field the config does not have', async () => {
    await expect(runAs({ Invoce: { query: () => true } }, async () => undefined)).rejects.toThrow(
      '"Invoce"',
    )
    await expect(
      runAs({ Invoice: { fields: { nte: { read: () => true } } } }, async () => undefined),
    ).rejects.toThrow('"Invoice.nte"')
  })
})
