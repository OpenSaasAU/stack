import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import * as z from 'zod'
import { config as defineConfig } from '../config/index.js'
import type { OpenSaasConfig } from '../config/types.js'
import { createMcpHandlers } from '../mcp/handler.js'
import { engineContextOf } from './engine-context.js'
import { checkbox, relationship, text } from '../fields/index.js'
import { createProcedureBuilder } from '../procedures/procedure.js'
import { createServerCaller } from '../procedures/server.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import type { AccessControlledDB } from '../access/types.js'
import type { StackContext } from '../types/context.js'

const BOOT = 120_000

const heard: [string, unknown][] = []
const dispatched: string[] = []

const list = { query: () => true, create: () => true, update: () => true, delete: () => true }

const recordingHooks = (owner: string) => {
  const hear =
    (phase: string) =>
    ({ operation, hookContext }: { operation: string; hookContext: unknown }) => {
      heard.push([`${owner}.${phase}.${operation}`, hookContext])
    }
  return {
    validate: async (args: { operation: string; hookContext: unknown }) => hear('validate')(args),
    beforeOperation: async (args: { operation: string; hookContext: unknown }) =>
      hear('beforeOperation')(args),
    afterOperation: async (args: { operation: string; hookContext: unknown }) =>
      hear('afterOperation')(args),
    beforeTransaction: hear('beforeTransaction'),
    afterTransaction: hear('afterTransaction'),
  }
}

const config: OpenSaasConfig = await defineConfig({
  db: { provider: 'postgresql' },
  mcp: { enabled: true, basePath: '/api/mcp' },
  lists: {
    Enrolment: {
      mcp: { tools: { create: true, update: true, delete: true } },
      hookContext: { dispatchedByCaller: 'boolean', reason: 'string', attempt: 'number' },
      fields: {
        status: text({
          hooks: {
            ...recordingHooks('field'),
            resolveInput: async ({ operation, hookContext, resolvedData, fieldKey }) => {
              heard.push([`field.resolveInput.${operation}`, hookContext])
              return resolvedData[fieldKey]
            },
          },
        }),
      },
      access: { operation: list },
      hooks: {
        ...recordingHooks('list'),
        resolveInput: async ({ operation, hookContext, resolvedData }) => {
          heard.push([`list.resolveInput.${operation}`, hookContext])
          return resolvedData
        },
        afterTransaction: async (args) => {
          heard.push([`list.afterTransaction.${args.operation}`, args.hookContext])
          if (args.status === 'committed' && !args.hookContext.dispatchedByCaller)
            dispatched.push(args.operation)
        },
      },
    },
    Bill: {
      fields: { note: text(), items: relationship({ ref: 'BillItem.bill', many: true }) },
      hookContext: { approvedByParent: 'boolean' },
      access: { operation: list },
      hooks: {
        afterOperation: async (args) => {
          if (args.operation !== 'create') return
          await args.context.db.BillItem.create({
            data: { label: 'first', bill: { connect: { id: args.item.id } } },
            hookContext: { approvedByParent: true },
          })
        },
      },
    },
    BillItem: {
      fields: { label: text(), bill: relationship({ ref: 'Bill.items' }), late: checkbox() },
      hookContext: { approvedByParent: 'boolean' },
      access: { operation: list },
      hooks: {
        validate: async ({ hookContext, addValidationError }) => {
          heard.push(['item.validate', hookContext])
          if (!hookContext.approvedByParent) addValidationError('Bill items come with their bill')
        },
        afterOperation: async ({ operation, context }) => {
          if (operation === 'create') await context.db.Plain.create({ data: { label: 'log' } })
        },
      },
    },
    Plain: {
      fields: { label: text() },
      access: { operation: list },
      hooks: {
        validate: async ({ hookContext }) => void heard.push(['plain.validate', hookContext]),
      },
    },
  },
})

