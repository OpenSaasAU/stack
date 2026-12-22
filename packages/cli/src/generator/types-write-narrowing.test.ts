import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import {
  calendarDay,
  checkbox,
  decimal,
  json,
  password,
  relationship,
  select,
  text,
  timestamp,
} from '@opensaas/stack-core/fields'
import {
  CONSUMER_PRELUDE,
  emitTypeFixture,
  type TypeFixture,
} from '../../tests/emit-type-fixture.js'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        name: text({ validation: { isRequired: true } }),
        events: relationship({ ref: 'Event.owner', many: true }),
      },
    },
    Event: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        day: calendarDay(),
        outcome: select({ options: [{ label: 'Won', value: 'won' }] }),
        opensOn: calendarDay({ validation: { isRequired: true }, defaultValue: '2026-01-01' }),
        balance: decimal({ defaultValue: '0', validation: { isRequired: true } }),
        sentAt: timestamp({ defaultValue: { kind: 'now' } }),
        meta: json(),
        secret: password(),
        active: checkbox({ defaultValue: false }),
        status: select({
          options: [
            { label: 'Draft', value: 'draft' },
            { label: 'Live', value: 'live' },
          ],
          defaultValue: 'draft',
          db: { type: 'enum' },
        }),
        owner: relationship({ ref: 'User.events' }),
        tickets: relationship({ ref: 'Ticket.event', many: true }),
      },
    },
    Ticket: {
      fields: {
        event: relationship({ ref: 'Event.tickets' }),
        holder: relationship({ ref: 'User' }),
      },
    },
    Booking: {
      fields: {
        host: relationship({ ref: 'User', db: { isNullable: false } }),
      },
    },
  },
}

describe('write-path narrowing over the emitted contract', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    fixture = await emitTypeFixture('write-narrowing', config)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('accepts every valid write and rejects the narrowed ones', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context, EventCreateInput, EventUpdateInput } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // A required column with no default is required; everything else is optional.
  await context.db.Event.create({ data: { title: 't' } })

  // @ts-expect-error \`title\` is non-nullable with no default
  await context.db.Event.create({ data: { day: '2026-01-01' } })

  // \`calendarDay\` declares a \`string\` input override; the codec would take more.
  await context.db.Event.create({ data: { title: 't', day: '2026-01-01' } })

  // @ts-expect-error a Date is not a calendarDay input
  await context.db.Event.create({ data: { title: 't', day: new Date() } })

  // A native enum column is its own value union, from the contract.
  await context.db.Event.create({ data: { title: 't', status: 'live' } })

  // @ts-expect-error 'archived' is not one of the declared options
  await context.db.Event.create({ data: { title: 't', status: 'archived' } })

  // \`connect\` on the foreign-key-owning side, and the column itself (ADR-0050).
  await context.db.Event.create({ data: { title: 't', owner: { connect: { id: 'u1' } } } })
  await context.db.Event.create({ data: { title: 't', ownerId: 'u1' } })

  // @ts-expect-error the primary key is system-filled and never writable
  await context.db.Event.create({ data: { title: 't', id: 'e1' } })

  // @ts-expect-error \`createdAt\` carries a database default and is never writable
  await context.db.Event.create({ data: { title: 't', createdAt: '2026-01-01T00:00:00Z' } })

  // @ts-expect-error \`updatedAt\` is filled by an ORM-side generator and is never writable
  await context.db.Event.create({ data: { title: 't', updatedAt: '2026-01-01T00:00:00Z' } })

  await context.db.Event.update({ where: { id: 'e1' }, data: { day: null, outcome: null } })
  await context.db.Event.where({ day: { equals: null }, outcome: null }).all()

  // @ts-expect-error a non-nullable calendarDay refuses null
  await context.db.Event.update({ where: { id: 'e1' }, data: { opensOn: null } })

  const event = await context.db.Event.first()
  // @ts-expect-error a nullable calendarDay reads as \`string | null\`
  event!.day.slice(0, 4)
  event!.opensOn.slice(0, 4)
  assertType<Exact<NonNullable<typeof event>['outcome'], 'won' | null>>()

  await context.db.Event.create({ data: { title: 't', balance: '10', sentAt: '2026-01-01T00:00:00Z' } })
  await context.db.Event.update({ where: { id: 'e1' }, data: { balance: '10', sentAt: '2026-01-01T00:00:00Z' } })

  // Update is partial, and keeps every narrowing create has.
  await context.db.Event.update({ where: { id: 'e1' }, data: { day: '2026-01-02' } })

  // @ts-expect-error a Date is not a calendarDay input on update either
  await context.db.Event.update({ where: { id: 'e1' }, data: { day: new Date() } })

  // @ts-expect-error \`titel\` is not a column on this list
  await context.db.Event.update({ where: { id: 'e1' }, data: { titel: 't' } })

  // A write targets a row by identity. The engine lowers \`id\` alone into the
  // write's predicate, so a secondary column is refused here rather than
  // selecting nothing at runtime.
  // @ts-expect-error a write is targeted by \`id\`, not by another column
  await context.db.Event.update({ where: { title: 't' }, data: { day: '2026-01-02' } })

  // @ts-expect-error \`id\` is required — an empty \`where\` targets no row
  await context.db.Event.delete({ where: {} })

  // @ts-expect-error a write is targeted by \`id\`, not by another column
  await context.db.Event.delete({ where: { title: 't' } })
}

