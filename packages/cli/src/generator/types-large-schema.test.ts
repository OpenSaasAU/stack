import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ListConfig, OpenSaasConfig } from '@opensaas/stack-core'
import {
  checkbox,
  integer,
  json,
  relationship,
  text,
  timestamp,
  virtual,
} from '@opensaas/stack-core/fields'
import {
  CONSUMER_PRELUDE,
  emitTypeFixture,
  type TypeFixture,
} from '../../tests/emit-type-fixture.js'

const LIST_COUNT = 20

function buildLargeSchemaConfig(): OpenSaasConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig is generic over per-list TypeInfo
  const lists: Record<string, ListConfig<any>> = {
    Tenant: {
      fields: {
        name: text({ validation: { isRequired: true } }),
        createdAt: timestamp(),
      },
    },
    Settings: {
      isSingleton: true,
      fields: {
        siteName: text({ defaultValue: 'Fixture' }),
      },
    },
    Placement: {
      fields: {
        note: text(),
        membership: relationship({ ref: 'Membership' }),
        label: virtual({
          type: 'string',
          needs: {
            membership: { role: true, tenant: ['name', 'from_Membership_tenant'] },
            from_Seat_placement: true,
          },
          hooks: { resolveOutput: ({ item }) => `${item.id}` },
        }),
      },
    },
    Seat: {
      fields: { row: text(), placement: relationship({ ref: 'Placement' }) },
    },
    Membership: {
      fields: {
        role: text(),
        tenant: relationship({ ref: 'Tenant' }),
        owner: virtual({
          type: 'string',
          needs: ['tenant'],
          hooks: { resolveOutput: ({ item }) => `${item.tenantId ?? ''}` },
        }),
      },
    },
  }

  for (let i = 0; i < LIST_COUNT; i++) {
    const listName = `Model${i}`
    const previousListName = i === 0 ? null : `Model${i - 1}`
    const hasNext = i < LIST_COUNT - 1

    lists[listName] = {
      fields: {
        title: text({ validation: { isRequired: true } }),
        code: text(),
        priority: integer(),
        active: checkbox({ defaultValue: false }),
        metaA: json(),
        metaB: json(),
        summary: virtual({
          type: 'string',
          needs: ['title'],
          hooks: { resolveOutput: ({ item }) => `${item.title}` },
        }),
        tenant: relationship({ ref: 'Tenant' }),
        ...(previousListName
          ? { previous: relationship({ ref: `${previousListName}.next`, many: false }) }
          : {}),
        ...(hasNext ? { next: relationship({ ref: `Model${i + 1}.previous`, many: true }) } : {}),
      },
    }
  }

  return { db: { provider: 'postgresql' }, lists }
}

