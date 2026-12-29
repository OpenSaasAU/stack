import { describe, it, expect, beforeEach } from 'vitest'
import { hookPipeline } from './hook-pipeline.js'
import { ValidationError } from '../hooks/index.js'
import { text } from '../fields/index.js'
import type { ListConfig, OpenSaasConfig, TypeInfo } from '../config/types.js'
import type { AccessContext } from '../access/types.js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
function withConfig(listName: string, listConfig: ListConfig<any>) {
  const config: OpenSaasConfig = {
    db: { provider: 'postgresql' },
    lists: { [listName]: listConfig },
  }
  return { listConfig, config }
}

let events: string[]

function makeContext(): AccessContext {
  return {
    session: { userId: 'u1' },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ormHandle: {} as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db: {} as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    storage: {} as any,
    plugins: {},
    _isSudo: false,
    isTransactionBound: false,
    transactionId: undefined,
    _resolveOutputChain: [],
  }
}

function makeListConfig(opts?: {
  listValidateError?: string
  fieldValidateError?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): ListConfig<any> {
  return {
    fields: {
      title: text({
        validation: { isRequired: true },
        hooks: {
          resolveInput: async ({ resolvedData, fieldKey }) => {
            events.push('field:resolveInput')
            const value = resolvedData[fieldKey]
            return typeof value === 'string' ? value.toUpperCase() : value
          },
          validate: async ({ addValidationError }) => {
            events.push('field:validate')
            if (opts?.fieldValidateError) addValidationError(opts.fieldValidateError)
          },
        },
      }),
    },
    access: {
      operation: { query: () => true, create: () => true, update: () => true },
    },
    hooks: {
      resolveInput: async ({ resolvedData }) => {
        events.push('list:resolveInput')
        return resolvedData
      },
      validate: async ({ addValidationError }) => {
        events.push('list:validate')
        if (opts?.listValidateError) addValidationError(opts.listValidateError)
      },
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as ListConfig<any>
}

beforeEach(() => {
  events = []
})

describe('Hook Pipeline — span order', () => {
  it('runs create span phases in order: list resolveInput → field resolveInput → list validate → field validate → field rules', async () => {
    const listConfig = makeListConfig()
    const context = makeContext()

    const { resolvedData } = await hookPipeline.run({
      operation: 'create',
      listName: 'Post',
      ...withConfig('Post', listConfig),
      inputData: { title: 'hi' },
      item: undefined,
      context,
    })

    expect(events).toEqual([
      'list:resolveInput',
      'field:resolveInput',
      'list:validate',
      'field:validate',
    ])
    expect(events.indexOf('list:resolveInput')).toBeLessThan(events.indexOf('field:resolveInput'))
    expect(events.indexOf('field:resolveInput')).toBeLessThan(events.indexOf('list:validate'))
    expect(events.indexOf('list:validate')).toBeLessThan(events.indexOf('field:validate'))
    expect(resolvedData).toEqual({ title: 'HI' })
  })

  it('runs update span phases in order and passes the existing item through', async () => {
    const listConfig = makeListConfig()
    const context = makeContext()
    const existing = { id: '1', title: 'old' }

    const { resolvedData } = await hookPipeline.run({
      operation: 'update',
      listName: 'Post',
      ...withConfig('Post', listConfig),
      inputData: { title: 'new' },
      item: existing,
      context,
    })

    expect(events).toEqual([
      'list:resolveInput',
      'field:resolveInput',
      'list:validate',
      'field:validate',
    ])
    expect(resolvedData).toEqual({ title: 'NEW' })
  })
})

describe('Hook Pipeline — create defaults', () => {
  it('fills a default after resolveInput and before validate, so validate sees the stored value', async () => {
    const seen: Record<string, unknown> = {}
    const listConfig: ListConfig<TypeInfo> = {
      fields: { status: text({ defaultValue: 'draft' }) },
      hooks: {
        resolveInput: async ({ resolvedData }) => {
          seen.resolveInput = resolvedData.status
          return resolvedData
        },
        validate: async (args) => {
          if (args.operation === 'create') seen.validate = args.resolvedData.status
        },
      },
    }

    await hookPipeline.run({
      operation: 'create',
      listName: 'Post',
      ...withConfig('Post', listConfig),
      inputData: {},
      item: undefined,
      context: makeContext(),
    })

    expect(seen).toEqual({ resolveInput: undefined, validate: 'draft' })
  })
})

describe('Hook Pipeline — validation throws (NOT silent)', () => {
  it('throws ValidationError when a list validate hook calls addValidationError', async () => {
    const listConfig = makeListConfig({ listValidateError: 'list says no' })
    const context = makeContext()

    await expect(
      hookPipeline.run({
        operation: 'create',
        listName: 'Post',
        ...withConfig('Post', listConfig),
        inputData: { title: 'hi' },
        item: undefined,
        context,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(events).not.toContain('field:validate')
  })

  it('throws ValidationError when a field validate hook calls addValidationError', async () => {
    const listConfig = makeListConfig({ fieldValidateError: 'field says no' })
    const context = makeContext()

    await expect(
      hookPipeline.run({
        operation: 'create',
        listName: 'Post',
        ...withConfig('Post', listConfig),
        inputData: { title: 'hi' },
        item: undefined,
        context,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(events).toContain('field:validate')
  })

  it('throws ValidationError when a built-in field rule (isRequired) fails', async () => {
    const listConfig = makeListConfig()
    const context = makeContext()

    await expect(
      hookPipeline.run({
        operation: 'create',
        listName: 'Post',
        ...withConfig('Post', listConfig),
        inputData: {},
        item: undefined,
        context,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(events).toContain('list:validate')
    expect(events).toContain('field:validate')
  })
})

describe('Hook Pipeline — resolvedData threading', () => {
  it('returns the transformed resolvedData merged with list-level resolveInput changes', async () => {
    const context = makeContext()
    const listConfig = {
      fields: {
        title: text({
          hooks: {
            resolveInput: async ({ resolvedData, fieldKey }) => {
              const value = resolvedData[fieldKey]
              return typeof value === 'string' ? value.toUpperCase() : value
            },
          },
        }),
        slug: text(),
      },
      access: { operation: { query: () => true, create: () => true } },
      hooks: {
        resolveInput: async ({ resolvedData }) => ({ ...resolvedData, slug: 'auto-slug' }),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as ListConfig<any>

    const { resolvedData } = await hookPipeline.run({
      operation: 'create',
      listName: 'Post',
      ...withConfig('Post', listConfig),
      inputData: { title: 'hello' },
      item: undefined,
      context,
    })

    expect(resolvedData).toEqual({ title: 'HELLO', slug: 'auto-slug' })
  })
  it('keeps a resolveInput that mutates resolvedData in place off the caller input', async () => {
    const listConfig = {
      fields: { title: text() },
      hooks: {
        resolveInput: async ({ resolvedData }: { resolvedData: Record<string, unknown> }) => {
          resolvedData.title = 'set-by-hook'
          return resolvedData
        },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as ListConfig<any>
    const inputData: Record<string, unknown> = { title: 'x' }

    const { resolvedData } = await hookPipeline.run({
      operation: 'create',
      listName: 'Post',
      ...withConfig('Post', listConfig),
      inputData,
      item: undefined,
      context: makeContext(),
    })

    expect(resolvedData.title).toBe('set-by-hook')
    expect(inputData).toEqual({ title: 'x' })
  })
})

describe('Hook Pipeline — multi-column fields', () => {
  const listConfig = {
    fields: {
      price: {
        type: 'money',
        getContractField: () => ({
          kind: 'columns',
          columns: [
            { name: 'amt', type: { pack: 'pg', type: 'int' }, nullable: true },
            { name: 'cur', type: { pack: 'pg', type: 'text' }, nullable: true },
          ],
        }),
        getColumnNames: () => ['amt', 'cur'],
        assembleColumns: (_key: string, row: Record<string, unknown>) => ({
          amt: row.amt,
          cur: row.cur,
        }),
        splitColumns: (_key: string, value: unknown) => {
          const v = value as { amt: number; cur: string }
          return { amt: v.amt, cur: v.cur }
        },
      },
    },
  } as unknown as ListConfig<any> // eslint-disable-line @typescript-eslint/no-explicit-any

  it('keeps the logical key in resolvedData and returns the physical columns as splitData', async () => {
    const { resolvedData, splitData } = await hookPipeline.run({
      operation: 'create',
      listName: 'Pay',
      ...withConfig('Pay', listConfig),
      inputData: { price: { amt: 5, cur: 'AUD' } },
      item: undefined,
      context: makeContext(),
    })

    expect(resolvedData).toEqual({ price: { amt: 5, cur: 'AUD' } })
    expect(splitData).toEqual({ amt: 5, cur: 'AUD' })
  })
})