// The standalone export and the terminal's parameter are the same type (#608).
declare const create: EventCreateInput
declare const update: EventUpdateInput
assertType<Exact<Parameters<Context['db']['Event']['create']>[0]['data'], EventCreateInput>>()

void run
void create
void update
`)

    expect(output).toBe('')
  })

  it('admits silent denial at every write terminal', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context, Event } from './.opensaas/types.ts'

type Created = Awaited<ReturnType<Context['db']['Event']['create']>>
type Found = Awaited<ReturnType<Context['db']['Event']['all']>>

declare const context: Context
declare const created: Created
declare const found: Found

// A denied create returns null rather than throwing, so the caller must check.
const maybeCreated: Event | null = created
// @ts-expect-error a denied create is null
const alwaysCreated: Event = created

// A denied read of many is an empty array, not an array of nulls.
const alwaysFound: Event[] = found

// The per-item batch terminals are gone: a multi-row write is authored
// explicitly inside \`context.transaction\` (ADR-0050).
// @ts-expect-error createMany left the surface
void context.db.Event.createMany
// @ts-expect-error updateMany left the surface
void context.db.Event.updateMany

void maybeCreated
void alwaysCreated
void alwaysFound
`)

    expect(output).toBe('')
  })

  it('refuses every nested-write spelling in a payload', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // ADR-0050: a relation takes \`connect\` on the foreign-key-owning side and
  // \`null\` to clear it. Every other nested spelling is gone from the payload,
  // and each marker below is the compile error that says so.
  await context.db.Event.create({
    data: {
      title: 't',
      // @ts-expect-error nested create
      owner: { create: { name: 'u' } },
    },
  })

  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error nested update
      owner: { update: { where: { id: 'u1' }, data: { name: 'u' } } },
    },
  })

  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error nested delete
      owner: { delete: true },
    },
  })

  await context.db.Event.create({
    data: {
      title: 't',
      // @ts-expect-error nested connectOrCreate
      owner: { connectOrCreate: { where: { id: 'u1' }, create: { name: 'u' } } },
    },
  })

  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error nested set
      owner: { set: [{ id: 'u1' }] },
    },
  })

  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error nested updateMany
      owner: { updateMany: { where: {}, data: { name: 'u' } } },
    },
  })

  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error nested deleteMany
      owner: { deleteMany: {} },
    },
  })
}

void run
`)

    expect(output).toBe('')
  })

  it('offers connect only where the foreign key lives', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // The foreign-key-owning side takes it.
  await context.db.Event.update({ where: { id: 'e1' }, data: { owner: { connect: { id: 'u1' } } } })

  // The inverse side does not: \`User.events\` is keyed by \`Event.ownerId\`, so
  // linking through it is N updates against \`Event\` (ADR-0050).
  await context.db.User.update({
    where: { id: 'u1' },
    data: {
      // @ts-expect-error \`events\` is the inverse — the foreign key lives on Event
      events: { connect: { id: 'e1' } },
    },
  })

  // Across a junction the rule is the same seen from its commonest angle: an
  // edge is a row of \`Ticket\`, created under that list's own access.
  await context.db.Event.update({
    where: { id: 'e1' },
    data: {
      // @ts-expect-error a junction edge is a Ticket row, not a connect on Event
      tickets: { connect: { id: 't1' } },
    },
  })

  await context.db.Ticket.create({
    data: { event: { connect: { id: 'e1' } }, holder: { connect: { id: 'u1' } } },
  })

  // Clearing an edge is \`null\` on the same field, never a \`disconnect\`.
  await context.db.Event.update({ where: { id: 'e1' }, data: { owner: null } })
}

void run
`)

    expect(output).toBe('')
  })

  it('reads a required to-one as | null all the same', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context, User } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // ADR-0058: arity decides, not the column. \`host\`'s foreign key is
  // non-nullable, and the included row is still \`| null\` — the Access Filter
  // can scope it away even when the database cannot.
  const rows = await context.db.Booking.include('host').all()
  assertType<Exact<(typeof rows)[number]['host'], User | null>>()

  // …and the write side still requires it.
  await context.db.Booking.create({ data: { host: { connect: { id: 'u1' } } } })

  // @ts-expect-error \`host\` is non-nullable with no default
  await context.db.Booking.create({ data: {} })
}

void run
`)

    expect(output).toBe('')
  })

  it('refuses the pre-ADR-0052 spelling of StackContext', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { StackContext } from '@opensaas/stack-core'
import type { DB } from './.opensaas/types.ts'

type Current = StackContext<DB>

// @ts-expect-error the first parameter is the secured \`db\` surface, not the client
type Stale = StackContext<{ post: object; $connect: () => Promise<void> }>

declare const current: Current
declare const stale: Stale
void current
void stale
`)

    expect(output).toBe('')
  })

  it('reads a password column through its output override', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Event } from './.opensaas/types.ts'
import type { HashedPassword } from '@opensaas/stack-core/internal'

// ADR-0029: a field may read differently from its column. The contract knows
// only the codec (text); the remainder carries the override.
assertType<Exact<Event['secret'], HashedPassword | null>>()
assertType<Exact<Event['active'], boolean>>()
assertType<Exact<Event['status'], 'draft' | 'live'>>()
`)

    expect(output).toBe('')
  })
})
