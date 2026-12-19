import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { AccessControlledDB, Session } from '../access/index.js'
import { config, list } from '../config/index.js'
import type { OpenSaasConfig, Plugin } from '../config/types.js'
import { text } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { getContext } from './index.js'
import { isSudo } from '../access/is-sudo.js'

const BOOT = 120_000

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: { title: text({ validation: { isRequired: true } }), secret: text() },
        access: { operation: { query: () => true, create: () => true } },
      },
    },
  }
}

function closedConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: {
          title: text({ validation: { isRequired: true } }),
          secret: text({ access: { read: () => false } }),
        },
        access: {
          operation: {
            query: () => false,
            create: () => false,
            update: () => false,
            delete: () => false,
          },
        },
      },
    },
  }
}

describe('Sudo context', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(schemaConfig(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  function contextAt(
    config: OpenSaasConfig,
    session: Session | null,
  ): StackContext<AccessControlledDB> {
    const orm = ormClientFor(harness.data, harness.client.orm)
    return getContext(config, orm, session, undefined, false, undefined, undefined, harness.client)
  }

  async function seed(): Promise<void> {
    await harness.context.db.Post.create({ data: { title: 'one', secret: 's1' } })
    await harness.context.db.Post.create({ data: { title: 'two', secret: 's2' } })
  }

  test(
    'isSudo answers for request, transaction, hook and afterTransaction contexts',
    async () => {
      const seen: Array<[string, boolean]> = []
      const hooked: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          Post: {
            ...schemaConfig().lists.Post,
            hooks: {
              beforeOperation: async (args) => {
                const title = args.operation === 'create' ? String(args.resolvedData.title) : '?'
                seen.push([`hook-${title}`, isSudo(args.context)])
              },
              afterTransaction: (args) => {
                const title =
                  args.status === 'committed' && args.operation === 'create'
                    ? String(args.item.title)
                    : '?'
                seen.push([`after-${title}`, isSudo(args.context)])
              },
            },
          },
        },
      }
      const context = contextAt(hooked, { userId: 'u1' })

      expect(isSudo(context)).toBe(false)
      expect(isSudo(context.sudo())).toBe(true)
      expect(isSudo(context.sudo().withSession({ userId: 'u2' }))).toBe(true)

      await context.db.Post.create({ data: { title: 'plain' } })
      await context.sudo().db.Post.create({ data: { title: 'elevated' } })
      await context.transaction(async (tx) => {
        seen.push(['tx', isSudo(tx)])
        seen.push(['tx-sudo', isSudo(tx.sudo())])
        await tx.sudo().db.Post.create({ data: { title: 'tx-elevated' } })
      })

      expect(seen).toEqual([
        ['hook-plain', false],
        ['after-plain', false],
        ['hook-elevated', true],
        ['after-elevated', true],
        ['tx', false],
        ['tx-sudo', true],
        ['hook-tx-elevated', true],
        ['after-tx-elevated', true],
      ])
    },
    BOOT,
  )

  test(
    'a denied query returns rows under sudo and nothing without it',
    async () => {
      await seed()
      const closed = contextAt(closedConfig(), { userId: 'u1' })

      expect(await closed.db.Post.all()).toEqual([])
      expect((await closed.sudo().db.Post.all()).map((row) => row.title).sort()).toEqual([
        'one',
        'two',
      ])
    },
    BOOT,
  )

  test(
    'a read-denied field is present under sudo and absent without it',
    async () => {
      await seed()
      const closed = contextAt(closedConfig(), { userId: 'u1' })

      const [visible] = await closed
        .sudo()
        .db.Post.where({ title: { equals: 'one' } })
        .all()
      expect(visible).toMatchObject({ title: 'one', secret: 's1' })

      const open = contextAt(
        {
          ...schemaConfig(),
          lists: {
            Post: {
              fields: {
                title: text({ validation: { isRequired: true } }),
                secret: text({ access: { read: () => false } }),
              },
              access: { operation: { query: () => true } },
            },
          },
        },
        { userId: 'u1' },
      )
      const [withheld] = await open.db.Post.where({ title: { equals: 'one' } }).all()
      expect(withheld).toMatchObject({ title: 'one' })
      expect('secret' in withheld).toBe(false)
    },
    BOOT,
  )

  test(
    'a denied count answers under sudo and answers zero without it',
    async () => {
      await seed()
      const closed = contextAt(closedConfig(), { userId: 'u1' })

      expect(await closed.db.Post.aggregate((a) => ({ total: a.count() }))).toEqual({ total: 0 })
      expect(await closed.sudo().db.Post.aggregate((a) => ({ total: a.count() }))).toEqual({
        total: 2,
      })
    },
    BOOT,
  )

  test(
    'the hooks still run, and a required field is still required',
    async () => {
      const ran: string[] = []
      const withHooks: OpenSaasConfig = {
        ...closedConfig(),
        lists: {
          Post: {
            ...closedConfig().lists.Post,
            hooks: {
              resolveInput: ({ resolvedData }) => {
                ran.push('resolveInput')
                return resolvedData
              },
              validate: async () => {
                ran.push('validate')
              },
              beforeOperation: async () => {
                ran.push('beforeOperation')
              },
              afterOperation: async () => {
                ran.push('afterOperation')
              },
            },
          },
        },
      }
      const sudone = contextAt(withHooks, { userId: 'u1' }).sudo()

      expect(await sudone.db.Post.create({ data: { title: 'hooked' } })).toMatchObject({
        title: 'hooked',
      })
      expect(ran).toEqual(['resolveInput', 'validate', 'beforeOperation', 'afterOperation'])

      await expect(sudone.db.Post.create({ data: { secret: 's' } })).rejects.toThrow(
        /Validation failed/,
      )
    },
    BOOT,
  )

  describe('what a sudo context carries', () => {
    test(
      'the same session, storage and Unsafe surface shape as the context it came from',
      async () => {
        const session = { userId: 'u1', role: 'admin' }
        const context = contextAt(schemaConfig(), session)
        const sudone = context.sudo()

        expect(sudone.session).toBe(context.session)
        expect(sudone.storage).toBe(context.storage)
        expect(Object.keys(sudone.unsafe).sort()).toEqual(Object.keys(context.unsafe).sort())
      },
      BOOT,
    )

    test(
      'sudo() chains, and the context it came from is left denied',
      async () => {
        await seed()
        const closed = contextAt(closedConfig(), { userId: 'u1' })

        expect(await closed.sudo().sudo().db.Post.all()).toHaveLength(2)
        expect(await closed.db.Post.all()).toEqual([])
      },
      BOOT,
    )
  })

  test(
    'a plugin runtime is handed a working sudo()',
    async () => {
      await seed()
      let captured: (() => StackContext) | undefined

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async () => {},
        runtime: (_context, sudo) => {
          captured = sudo
          return {}
        },
      }

      const pluginConfig = await config({
        db: { provider: 'postgresql', timestamps: true },
        plugins: [plugin],
        lists: {
          Post: list({
            fields: { title: text({ validation: { isRequired: true } }), secret: text() },
            access: { operation: { query: () => false } },
          }),
        },
      })

      contextAt(pluginConfig, null)

      expect(captured).toBeTypeOf('function')
      expect(await captured!().db.Post.all()).toHaveLength(2)
    },
    BOOT,
  )

  test(
    'a plugin services lookup that finds nothing does not fall through to Object.prototype',
    async () => {
      await seed()

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async () => {},
        runtime: () => ({ ping: () => 'pong' }),
      }

      const pluginConfig = await config({
        db: { provider: 'postgresql', timestamps: true },
        plugins: [plugin],
        lists: {
          Post: list({ fields: { title: text() } }),
        },
      })

      const context = contextAt(pluginConfig, null)

      expect(Object.getPrototypeOf(context.plugins)).toBeNull()
      expect(context.plugins['test-plugin']).toEqual({ ping: expect.any(Function) })
      expect(context.plugins.constructor).toBeUndefined()
      expect(context.plugins.toString).toBeUndefined()
      expect(context.plugins['nonexistent-plugin']).toBeUndefined()
    },
    BOOT,
  )
})