describe('a write’s hook context', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    heard.length = 0
    dispatched.length = 0
  })

  const db = () => database.context(null).db

  test('every list and field hook of the write receives it, on create, update and delete', async () => {
    const hookContext = { dispatchedByCaller: true, attempt: 2 }
    const row = await db().Enrolment.create({ data: { status: 'new' }, hookContext })
    const where = { id: row?.id }
    await db().Enrolment.update({ where, data: { status: 'enrolled' }, hookContext })
    await db().Enrolment.delete({ where, hookContext })

    const phases = [
      'validate',
      'beforeOperation',
      'afterOperation',
      'beforeTransaction',
      'afterTransaction',
    ]
    const expected = ['list', 'field'].flatMap((owner) => [
      ...['create', 'update'].map((operation) => `${owner}.resolveInput.${operation}`),
      ...phases.flatMap((phase) =>
        ['create', 'update', 'delete'].map((operation) => `${owner}.${phase}.${operation}`),
      ),
    ])
    expect(heard.map(([name]) => name).sort()).toEqual(expected.sort())
    for (const [, received] of heard) expect(received).toEqual(hookContext)
  })

  test('a hook skips the one side effect its caller already started, and only for that write', async () => {
    const row = await db().Enrolment.create({ data: { status: 'new' } })
    await db().Enrolment.update({
      where: { id: row?.id },
      data: { status: 'enrolled' },
      hookContext: { dispatchedByCaller: true },
    })
    expect(dispatched).toEqual(['create'])
  })

  test('a write that sends none gives its hooks an empty one', async () => {
    await db().Enrolment.create({ data: { status: 'new' } })
    for (const [, received] of heard) expect(received).toEqual({})
  })

  test('hooks cannot change it', async () => {
    await db().Enrolment.create({ data: { status: 'new' }, hookContext: { reason: 'import' } })
    for (const [, received] of heard) expect(Object.isFrozen(received)).toBe(true)
  })

  test('a parent’s hook approves the children it writes, and no other create is approved', async () => {
    await db().Bill.create({ data: { note: 'rent' } })
    expect(await db().BillItem.all()).toHaveLength(1)
    await expect(db().BillItem.create({ data: { label: 'stray' } })).rejects.toThrow(
      'Bill items come with their bill',
    )
  })

  test('a write made inside a hook does not inherit it', async () => {
    await db().Bill.create({ data: { note: 'rent' } })
    expect(heard).toEqual([
      ['item.validate', { approvedByParent: true }],
      ['plain.validate', {}],
    ])
  })

  test('the write reaches the database without it', async () => {
    const row = await db().Enrolment.create({
      data: { status: 'new' },
      hookContext: { reason: 'import' },
    })
    expect(Object.keys(row ?? {}).sort()).toEqual(['id', 'status'])
  })

  test.each([
    ['a key the list does not declare', { dispatchedByCaler: true }, 'dispatchedByCaler'],
    ['a value of another type', { dispatchedByCaller: 'yes' }, 'dispatchedByCaller'],
    ['something other than an object', 'dispatchedByCaller', 'hookContext'],
    ['a Map', new Map([['dispatchedByCaller', true]]), 'hookContext'],
  ])('%s is refused before any hook runs', async (_name, hookContext, named) => {
    await expect(db().Enrolment.create({ data: { status: 'new' }, hookContext })).rejects.toThrow(
      named,
    )
    expect(heard).toEqual([])
  })

  test('a list that declares none takes none', async () => {
    await expect(
      db().Plain.create({ data: { label: 'x' }, hookContext: { loud: true } }),
    ).rejects.toThrow('loud')
  })

  test('data cannot carry it', async () => {
    await expect(
      db().Enrolment.create({ data: { status: 'new', hookContext: { dispatchedByCaller: true } } }),
    ).rejects.toThrow('hookContext')
  })

  test.each([
    ['list_enrolment_create', { data: { status: 'new' } }],
    ['list_enrolment_update', { where: { id: 'x' }, data: { status: 'new' } }],
    ['list_enrolment_delete', { where: { id: 'x' } }],
  ])('%s refuses it', async (name, args) => {
    const { POST } = createMcpHandlers({
      config,
      getSession: async () => ({ userId: 'u1', clientId: 'c1', scopes: ['read', 'write'] }),
      getContext: async (session) => engineContextOf(database.context(session ?? null)),
    })
    const response = await POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: { ...args, hookContext: { dispatchedByCaller: true } } },
        }),
      }),
    )
    expect(await response.text()).toContain('Only server code may send it')
    expect(heard).toEqual([])
  })

  const enrolThrough = (input: z.ZodType<{ status: string }>) => {
    const procedure = createProcedureBuilder<StackContext<AccessControlledDB>>()
    const enrol = procedure({
      description: 'Create an enrolment',
      input,
      output: z.object({ created: z.boolean() }),
      access: () => true,
      expose: ['web'],
      run: async ({ input: data, context }) => ({
        created: (await context.db.Enrolment.create({ data })) !== null,
      }),
    })
    const caller = createServerCaller({
      procedures: { enrol },
      getContext: async (session) => database.context(session ?? null),
      getSession: async () => ({ userId: 'u1' }),
    })
    const sent = { status: 'new', hookContext: { dispatchedByCaller: true } }
    return caller.call('enrol', sent)
  }

  test('a procedure input that sends it reaches no hook', async () => {
    expect(await enrolThrough(z.object({ status: z.string() }))).toMatchObject({
      success: true,
      data: { created: true },
    })
    expect(heard).not.toEqual([])
    for (const [, received] of heard) expect(received).toEqual({})
  })

  test('a strict procedure input refuses it before any hook runs', async () => {
    expect(await enrolThrough(z.strictObject({ status: z.string() }))).toMatchObject({
      success: false,
    })
    expect(heard).toEqual([])
  })
})
