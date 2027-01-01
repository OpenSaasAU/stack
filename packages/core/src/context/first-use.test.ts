import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'
import {
  getContext,
  OrmHandleUnresolvableError,
  requireOrmHandle,
  TransactionOrmHandleError,
  type OrmRoot,
} from './index.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      User: { fields: { name: text() }, access: { operation: OPEN } },
      Post: { fields: { title: text() }, access: { operation: OPEN } },
      Tag: { fields: { label: text() }, access: { operation: OPEN } },
    },
  }
}

function watched(orm: OrmRoot, reached: string[]): OrmRoot {
  return new Proxy(orm, {
    get(root, namespaceName) {
      const namespace: unknown = Reflect.get(root, namespaceName, root)
      if (typeof namespace !== 'object' || namespace === null) return namespace
      return new Proxy(namespace, {
        get(collections, listKey) {
          if (typeof listKey === 'string') reached.push(listKey)
          return Reflect.get(collections, listKey, collections)
        },
      })
    },
  })
}

describe('a list is set up on first use', () => {
  const config = schemaConfig()
  const reached: string[] = []
  let harness: TestContext
  let client: TestContext['client']

  function openContext() {
    return getContext(
      config,
      requireOrmHandle(config, client.orm),
      { userId: 'u1' },
      undefined,
      false,
      undefined,
      undefined,
      client,
    )
  }

  beforeAll(async () => {
    harness = await createTestContext(config)
    const orm = watched(harness.client.orm, reached)
    client = new Proxy(harness.client, {
      get(target, member) {
        if (member === 'orm') return orm
        if (member === 'transaction') {
          const transaction: TestContext['client']['transaction'] = (run, options) =>
            target.transaction(
              (tx) =>
                run(
                  new Proxy(tx, {
                    get: (scope, key) =>
                      key === 'orm' ? watched(scope.orm, reached) : Reflect.get(scope, key, scope),
                  }),
                ),
              options,
            )
          return transaction
        }
        return Reflect.get(target, member, target)
      },
    })
    openContext()
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(() => {
    reached.length = 0
  })

  test('a later context on the same client reaches no collection until a list is used', async () => {
    const context = openContext()
    expect(reached).toEqual([])

    await context.db.User.all()
    expect(new Set(reached)).toEqual(new Set(['User']))
  })

  test('a write reaches only the collection it writes, inside its transaction too', async () => {
    const created = await openContext().db.Post.create({ data: { title: 'a' } })
    expect(created).not.toBeNull()
    expect(new Set(reached)).toEqual(new Set(['Post']))
  })

  test('a client missing a list is refused before the list is used, every time', () => {
    const extra = schemaConfig()
    extra.lists.Absent = { fields: { name: text() }, access: { operation: OPEN } }

    expect(() => requireOrmHandle(extra, client.orm)).toThrow(OrmHandleUnresolvableError)
    expect(() => requireOrmHandle(extra, client.orm)).toThrow(OrmHandleUnresolvableError)
    expect(() => requireOrmHandle(config, client.orm)).not.toThrow()
  })

  test('a transaction missing a collection refuses the write rather than run it unbound', async () => {
    const unbound: TestContext['client'] = new Proxy(harness.client, {
      get(target, member) {
        if (member !== 'transaction') return Reflect.get(target, member, target)
        const transaction: TestContext['client']['transaction'] = (run, options) =>
          target.transaction(
            (tx) =>
              run(
                new Proxy(tx, {
                  get: (scope, key) =>
                    key === 'orm' ? { public: {} } : Reflect.get(scope, key, scope),
                }),
              ),
            options,
          )
        return transaction
      },
    })
    const context = getContext(
      config,
      requireOrmHandle(config, unbound.orm),
      { userId: 'u1' },
      undefined,
      false,
      undefined,
      undefined,
      unbound,
    )

    await expect(context.db.Tag.create({ data: { label: 'a' } })).rejects.toBeInstanceOf(
      TransactionOrmHandleError,
    )
    expect(await harness.context.db.Tag.all()).toEqual([])
  })
})
