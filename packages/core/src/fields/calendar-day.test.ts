import { afterAll, beforeAll, describe, it, expect, expectTypeOf, vi } from 'vitest'
import { calendarDay } from './index.js'
import { generateZodSchema, validateWithZod } from '../validation/schema.js'
import { getContext } from '../context/index.js'
import { engineContextOf } from '../context/engine-context.js'
import { createTestContext } from '../testing/index.js'
import type { TestContext } from '../testing/index.js'
import type { AccessContext } from '../access/types.js'
import type { FieldConfig, TypeDescriptor } from '../config/types.js'
import type { OpenSaasConfig } from '../config/types.js'

describe('calendarDay field (YYYY-MM-DD string end-to-end)', () => {
  let harness: TestContext
  let accessContext: AccessContext

  beforeAll(async () => {
    harness = await createTestContext({
      db: { provider: 'postgresql' },
      lists: { Event: { fields: { startsOn: calendarDay() } } },
    })
    accessContext = engineContextOf(harness.context)
  })

  afterAll(async () => {
    await harness.close()
  })

  describe('the TypeScript face', () => {
    it('reads and writes as string (not Date), driving the row and input types', () => {
      const field = calendarDay()
      expect(field.outputType).toBe('string')
      expect(field.inputType).toBe('string')
    })

    it('declares the same face when required', () => {
      const field = calendarDay({ validation: { isRequired: true } })
      expect(field.outputType).toBe('string')
      expect(field.inputType).toBe('string')
    })

    it('type-level: the declared face is a plain type string, never a Date', () => {
      const field = calendarDay()
      expectTypeOf(field.outputType).toEqualTypeOf<TypeDescriptor | undefined>()
      expect(field.outputType).toBe('string')
      // @ts-expect-error - the declared face is 'string', never 'Date'
      const _notDate: 'Date' = field.outputType
      void _notDate
    })
  })

  describe('the stored column (a date column under a string face)', () => {
    const config: OpenSaasConfig = { db: { provider: 'postgresql' }, lists: {} }

    it('stores a dateTime column with a native date type', () => {
      const field = calendarDay({ validation: { isRequired: true } })
      expect(field.getContractField?.('startsOn', 'Event', config)).toEqual({
        kind: 'column',
        name: 'startsOn',
        type: { pack: 'pg', type: 'dateTime' },
        nativeType: 'date',
        nullable: false,
      })
    })

    it('is nullable when not required', () => {
      const field = calendarDay()
      expect(field.getContractField?.('startsOn', 'Event', config)).toMatchObject({
        nullable: true,
      })
    })
  })

  describe('filter condition (compares on the string, not a Date, #1437)', () => {
    const config: OpenSaasConfig = { db: { provider: 'postgresql' }, lists: {} }

    it('produces a string comparison value', () => {
      const field = calendarDay()
      const condition = field
        .getFilterSpec?.('startsOn', 'Event', config)
        ?.toCondition('eq', '2025-01-15')
      expect(condition).toEqual({ startsOn: { equals: '2025-01-15' } })
    })

    it('degrades to free text on a malformed value', () => {
      const field = calendarDay()
      expect(
        field.getFilterSpec?.('startsOn', 'Event', config)?.toCondition('eq', 'not-a-date'),
      ).toBeNull()
    })

    it('degrades to free text on an out-of-range month the regex alone cannot catch', () => {
      const field = calendarDay()
      expect(
        field.getFilterSpec?.('startsOn', 'Event', config)?.toCondition('eq', '2025-13-01'),
      ).toBeNull()
    })
  })

  describe('write validation (YYYY-MM-DD string only)', () => {
    const fields: Record<string, FieldConfig> = {
      startsOn: calendarDay({ validation: { isRequired: true } }),
    }

    it('accepts a valid YYYY-MM-DD string on create', () => {
      const result = validateWithZod({ startsOn: '2025-01-15' }, fields, 'create')
      expect(result.success).toBe(true)
    })

    it('rejects a malformed string with a clear message', () => {
      const result = validateWithZod({ startsOn: '15/01/2025' }, fields, 'create')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errors).toHaveProperty('startsOn')
        expect(result.errors.startsOn).toMatch(/YYYY-MM-DD/)
      }
    })

    it('rejects a Date instance — the column takes the string as-is, never a Date (#1437)', () => {
      const result = validateWithZod(
        { startsOn: new Date('2025-01-15T00:00:00.000Z') } as unknown as Record<string, unknown>,
        fields,
        'create',
      )
      expect(result.success).toBe(false)
    })

    it('zod schema for the field validates the YYYY-MM-DD shape', () => {
      const schema = generateZodSchema(fields, 'create')
      expect(schema.safeParse({ startsOn: '2025-12-31' }).success).toBe(true)
      expect(schema.safeParse({ startsOn: 'nope' }).success).toBe(false)
    })
  })

  describe('no write transform — the string reaches the column as-is (#1437)', () => {
    it('declares no resolveInput hook', () => {
      const field = calendarDay()
      expect(field.hooks?.resolveInput).toBeUndefined()
    })
  })

  describe('read transform (resolveOutput returns a YYYY-MM-DD string)', () => {
    function readValue(value: unknown): unknown {
      const field = calendarDay()
      const hook = field.hooks?.resolveOutput
      if (!hook) throw new Error('calendarDay must define a resolveOutput hook')
      return hook({
        operation: 'query',
        value,
        item: {},
        listKey: 'Event',
        fieldName: 'startsOn',
        context: accessContext,
      })
    }

    it('formats a Date (Postgres/MySQL @db.Date) to YYYY-MM-DD', () => {
      expect(readValue(new Date('2025-01-15T00:00:00.000Z'))).toBe('2025-01-15')
    })

    it('is timezone-safe — a late-UTC Date does not drift a day', () => {
      expect(readValue(new Date('2025-01-15T23:59:59.999Z'))).toBe('2025-01-15')
    })

    it('passes through an already-formatted string (SQLite TEXT)', () => {
      expect(readValue('2025-01-15')).toBe('2025-01-15')
    })

    it('takes the date-only prefix of a full ISO string (SQLite TEXT)', () => {
      expect(readValue('2025-01-15T00:00:00.000Z')).toBe('2025-01-15')
    })

    it('passes null/undefined through unchanged', () => {
      expect(readValue(null)).toBeNull()
      expect(readValue(undefined)).toBeUndefined()
    })
  })

  describe('user-provided hooks are preserved', () => {
    it('merges a user resolveOutput over the default (last wins)', () => {
      const field = calendarDay({
        hooks: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test hook
          resolveOutput: ({ value }: { value: any }) => `custom:${value}`,
        },
      })
      const hook = field.hooks?.resolveOutput
      if (!hook) throw new Error('calendarDay must define a resolveOutput hook')
      expect(
        hook({
          operation: 'query',
          value: '2025-01-15',
          item: {},
          listKey: 'Event',
          fieldName: 'startsOn',
          context: accessContext,
        }),
      ).toBe('custom:2025-01-15')
    })
  })

  describe('end-to-end via context.db.*.create/update (mocked ORM, #1437)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock Prisma client
    let mockPrisma: any

    function buildConfig(): OpenSaasConfig {
      const event: Record<string, unknown> = {
        where: vi.fn(() => event),
        first: vi.fn(),
        create: vi.fn(),
        updateFirst: vi.fn(),
        deleteFirst: vi.fn(),
        all: vi.fn(),
        aggregate: vi.fn(),
      }
      mockPrisma = { Event: event }
      return {
        db: { provider: 'postgresql' },
        lists: {
          Event: {
            fields: {
              startsOn: calendarDay({ validation: { isRequired: true } }),
            },
            access: {
              operation: {
                query: () => true,
                create: () => true,
                update: () => true,
                delete: () => true,
              },
            },
          },
        },
      }
    }

    it('create: a YYYY-MM-DD string reaches Prisma unchanged, not a Date', async () => {
      const config = buildConfig()
      mockPrisma.Event.create.mockResolvedValue({ id: '1', startsOn: '2025-01-15' })
      const context = await getContext(config, mockPrisma, null)

      await context.db.Event.create({ data: { startsOn: '2025-01-15' } })

      expect(mockPrisma.Event.create).toHaveBeenCalledTimes(1)
      const written = mockPrisma.Event.create.mock.calls[0][0]
      expect(written.startsOn).toBe('2025-01-15')
    })

    it('update: a YYYY-MM-DD string reaches Prisma unchanged, not a Date', async () => {
      const config = buildConfig()
      const existing = { id: '1', startsOn: '2025-01-15' }
      mockPrisma.Event.first.mockResolvedValue(existing)
      mockPrisma.Event.updateFirst.mockResolvedValue({ ...existing, startsOn: '2025-02-20' })
      const context = await getContext(config, mockPrisma, null)

      await context.db.Event.update({
        where: { id: '0190a1b2-c3d4-7e5f-8a6b-1c2d3e4f5a6b' },
        data: { startsOn: '2025-02-20' },
      })

      expect(mockPrisma.Event.updateFirst).toHaveBeenCalledTimes(1)
      const written = mockPrisma.Event.updateFirst.mock.calls[0][0]
      expect(written.startsOn).toBe('2025-02-20')
    })

    it('the read result is still normalised back to a YYYY-MM-DD string', async () => {
      const config = buildConfig()
      mockPrisma.Event.create.mockResolvedValue({
        id: '1',
        startsOn: new Date('2025-01-15T00:00:00.000Z'),
      })
      const context = await getContext(config, mockPrisma, null)

      const result = await context.db.Event.create({ data: { startsOn: '2025-01-15' } })

      expect(result?.startsOn).toBe('2025-01-15')
    })
  })
})