describe('the generated bundle for a 25-list schema', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    fixture = await emitTypeFixture('large-schema', buildLargeSchemaConfig())
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it(
    'type-checks against the emitted contract, with the app-facing names intact',
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import type {
  BaseContext,
  Context,
  Model0,
  Model0CreateInput,
  Model0UpdateInput,
  TransactionContext,
} from './.opensaas/types.ts'
import type { Lists } from './.opensaas/lists.ts'

declare const context: Context
declare const base: BaseContext
declare const tx: TransactionContext

// PRD user story 10: these names survive the migration.
declare const row: Model0
declare const create: Model0CreateInput
declare const update: Model0UpdateInput
type Info = Lists.Model0.TypeInfo

assertType<Exact<Info['key'], 'Model0'>>()
assertType<Exact<Info['output'], Model0>>()
declare const stored: Info['item']
void stored.title
// @ts-expect-error a hook runs before a computed value exists, so its row has none
void stored.summary
void row.summary
assertType<Exact<Info['inputs']['create'], Model0CreateInput>>()
assertType<Exact<Info['inputs']['update'], Model0UpdateInput>>()

async function run() {
  // The self-referential \`sudo()\` over a 25-list \`DB\` is what used to hit TS2589.
  const sudoed = context.sudo()
  const one = await sudoed.db.Model0.where({ id: '1' }).first()
  const many = await context.db.Model10.include('previous').include('next').all()
  const made = await context.db.Model5.create({
    data: { title: 't', code: 'c', tenant: { connect: { id: 't1' } } },
  })
  void one
  void many
  void made
  void base.db
  void tx.db
}

void run
void row
void create
void update
`)

      expect(output).toBe('')
    },
  )

  it('types an included to-one as | null and a to-many as []', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context, Model0, Model1, Tenant } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const rows = await context.db.Model1.include('previous').include('tenant').all()
  // ADR-0058: arity decides, not the column. \`tenant\` and \`previous\` are both
  // to-one, so both read \`| null\` however their foreign key is declared.
  assertType<Exact<(typeof rows)[number]['previous'], Model0 | null>>()
  assertType<Exact<(typeof rows)[number]['tenant'], Tenant | null>>()

  const withMany = await context.db.Model0.include('next').all()
  assertType<Exact<(typeof withMany)[number]['next'], Model1[]>>()

  // A relation the caller did not name is optional, not present (ADR-0043).
  const bare = await context.db.Model1.all()
  assertType<Exact<(typeof bare)[number]['previous'], Model0 | null | undefined>>()

  // A nested include narrows one hop further and keeps the same arity rule.
  const nested = await context.db.Model1.include('previous', (previous) =>
    previous.include('next'),
  ).all()
  const nestedToOne: Model0 | null = nested[0].previous
  // @ts-expect-error the nested to-one is \`| null\` too
  const nestedNotNull: Model0 = nested[0].previous
  const nestedToMany: Model1[] = nested[0].previous?.next ?? []
  void nestedToOne
  void nestedNotNull
  void nestedToMany
}

void run
`)

    expect(output).toBe('')
  })

  it(
    'narrows a resolveOutput hook item to its declared dependency set',
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import { virtual } from '@opensaas/stack-core/fields'

// ADR-0051: the runtime hands the hook exactly its declared set plus the
// list's system fields, and the type says so.
const declared = list<Lists.Model0.TypeInfo>({
  fields: {
    summary: virtual({
      type: 'string',
      needs: ['title'],
      hooks: { resolveOutput: ({ item }) => item.title },
    }),
  },
})

const alsoDeclared = list<Lists.Model0.TypeInfo>({
  fields: {
    summary: virtual({
      type: 'string',
      needs: ['title'],
      // System fields are always fetched, so they are always readable.
      hooks: { resolveOutput: ({ item }) => \`\${item.id}:\${item.title}\` },
    }),
  },
})

const undeclared = list<Lists.Model0.TypeInfo>({
  fields: {
    summary: virtual({
      type: 'string',
      needs: ['title'],
      hooks: {
        // @ts-expect-error \`code\` is not in this field's declared dependency set
        resolveOutput: ({ item }) => item.code,
      },
    }),
  },
})

void declared
void alsoDeclared
void undeclared
`)

      expect(output).toBe('')
    },
  )

  it('types an object-form needs at every level it spells out', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import { virtual } from '@opensaas/stack-core/fields'

type Item = Lists.Placement.Needs['label']['item']
assertType<Exact<keyof Item, 'id' | 'membershipId' | 'membership' | 'from_Seat_placement'>>()
type Member = NonNullable<Item['membership']>
assertType<Exact<keyof Member, 'id' | 'role' | 'tenantId' | 'tenant'>>()
// An application-declared \`createdAt\` is an ordinary column, not a system field.
type Tenant = NonNullable<Member['tenant']>
assertType<Exact<keyof Tenant, 'id' | 'name' | 'from_Membership_tenant'>>()
assertType<null extends Item['membership'] ? true : false>()
assertType<null extends Member['tenant'] ? true : false>()

declare const item: Item
const seat: string | null | undefined = item.from_Seat_placement[0]?.row
const role: string | null | undefined = item.membership?.tenant?.from_Membership_tenant[0]?.role
// @ts-expect-error a relation taken as \`true\` carries its rows' stored columns and no relation
void item.from_Seat_placement[0]?.placement
// @ts-expect-error a computed field never runs on a declared branch
void item.membership?.tenant?.from_Membership_tenant[0]?.owner
void seat
void role

const declared = list<Lists.Placement.TypeInfo>({
  fields: {
    label: virtual({
      type: 'string',
      needs: {
        membership: { role: true, tenant: ['name', 'from_Membership_tenant'] },
        from_Seat_placement: true,
      },
      hooks: { resolveOutput: ({ item }) => item.membership?.tenant?.name ?? '' },
    }),
  },
})

const undeclared = list<Lists.Placement.TypeInfo>({
  fields: {
    label: virtual({
      type: 'string',
      needs: { membership: { tenant: ['name'] } },
      hooks: {
        // @ts-expect-error \`code\` is not declared beneath \`membership\`
        resolveOutput: ({ item }) => item.membership?.code ?? '',
      },
    }),
  },
})

const unguarded = list<Lists.Placement.TypeInfo>({
  fields: {
    label: virtual({
      type: 'string',
      needs: { membership: { tenant: ['name'] } },
      hooks: {
        // @ts-expect-error every to-one hop is a null check (ADR-0058)
        resolveOutput: ({ item }) => item.membership.role ?? '',
      },
    }),
  },
})

void declared
void undeclared
void unguarded
`)

    expect(output).toBe('')
  })

  it('carries the foreign-key column a declared relation implies', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import { virtual } from '@opensaas/stack-core/fields'

// ADR-0051: \`needs: ['tenant']\` widens the read to the relation and to the
// foreign-key column Membership owns for it, and the list carries no
// timestamps, so \`id\` is its only system field. The runtime table and this
// type are the same rows of one derivation (#1136).
type OwnerItem = Lists.Membership.Needs['owner']['item']
assertType<Exact<keyof OwnerItem, 'id' | 'tenantId' | 'tenant'>>()

declare const ownerItem: OwnerItem
// The foreign-key column, which a type rendered from the declaration alone
// would have left off entirely.
const foreignKey: string | null = ownerItem.tenantId
// The relation one hop deep, \`| null\` because the Access Filter can scope the
// related row away even though the declaration keeps the key present.
const tenantName: string | null = ownerItem.tenant === null ? null : ownerItem.tenant.name

const declared = list<Lists.Membership.TypeInfo>({
  fields: {
    owner: virtual({
      type: 'string',
      needs: ['tenant'],
      hooks: { resolveOutput: ({ item }) => \`\${item.tenantId ?? ''}\` },
    }),
  },
})

void foreignKey
void tenantName

const undeclared = list<Lists.Membership.TypeInfo>({
  fields: {
    owner: virtual({
      type: 'string',
      needs: ['tenant'],
      hooks: {
        // @ts-expect-error \`role\` is not in this field's declared dependency set
        resolveOutput: ({ item }) => item.role,
      },
    }),
  },
})

void declared
void undeclared
`)

    expect(output).toBe('')
  })

  it(
    "keys a list-level and a field-level hook's context.db to the app's own DB (#1213)",
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

// A list-level hook on Model10 (mid-chain: carries both 'previous' and
// 'next', the shape #952's GetPayload cross-reference needed) reading
// context.db off a real other list.
const listLevel = list<Lists.Model10.TypeInfo>({
  fields: {
    title: text({ validation: { isRequired: true } }),
  },
  hooks: {
    validate: async ({ context }) => {
      const rows = await context.db.Model5.where({ id: { equals: '1' } }).all()
      rows[0]?.title.toUpperCase()

      // @ts-expect-error 'Model99' is not a list on this app's db
      void context.db.Model99

      // @ts-expect-error a hook cannot leave the secured surface
      void context.unsafe
      // @ts-expect-error a hook cannot elevate itself
      void context.sudo
      // @ts-expect-error a hook cannot change who is asking
      void context.withSession
      // @ts-expect-error a hook cannot start a transaction
      void context.transaction
    },
  },
})

// A field-level hook on the same list, same claim.
const fieldLevel = list<Lists.Model10.TypeInfo>({
  fields: {
    title: text({
      validation: { isRequired: true },
      hooks: {
        validate: async ({ context }) => {
          const rows = await context.db.Model5.where({ id: { equals: '1' } }).all()
          rows[0]?.title.toUpperCase()

          // @ts-expect-error 'Model99' is not a list on this app's db
          void context.db.Model99
        },
      },
    }),
  },
})

void listLevel
void fieldLevel
`)

      expect(output).toBe('')
    },
  )
})
