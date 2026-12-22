import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { config as defineConfig } from '../config/index.js'
import { elevate } from '../context/elevate.js'
import { engineContextOf } from '../context/engine-context.js'
import { singletonRowStored } from '../context/write-target.js'
import { relationship, text } from '../fields/index.js'
import { AccessFilterRecursionError } from '../secured/vocabulary.js'
import { createTestDatabase, type TestDatabase } from './context.js'
import { refusedReads } from './refused-reads.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true }

const app = await defineConfig({
  db: { provider: 'postgresql' },
  lists: {
    Booking: {
      fields: {
        title: text(),
        attendances: relationship({ ref: 'Attendance.booking', many: true }),
      },
      access: {
        operation: {
          ...OPEN,
          query: ({ session }) =>
            session?.role === 'admin' || {
              attendances: { some: { staffId: { equals: String(session?.userId) } } },
            },
        },
      },
    },
    Attendance: {
      fields: { staffId: text(), booking: relationship({ ref: 'Booking.attendances' }) },
      access: {
        operation: {
          ...OPEN,
          query: ({ session }) =>
            session?.role === 'admin' || {
              booking: { some: { title: { equals: String(session?.userId) } } },
            },
        },
      },
    },
    Venue: {
      fields: { name: text(), booking: relationship({ ref: 'Booking' }) },
      access: { operation: OPEN },
    },
    Course: {
      fields: { title: text(), places: relationship({ ref: 'Place.course', many: true }) },
      access: {
        operation: {
          ...OPEN,
          query: async ({ session, context }) => {
            const mine = await elevate(context)
              .db.Place.where({ staffId: { equals: String(session?.userId) } })
              .all()
            return { id: { in: mine.map((place) => String(place.courseId)) } }
          },
        },
      },
    },
    Place: {
      fields: { staffId: text(), course: relationship({ ref: 'Course.places' }) },
      access: {
        operation: { ...OPEN, query: () => ({ course: { some: { title: { not: '' } } } }) },
      },
    },
    Setting: {
      isSingleton: true,
      fields: { label: text() },
      access: { operation: { query: () => true } },
    },
    Hidden: {
      fields: { label: text() },
      access: { operation: { query: () => false } },
    },
  },
})

describe('refusedReads', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(app)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  test('names each list and relation whose access rules throw for this session', async () => {
    const refused = await refusedReads(database.context({ userId: 's1' }))

    expect(refused.map(({ list, relation }) => [list, relation])).toEqual([
      ['Booking', undefined],
      ['Attendance', undefined],
      ['Venue', 'booking'],
    ])
    for (const { error } of refused) expect(error).toBeInstanceOf(AccessFilterRecursionError)
  })

  test('finds nothing for a session whose rules never build the filter', async () => {
    expect(await refusedReads(database.context({ userId: 'a1', role: 'admin' }))).toEqual([])
  })

  test('writes nothing', async () => {
    await refusedReads(database.context({ userId: 'a1', role: 'admin' }))
    expect(await singletonRowStored(engineContextOf(database.context()), 'Setting')).toBe(false)
  })
})
