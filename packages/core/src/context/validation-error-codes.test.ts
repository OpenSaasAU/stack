import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { config as defineConfig } from '../config/index.js'
import type { OpenSaasConfig } from '../config/types.js'
import { text } from '../fields/index.js'
import { ValidationError } from '../hooks/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const config: OpenSaasConfig = await defineConfig({
  db: { provider: 'postgresql' },
  lists: {
    Term: {
      fields: {
        name: text({
          hooks: {
            validate: ({ operation, addValidationError }) => {
              if (operation === 'update')
                addValidationError('Name is taken', { code: 'NAME_TAKEN' })
            },
          },
        }),
        notes: text(),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
      hooks: {
        validate: async (args) => {
          if (args.operation === 'delete') {
            args.addValidationError('The term is frozen', { code: 'TERM_FROZEN' })
            args.addValidationError('The term is still frozen', { code: 'TERM_FROZEN' })
            args.addValidationError('The term has classes', { code: 'TERM_IN_USE' })
          }
          if (args.operation === 'create' && args.resolvedData.notes === 'uncoded') {
            args.addValidationError('Notes are not allowed')
          }
        },
      },
    },
  },
})

describe('a code on a validation error', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  const db = () => database.context(null).db

  const createTerm = async () => {
    const term = await db().Term.create({ data: { name: 'Term 1' } })
    if (term === null) throw new Error('the term was not created')
    return term
  }

  const refusal = async (write: Promise<unknown>): Promise<ValidationError> => {
    const error = await write.then(
      () => undefined,
      (reason: unknown) => reason,
    )
    if (!(error instanceof ValidationError)) throw new Error('the write was not refused')
    return error
  }

  test('a list validate hook gives each distinct code once and keeps every message', async () => {
    const term = await createTerm()

    const error = await refusal(db().Term.delete({ where: { id: term.id } }))

    expect(error.codes).toEqual(['TERM_FROZEN', 'TERM_IN_USE'])
    expect(error.errors).toEqual([
      'The term is frozen',
      'The term is still frozen',
      'The term has classes',
    ])
  })
  test('a field validate hook gives its code alongside its field error', async () => {
    const term = await createTerm()

    const error = await refusal(
      db().Term.update({ where: { id: term.id }, data: { name: 'Term 2' } }),
    )

    expect(error.codes).toEqual(['NAME_TAKEN'])
    expect(error.fieldErrors).toEqual({ name: 'Name is taken' })
  })

  test('a refusal without a code has none', async () => {
    const error = await refusal(db().Term.create({ data: { name: 'Term 3', notes: 'uncoded' } }))

    expect(error.codes).toEqual([])
  })
})
