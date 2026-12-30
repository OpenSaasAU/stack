import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import type { BaseFieldConfig, OpenSaasConfig, TypeInfo } from '../config/types.js'
import {
  decimal,
  integer,
  json,
  relationship,
  select,
  text,
  timestamp,
  virtual,
} from '../fields/index.js'
import { deriveContract } from './derive.js'

function single(lists: OpenSaasConfig['lists'], db: Partial<OpenSaasConfig['db']> = {}) {
  return deriveContract({ db: { provider: 'postgresql', ...db }, lists })
}

describe('deriveContract — ids', () => {
  test('cuid keeps the column as text', () => {
    const data = single({ A: { fields: { name: text() }, db: { idField: 'cuid' } } })
    expect(data.models[0].id).toEqual({ strategy: 'cuid', type: { pack: 'pg', type: 'text' } })
  })

  test('uuid7 is the default; the config default and the per-list override each win in turn', () => {
    const data = single(
      {
        A: { fields: { name: text() } },
        B: { fields: { name: text() }, db: { idField: 'cuid2' } },
        C: { fields: { name: text() }, db: { idField: 'int autoincrement' } },
      },
      { idField: 'uuid7' },
    )
    expect(data.models.map((m) => m.id)).toEqual([
      { strategy: 'uuid7', type: { pack: 'pg', type: 'uuid' } },
      { strategy: 'cuid2', type: { pack: 'pg', type: 'char', args: [24] } },
      { strategy: 'int autoincrement', type: { pack: 'pg', type: 'int' } },
    ])
    expect(single({ A: { fields: { name: text() } } }).models[0].id.strategy).toBe('uuid7')
    expect(
      single({ A: { fields: { name: text() } } }, { idField: 'int autoincrement' }).models[0].id
        .strategy,
    ).toBe('int autoincrement')
  })

  test('idDatabaseDefault gives a client-minted id a default, and leaves the others alone', () => {
    const data = single({
      A: { fields: { name: text() }, db: { idField: 'uuid7', idDatabaseDefault: true } },
      B: { fields: { name: text() }, db: { idField: 'cuid', idDatabaseDefault: true } },
      C: { fields: { name: text() }, db: { idField: 'cuid2', idDatabaseDefault: true } },
      D: {
        fields: { name: text() },
        db: { idField: 'int autoincrement', idDatabaseDefault: true },
      },
      E: { fields: { name: text() }, db: { idField: 'cuid' } },
    })
    expect(data.models.map((m) => m.id.databaseDefault)).toEqual([
      'gen_random_uuid()',
      '(gen_random_uuid())::text',
      "('c'::text || substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 23))",
      undefined,
      undefined,
    ])
  })

  test('a singleton derives an integer id regardless of the config default', () => {
    const data = single(
      { Settings: { fields: { name: text() }, isSingleton: true } },
      { idField: 'cuid2' },
    )
    expect(data.models[0]).toMatchObject({
      singleton: true,
      id: { strategy: 'singleton', type: { pack: 'pg', type: 'int' } },
    })
  })

  test('a singleton declared with options is a singleton, and isSingleton: false is not', () => {
    expect(
      single({ Settings: { fields: { name: text() }, isSingleton: { autoCreate: false } } })
        .models[0].singleton,
    ).toBe(true)
    expect(
      single({ A: { fields: { name: text() }, isSingleton: false } }).models[0].singleton,
    ).toBe(false)
    expect(single({ A: { fields: { name: text() } } }).models[0].singleton).toBe(false)
  })

  test('a foreign-key column takes the referenced list id type', () => {
    const data = single({
      Invoice: {
        fields: { lines: relationship({ ref: 'Line.invoice', many: true }) },
        db: { idField: 'int autoincrement' },
      },
      Line: { fields: { invoice: relationship({ ref: 'Invoice.lines' }) } },
    })
    expect(data.models[1].columns).toEqual([
      {
        name: 'invoiceId',
        type: { pack: 'pg', type: 'int' },
        nullable: true,
        index: true,
      },
    ])
  })
})

describe('deriveContract — columns', () => {
  test('a db.nativeType override folds into the type descriptor', () => {
    const data = single({
      A: {
        fields: {
          code: text({ db: { nativeType: 'VarChar(255)' } }),
          amount: decimal({ db: { nativeType: 'Decimal(10, 2)' } }),
          ratio: decimal({ db: { nativeType: 'Real' } }),
          raw: json({ db: { nativeType: 'Json' } }),
          doc: json({ db: { nativeType: 'JsonB' } }),
          day: timestamp({ db: { nativeType: 'Date' } }),
          takenAt: timestamp({ db: { nativeType: 'Timestamp(3)' } }),
          seenAt: timestamp({ db: { nativeType: 'Timestamptz(6)' } }),
          atTime: timestamp({ db: { nativeType: 'Time(0)' } }),
          plain: timestamp({ db: { nativeType: 'Timestamp' } }),
        },
      },
    })
    expect(data.models[0].columns.map((c) => c.type)).toEqual([
      { pack: 'pg', type: 'varchar', args: [255] },
      { pack: 'pg', type: 'decimal', args: [10, 2] },
      { pack: 'pg', type: 'real' },
      { pack: 'pg', type: 'json' },
      { pack: 'pg', type: 'jsonb' },
      { pack: 'pg', type: 'date' },
      { pack: 'pg', type: 'timestamp', args: [3] },
      { pack: 'pg', type: 'timestamptz', args: [6] },
      { pack: 'pg', type: 'time', args: [0] },
      { pack: 'pg', type: 'timestamp' },
    ])
    expect(data.models[0].columns[0]).not.toHaveProperty('nativeType')
  })

  test('the builders default decimal to (18, 4) and json to jsonb', () => {
    const data = single({ A: { fields: { amount: decimal(), doc: json() } } })
    expect(data.models[0].columns.map((c) => c.type)).toEqual([
      { pack: 'pg', type: 'decimal', args: [18, 4] },
      { pack: 'pg', type: 'jsonb' },
    ])
  })

  test.each([
    ['Citext', /which is not a Postgres type the contract can carry/],
    ['VarChar(lots)', /argument "lots" is not an integer/],
    ['VarChar', /but VarChar takes 1 argument — write VarChar\(n\)/],
    ['Text(5)', /but Text takes 0 arguments/],
    ['Decimal(1, 2, 3)', /but Decimal takes between 0 and 2 arguments/],
    ['Timestamp(9)', /precision must be between 0 and 6/],
  ])('refuses db.nativeType %s naming the field', (nativeType, message) => {
    expect(() => single({ A: { fields: { code: text({ db: { nativeType } }) } } })).toThrow(message)
    expect(() => single({ A: { fields: { code: text({ db: { nativeType } }) } } })).toThrow(
      /List "A": fields\.code sets db\.nativeType/,
    )
  })

  test('a field without getContractField is refused naming the field and its type', () => {
    const legacy: BaseFieldConfig<TypeInfo> = { type: 'legacy' }
    expect(() => single({ A: { fields: { thing: legacy } } })).toThrow(
      /Field "A\.thing" \(type "legacy"\) does not implement getContractField/,
    )
  })

  test('an extension-typed column keeps its pack; declared packs are deduplicated', () => {
    const embedding: BaseFieldConfig<TypeInfo> = {
      type: 'vector',
      getContractField: (name) => ({
        kind: 'column',
        name,
        type: { pack: 'pgvector', type: 'Vector', args: [3] },
        nullable: true,
      }),
    }
    const data = single(
      { Doc: { fields: { embedding } } },
      {
        extensions: [
          { name: 'pgvector', from: 'pkg' },
          { name: 'pgvector', from: 'pkg' },
        ],
      },
    )
    expect(data.extensions).toEqual([{ name: 'pgvector', from: 'pkg' }])
    expect(data.models[0].columns[0].type).toEqual({ pack: 'pgvector', type: 'Vector', args: [3] })
  })

  test('a multi-column field contributes every column', () => {
    const image: BaseFieldConfig<TypeInfo> = {
      type: 'image',
      getContractField: (name) => ({
        kind: 'columns',
        columns: [
          { name: `${name}_id`, type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: `${name}_width`, type: { pack: 'pg', type: 'int' }, nullable: true },
        ],
      }),
    }
    expect(
      single({ A: { fields: { avatar: image } } }).models[0].columns.map((c) => c.name),
    ).toEqual(['avatar_id', 'avatar_width'])
  })

  test('a non-nullable part on a multi-column field is refused', () => {
    const image: BaseFieldConfig<TypeInfo> = {
      type: 'image',
      getContractField: (name) => ({
        kind: 'columns',
        columns: [
          { name: `${name}_id`, type: { pack: 'pg', type: 'text' }, nullable: false },
          { name: `${name}_width`, type: { pack: 'pg', type: 'int' }, nullable: true },
        ],
      }),
    }
    expect(() => single({ A: { fields: { avatar: image } } })).toThrow(
      /"A\.avatar".*avatar_id.*non-nullable/s,
    )
  })

  test('enums are collected once; one name with two value sets is refused', () => {
    const options = [
      { label: 'A', value: 'a' },
      { label: 'B', value: 'b' },
    ]
    const data = single({
      X: { fields: { kind: select({ options, db: { type: 'enum', enumName: 'Kind' } }) } },
      Y: { fields: { kind: select({ options, db: { type: 'enum', enumName: 'Kind' } }) } },
    })
    expect(data.enums).toEqual([{ name: 'Kind', values: ['a', 'b'] }])
    expect(() =>
      single({
        X: { fields: { kind: select({ options, db: { type: 'enum', enumName: 'Kind' } }) } },
        Y: {
          fields: {
            kind: select({ options: [options[0]], db: { type: 'enum', enumName: 'Kind' } }),
          },
        },
      }),
    ).toThrow(/Enum "Kind" is declared with different values/)
  })

  test('a list gets no createdAt or updatedAt unless db.timestamps is set', () => {
    const data = single({ A: { fields: { name: text() } } })
    expect(data.models[0].timestamps).toEqual({ createdAt: false, updatedAt: false })
  })

  test('list db.map and db.schema carry through; timestamps follow the per-list override', () => {
    const data = single(
      {
        A: { fields: { name: text() }, db: { map: 'a_table', schema: 'auth', timestamps: false } },
        B: { fields: { createdAt: timestamp(), name: text() } },
      },
      { timestamps: true },
    )
    expect(data.models[0]).toMatchObject({
      table: 'a_table',
      namespace: 'auth',
      timestamps: { createdAt: false, updatedAt: false },
    })
    expect(data.models[1].timestamps).toEqual({ createdAt: false, updatedAt: true })
  })

  test('namespaces are db.schemas unioned with every db.schema, minus the default public', () => {
    expect(single({ A: { fields: { name: text() } } }).namespaces).toEqual([])
    const data = single(
      {
        A: { fields: { name: text() }, db: { schema: 'billing' } },
        B: { fields: { name: text() }, db: { schema: 'auth' } },
      },
      { schemas: ['public', 'auth'] },
    )
    expect(data.namespaces).toEqual(['auth', 'billing'])
  })

  test('a list naming db.schema "public" derives the same contract as one that omits it', () => {
    const db = { schemas: ['public', 'auth'] }
    const explicit = single(
      {
        A: { fields: { name: text() }, db: { schema: 'public' } },
        B: { fields: { name: text() }, db: { schema: 'auth' } },
      },
      db,
    )
    const omitted = single(
      {
        A: { fields: { name: text() } },
        B: { fields: { name: text() }, db: { schema: 'auth' } },
      },
      db,
    )
    expect(explicit.models[0].namespace).toBeUndefined()
    expect(explicit).toEqual(omitted)
  })

  test('db.schema "public" with db.schemas unset derives no namespace', () => {
    const data = single({ A: { fields: { name: text() }, db: { schema: 'public' } } })
    expect(data.models[0].namespace).toBeUndefined()
    expect(data.namespaces).toEqual([])
  })
})

describe('deriveContract — relations', () => {
  test('an implicit many-to-many is refused even before the config refusals run', () => {
    expect(() =>
      single({
        A: { fields: { bs: relationship({ ref: 'B.as', many: true }) } },
        B: { fields: { as: relationship({ ref: 'A.bs', many: true }) } },
      }),
    ).toThrow(/List "A": fields\.bs and list "B": fields\.as are both many: true/)
  })

  test('a list-only ref with many: true is refused as a many-to-many, not as a missing inverse', () => {
    expect(() =>
      single({
        Post: { fields: { tags: relationship({ ref: 'Tag', many: true }) } },
        Tag: { fields: { name: text() } },
      }),
    ).toThrow(
      /List "Post": fields\.tags is many: true with the list-only ref "Tag" — an implicit many-to-many/,
    )
  })

  test('a bidirectional ref whose other end does not ref back is refused naming both ends', () => {
    expect(() =>
      single({
        User: { fields: { posts: relationship({ ref: 'Post.editor', many: true }) } },
        Org: { fields: { posts: relationship({ ref: 'Post.editor', many: true }) } },
        Post: { fields: { editor: relationship({ ref: 'Org.posts' }) } },
      }),
    ).toThrow(
      /List "User": fields\.posts refs "Post\.editor", but "Post\.editor" refs "Org\.posts" rather than "User\.posts"/,
    )
  })

  test('an unknown target list is refused naming the field', () => {
    expect(() => single({ A: { fields: { b: relationship({ ref: 'B' }) } } })).toThrow(
      /List "A": fields\.b references list "B", which is not in the config/,
    )
  })

  test('a foreign-key map that equals the column name is not carried', () => {
    const data = single({
      A: { fields: { b: relationship({ ref: 'B', db: { foreignKey: { map: 'bId' } } }) } },
      B: { fields: { name: text() } },
    })
    expect(data.models[0].columns[0]).not.toHaveProperty('map')
    const mapped = single({
      A: { fields: { b: relationship({ ref: 'B', db: { foreignKey: { map: 'b_ref' } } }) } },
      B: { fields: { name: text() } },
    })
    expect(mapped.models[0].columns[0].map).toBe('b_ref')
  })

  test("a foreign-key map may be the relation's own field name", () => {
    const data = single({
      A: { fields: { b: relationship({ ref: 'B', db: { foreignKey: { map: 'b' } } }) } },
      B: { fields: { name: text() } },
    })
    expect(data.models[0].columns[0]).toMatchObject({ name: 'bId', map: 'b' })
  })

  test('a scalar column may have the name of a relation on its list', () => {
    const data = single({
      P: {
        fields: {
          note: text({ db: { map: 'author' } }),
          author: relationship({ ref: 'U' }),
        },
      },
      U: { fields: { name: text() } },
    })
    expect(data.models[0].columns).toMatchObject([
      { name: 'note', map: 'author' },
      { name: 'authorId' },
    ])
  })

  test('isIndexed on a relationship shapes the FK column: false drops the index, unique replaces it', () => {
    const data = single({
      A: {
        fields: {
          plain: relationship({ ref: 'B', isIndexed: false }),
          only: relationship({ ref: 'B', isIndexed: 'unique' }),
        },
      },
      B: { fields: { name: text() } },
    })
    expect(data.models[0].columns).toEqual([
      { name: 'plainId', type: { pack: 'pg', type: 'uuid' }, nullable: true },
      {
        name: 'onlyId',
        type: { pack: 'pg', type: 'uuid' },
        nullable: true,
        unique: true,
      },
    ])
  })
})

describe('deriveContract — names from the List member table', () => {
  test('resolves index columns and one-to-one ends on a config validation would refuse', () => {
    const data = single({
      models: {
        fields: {
          owner: relationship({ ref: 'Owner.model' }),
          title: text(),
        },
        db: { indexes: [{ fields: ['owner', 'title'] }] },
      },
      Owner: { fields: { model: relationship({ ref: 'models.owner' }) } },
    })
    const models = data.models.find((model) => model.name === 'models')
    const owner = data.models.find((model) => model.name === 'Owner')
    expect(models?.indexes.map((index) => index.columns)).toEqual([['ownerId', 'title']])
    expect(owner?.relations).toEqual([
      {
        name: 'model',
        target: 'models',
        kind: 'hasOne',
        column: 'ownerId',
        oneToOne: true,
        synthetic: false,
      },
    ])
  })
})

describe('deriveContract — refusal order', () => {
  test("an early list's db.indexes refusal comes before a later list's member collision", () => {
    expect(() =>
      single({
        A: { fields: { title: text() }, db: { indexes: [{ fields: ['nope'] }] } },
        Post: { fields: { author: relationship({ ref: 'User' }), authorId: text() } },
        User: { fields: { name: text() } },
      }),
    ).toThrow('Model-level index db.indexes[0] on list "A" references unknown field "nope"')
  })

  test("an early list's db.indexes refusal comes before a later synthetic claim's collision", () => {
    expect(() =>
      single({
        A: { fields: { title: text() }, db: { indexes: [{ fields: ['nope'] }] } },
        Post: { fields: { category: relationship({ ref: 'Category' }) } },
        Category: { fields: { from_Post_category: text() } },
      }),
    ).toThrow('Model-level index db.indexes[0] on list "A" references unknown field "nope"')
  })
})

describe('deriveContract — a stored-nothing field in db.indexes', () => {
  test('a computed descriptor without the virtual flag is refused by name', () => {
    const computed: BaseFieldConfig<TypeInfo> = {
      type: 'calc',
      outputType: 'string',
      getZodSchema: () => z.string().optional(),
      getContractField: () => ({ kind: 'computed' }),
    }
    expect(() =>
      single({
        A: { fields: { title: text(), calc: computed }, db: { indexes: [{ fields: ['calc'] }] } },
      }),
    ).toThrow(
      'Model-level index db.indexes[0] on list "A" references field "calc", which stores no database column',
    )
  })
})

describe('deriveContract — member collisions are refused as a backstop', () => {
  test('a field named id', () => {
    expect(() => single({ A: { fields: { id: text() } } })).toThrow(
      /List "A": fields\.id derives the contract member "id", which the id column already claims/,
    )
  })

  test('a field named after an owned foreign-key column', () => {
    expect(() =>
      single({
        Post: { fields: { author: relationship({ ref: 'User' }), authorId: text() } },
        User: { fields: { name: text() } },
      }),
    ).toThrow(
      'List "Post": fields.authorId collides with the foreign-key column "authorId" that fields.author derives for its relationship. Rename fields.authorId, or remove it and read the key through fields.author.',
    )
  })

  test('a field named after the synthetic back-relation a list-only ref puts on the target', () => {
    expect(() =>
      single({
        Post: { fields: { category: relationship({ ref: 'Category' }) } },
        Category: { fields: { from_Post_category: text() } },
      }),
    ).toThrow(
      /List "Category": the back-relation synthesised for the list-only ref on "Post\.category" derives the contract member "from_Post_category", which fields\.from_Post_category already claims/,
    )
  })

  test("a multi-column field's part collision is reported before a later part's nullability", () => {
    const parts: BaseFieldConfig<TypeInfo> = {
      type: 'parts',
      getContractField: () => ({
        kind: 'columns',
        columns: [
          { name: 'title', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'parts_extra', type: { pack: 'pg', type: 'text' }, nullable: false },
        ],
      }),
    }
    expect(() => single({ A: { fields: { title: text(), parts } } })).toThrow(
      'List "A": fields.title collides with the part column "title" that fields.parts derives for its multi-column field. Rename fields.title.',
    )
  })

  test('a virtual field named after an owned foreign-key column (#2445)', () => {
    expect(() =>
      single({
        Post: {
          fields: {
            author: relationship({ ref: 'User' }),
            authorId: virtual({ type: 'string', hooks: { resolveOutput: () => '' } }),
          },
        },
        User: { fields: { name: text() } },
      }),
    ).toThrow(
      'List "Post": fields.authorId collides with the foreign-key column "authorId" that fields.author derives for its relationship. Rename fields.authorId, or remove it and read the key through fields.author.',
    )
  })
})

describe('deriveContract — db.indexes resolution', () => {
  const b = { fields: { name: text() } }

  test('resolves scalars, owned foreign keys and auto-timestamps to columns', () => {
    const data = single(
      {
        A: {
          fields: { name: text(), b: relationship({ ref: 'B', isIndexed: false }) },
          db: { indexes: [{ fields: ['name', 'b', 'createdAt'], unique: true, name: 'a_name_b' }] },
        },
        B: b,
      },
      { timestamps: true },
    )
    expect(data.models[0].indexes).toEqual([
      { columns: ['name', 'bId', 'createdAt'], unique: true, name: 'a_name_b' },
    ])
  })

  test('carries a where predicate through to the derived index', () => {
    const data = single({
      A: {
        fields: { name: text() },
        db: {
          indexes: [{ fields: ['name'], unique: true, name: 'A_name_idx', where: `"name" <> ''` }],
        },
      },
    })
    expect(data.models[0].indexes).toEqual([
      { columns: ['name'], unique: true, name: 'A_name_idx', where: `"name" <> ''` },
    ])
  })

  test.each([
    [{ fields: ['name'], where: '  ' }, /empty "where"/],
    [{ fields: ['name'], where: 'x' }, /no "name"/],
  ])('refuses a bad partial entry %#', (index, message) => {
    expect(() => single({ A: { fields: { name: text() }, db: { indexes: [index] } } })).toThrow(
      message,
    )
  })

  test("a partial entry does not collide with the column's field-level isIndexed", () => {
    const data = single({
      A: {
        fields: { name: text({ isIndexed: 'unique' }) },
        db: { indexes: [{ fields: ['name'], unique: true, name: 'A_p', where: 'true' }] },
      },
    })
    expect(data.models[0].indexes).toHaveLength(1)
    expect(data.models[0].columns.find((c) => c.name === 'name')?.unique).toBe(true)
  })

  test.each([
    [{ fields: [] }, /has an empty "fields" array/],
    [{ fields: ['missing'] }, /references unknown field "missing"/],
    [{ fields: ['updatedAt'] }, /references unknown field "updatedAt"/],
    [{ fields: ['computed'] }, /references field "computed", which stores no database column/],
    [{ fields: ['bs'] }, /references to-many relationship field "bs"/],
    [
      { fields: ['name'] },
      /duplicates the constraint already produced by field "name"'s isIndexed: 'unique'/,
    ],
    [{ fields: ['pic'] }, /maps to more than one database column/],
  ])('refuses %j', (index, message) => {
    const pic: BaseFieldConfig<TypeInfo> = {
      type: 'image',
      getContractField: (name) => ({
        kind: 'columns',
        columns: [{ name: `${name}_id`, type: { pack: 'pg', type: 'text' }, nullable: true }],
      }),
    }
    expect(() =>
      single({
        A: {
          fields: {
            name: text({ isIndexed: 'unique' }),
            computed: {
              type: 'virtual',
              virtual: true,
              getContractField: () => ({ kind: 'computed' }),
            },
            bs: relationship({ ref: 'B.a', many: true }),
            pic,
          },
          db: { indexes: [index] },
        },
        B: { fields: { a: relationship({ ref: 'A.bs' }) } },
      }),
    ).toThrow(message)
  })

  test('refuses the non-owning side of a one-to-one, which has no column', () => {
    expect(() =>
      single({
        A: { fields: { b: relationship({ ref: 'B.a' }) }, db: { indexes: [{ fields: ['b'] }] } },
        B: { fields: { a: relationship({ ref: 'A.b', db: { foreignKey: true } }) } },
      }),
    ).toThrow(/relationship field "b", which does not own a foreign key column on this model/)
  })

  test('an integer isIndexed: true collides with a single-field entry on the same column', () => {
    expect(() =>
      single({
        A: { fields: { n: integer({ isIndexed: true }) }, db: { indexes: [{ fields: ['n'] }] } },
      }),
    ).toThrow(/isIndexed: true — both would emit an index on "n"/)
  })

  test("a relationship's default index yields to a single-field entry, which then names it", () => {
    const data = single({
      A: {
        fields: { b: relationship({ ref: 'B' }) },
        db: { indexes: [{ fields: ['b'], name: 'A_b_idx' }] },
      },
      B: b,
    })
    expect(data.models[0].columns[0]).toEqual({
      name: 'bId',
      type: { pack: 'pg', type: 'uuid' },
      nullable: true,
    })
    expect(data.models[0].indexes).toEqual([{ columns: ['bId'], unique: false, name: 'A_b_idx' }])
  })

  test("a relationship's spelled-out isIndexed: true is a genuine duplicate", () => {
    expect(() =>
      single({
        A: {
          fields: { b: relationship({ ref: 'B', isIndexed: true }) },
          db: { indexes: [{ fields: ['b'] }] },
        },
        B: b,
      }),
    ).toThrow(/field "b"'s isIndexed: true — both would emit an index on "bId"/)
  })

  test("a one-to-one's implicit unique yields to a unique entry; a plain entry on it is refused", () => {
    const lists = (index: { fields: string[]; unique?: boolean; name?: string }) => ({
      User: { fields: { profile: relationship({ ref: 'Profile.user' }) } },
      Profile: {
        fields: { user: relationship({ ref: 'User.profile', db: { foreignKey: true } }) },
        db: { indexes: [index] },
      },
    })
    const data = single(lists({ fields: ['user'], unique: true, name: 'Profile_user_key' }))
    const profile = data.models[1]
    expect(profile.columns[0]).toEqual({
      name: 'userId',
      type: { pack: 'pg', type: 'uuid' },
      nullable: true,
    })
    expect(profile.indexes).toEqual([
      { columns: ['userId'], unique: true, name: 'Profile_user_key' },
    ])
    expect(profile.relations[0]).toMatchObject({ kind: 'belongsTo', oneToOne: true })

    expect(() => single(lists({ fields: ['user'] }))).toThrow(
      /names field "user", the owning side of the one-to-one with "User\.profile", whose column "userId" already carries the unique constraint/,
    )
    expect(() => single(lists({ fields: ['user'] }))).not.toThrow(/isIndexed/)
  })

  test("a one-to-one owner's spelled-out isIndexed: 'unique' is a genuine duplicate", () => {
    expect(() =>
      single({
        User: { fields: { profile: relationship({ ref: 'Profile.user' }) } },
        Profile: {
          fields: {
            user: relationship({
              ref: 'User.profile',
              isIndexed: 'unique',
              db: { foreignKey: true },
            }),
          },
          db: { indexes: [{ fields: ['user'], unique: true }] },
        },
      }),
    ).toThrow(/field "user"'s isIndexed: 'unique' — both would emit an index on "userId"/)
  })
})

describe('deriveContract — db.defaults.timestamp', () => {
  const defaults = { defaults: { timestamp: { nativeType: 'Timestamp(3)' } } }

  test('applies to timestamp fields without their own nativeType and to auto createdAt', () => {
    const data = single(
      {
        A: {
          fields: {
            seen: timestamp(),
            own: timestamp({ db: { nativeType: 'Timestamptz(6)' } }),
            name: text(),
          },
          db: { timestamps: true },
        },
      },
      defaults,
    )
    const [model] = data.models
    const type = (name: string) => model.columns.find((c) => c.name === name)?.type
    expect(type('seen')).toEqual({ pack: 'pg', type: 'timestamp', args: [3] })
    expect(type('own')).toEqual({ pack: 'pg', type: 'timestamptz', args: [6] })
    expect(type('name')).toEqual({ pack: 'pg', type: 'text' })
    expect(model.timestampType).toEqual({ pack: 'pg', type: 'timestamp', args: [3] })
  })

  test('leaves the contract unchanged when unset', () => {
    const data = single({ A: { fields: { seen: timestamp() } } })
    expect(data.models[0].timestampType).toBeUndefined()
    expect(data.models[0].columns[0].type).toEqual({ pack: 'pg', type: 'dateTime' })
  })

  test('sets timestampType when only updatedAt is auto', () => {
    const data = single(
      { A: { fields: { createdAt: timestamp() }, db: { timestamps: true } } },
      defaults,
    )
    expect(data.models[0].timestamps).toEqual({ createdAt: false, updatedAt: true })
    expect(data.models[0].timestampType).toEqual({ pack: 'pg', type: 'timestamp', args: [3] })
  })

  test('sets no timestampType when neither timestamp is auto', () => {
    const data = single({ A: { fields: { seen: timestamp() } } }, defaults)
    expect(data.models[0].timestampType).toBeUndefined()
  })

  test('refuses a malformed native type naming the config key', () => {
    expect(() =>
      single({ A: { fields: {} } }, { defaults: { timestamp: { nativeType: 'Nope(1)' } } }),
    ).toThrow(/db\.defaults\.timestamp\.nativeType "Nope\(1\)" is invalid/)
  })

  test('refuses a non-timestamp native type', () => {
    expect(() =>
      single(
        { A: { fields: { seen: timestamp() } } },
        { defaults: { timestamp: { nativeType: 'Text' } } },
      ),
    ).toThrow(/not a timestamp type/)
  })
})

describe('deriveContract — db.foreignKeyNaming', () => {
  const lists = (): OpenSaasConfig['lists'] => ({
    Author: { fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) } },
    Post: {
      fields: {
        title: text(),
        author: relationship({ ref: 'Author.posts' }),
        editor: relationship({ ref: 'Author', db: { foreignKey: { map: 'edited_by' } } }),
      },
      db: { indexes: [{ fields: ['author', 'title'] }] },
    },
  })
  const post = (db: Partial<OpenSaasConfig['db']>) =>
    single(lists(), db).models.find((model) => model.name === 'Post')

  test('names each foreign-key column after its relation, and an explicit map wins', () => {
    expect(
      post({ foreignKeyNaming: 'prisma7' })?.columns.map(({ name, map }) => [name, map]),
    ).toEqual([
      ['title', undefined],
      ['authorId', 'author'],
      ['editorId', 'edited_by'],
    ])
  })

  test('with indexNaming, keeps the index and constraint names built from those columns', () => {
    const model = post({ foreignKeyNaming: 'prisma7', indexNaming: 'prisma7' })
    expect(model?.indexes.map((index) => index.name).sort()).toEqual([
      'Post_author_idx',
      'Post_author_title_idx',
      'Post_edited_by_idx',
    ])
    expect(model?.foreignKeys.map((foreignKey) => foreignKey.name).sort()).toEqual([
      'Post_author_fkey',
      'Post_edited_by_fkey',
    ])
  })

  test('refuses an unknown value', () => {
    expect(() => post({ foreignKeyNaming: 'keystone' as 'prisma7' })).toThrow(/foreignKeyNaming/)
  })
})

describe('deriveContract — db.indexNaming', () => {
  const lists = (): OpenSaasConfig['lists'] => ({
    Author: { fields: { name: text() } },
    Post: {
      fields: {
        title: text({ isIndexed: true }),
        slug: text({ isIndexed: 'unique' }),
        author: relationship({ ref: 'Author' }),
      },
      db: { indexes: [{ fields: ['title', 'slug'] }] },
    },
  })

  test('names every index, unique and foreign key the Prisma 7 way', () => {
    const post = single(lists(), { indexNaming: 'prisma7' }).models.find((m) => m.name === 'Post')
    expect(post?.columns.some((c) => c.unique || c.index)).toBe(false)
    const names = post?.indexes.map((i) => i.name).sort()
    expect(names).toEqual(
      ['Post_title_slug_idx', 'Post_title_idx', 'Post_slug_key', 'Post_authorId_idx'].sort(),
    )
    expect(post?.foreignKeys[0]?.name).toBe('Post_authorId_fkey')
    const uniques = post?.indexes.filter((i) => i.unique) ?? []
    expect(uniques.length).toBeGreaterThan(0)
    expect(uniques.every((i) => i.asIndex === true)).toBe(true)
  })

  test('leaves uniques as constraints without indexNaming', () => {
    const post = single(lists(), {}).models.find((m) => m.name === 'Post')
    expect(post?.indexes.some((i) => i.asIndex)).toBe(false)
  })

  test('keeps the access method of a gin index it names', () => {
    const tags = json()
    tags.getContractField = (name) => ({
      kind: 'column',
      name,
      type: { pack: 'pg', type: 'jsonb' },
      nullable: true,
      index: 'gin',
    })
    const model = single({ Post: { fields: { tags } } }, { indexNaming: 'prisma7' }).models[0]
    expect(model?.indexes).toEqual([
      { columns: ['tags'], unique: false, method: 'gin', name: 'Post_tags_idx' },
    ])
  })

  test('truncates to 63 bytes keeping the suffix', () => {
    const long = 'a'.repeat(70)
    const model = single(
      { Thing: { fields: { [long]: text({ isIndexed: true }) } } },
      { indexNaming: 'prisma7' },
    ).models[0]
    const name = model?.indexes[0]?.name ?? ''
    expect(Buffer.byteLength(name)).toBe(63)
    expect(name.endsWith('_idx')).toBe(true)
  })

  test('leaves names alone by default', () => {
    const post = single(lists()).models.find((m) => m.name === 'Post')
    expect(post?.foreignKeys[0]?.name).toBeUndefined()
    expect(post?.indexes.every((i) => i.name === undefined)).toBe(true)
  })

  test('refuses names that collide after truncation', () => {
    const a = 'a'.repeat(70)
    expect(() =>
      single(
        {
          Thing: {
            fields: { [`${a}x`]: text({ isIndexed: true }), [`${a}y`]: text({ isIndexed: true }) },
          },
        },
        { indexNaming: 'prisma7' },
      ),
    ).toThrow(/more than once/)
  })

  describe('foreign key name collisions', () => {
    const listName = 'L'.repeat(55)
    const build = (db?: { map: string }): OpenSaasConfig['lists'] => ({
      Owner: { fields: { name: text() } },
      [listName]: {
        fields: {
          ownerOne: relationship({ ref: 'Owner' }),
          ownerTwo: relationship({ ref: 'Owner' }),
        },
        ...(db ? { db } : {}),
      },
    })

    test('names a remedy that applies to a foreign key', () => {
      expect(() => single(build(), { indexNaming: 'prisma7' })).toThrow(/db\.map/)
    })

    test('the remedy the message names gets generate through', () => {
      const model = single(build({ map: 'Short' }), { indexNaming: 'prisma7' }).models.find(
        (m) => m.name === listName,
      )
      expect(model?.foreignKeys.map((fk) => fk.name).sort()).toEqual([
        'Short_ownerOneId_fkey',
        'Short_ownerTwoId_fkey',
      ])
    })
  })

  test('refuses an unknown value', () => {
    expect(() =>
      single({ Thing: { fields: { a: text() } } }, { indexNaming: 'prisma6' as 'prisma7' }),
    ).toThrow(/indexNaming/)
  })
})

describe('deriveContract — db.foreignKeys', () => {
  const parent = {
    fields: { student: text(), lessonTerm: text() },
    db: {
      idField: 'int autoincrement',
      indexes: [{ fields: ['id', 'student', 'lessonTerm'], unique: true }],
    },
  }
  const child = (foreignKeys: unknown) => ({
    fields: { enrolment: integer(), student: text(), lessonTerm: text() },
    db: { foreignKeys },
  })
  const derive = (foreignKeys: unknown) =>
    single({
      Enrolment: parent,
      Slot: child(foreignKeys),
    } as OpenSaasConfig['lists'])

  test('resolves a three-column foreign key onto the parent composite unique', () => {
    const data = derive([
      {
        fields: ['enrolment', 'student', 'lessonTerm'],
        references: { list: 'Enrolment', fields: ['id', 'student', 'lessonTerm'] },
        onDelete: 'restrict',
        onUpdate: 'restrict',
        name: 'Slot_fkey',
      },
    ])
    expect(data.models[1].compositeForeignKeys).toEqual([
      {
        columns: ['enrolment', 'student', 'lessonTerm'],
        references: { model: 'Enrolment', columns: ['id', 'student', 'lessonTerm'] },
        onDelete: 'restrict',
        onUpdate: 'restrict',
        name: 'Slot_fkey',
      },
    ])
  })

  test('refuses mismatched arity', () => {
    expect(() =>
      derive([
        { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id', 'student'] } },
      ]),
    ).toThrow(/same arity/)
  })

  test('refuses an unknown field', () => {
    expect(() =>
      derive([{ fields: ['nope'], references: { list: 'Enrolment', fields: ['id'] } }]),
    ).toThrow(/unknown field "nope"/)
  })

  test('refuses a reference set that is not a declared unique', () => {
    expect(() =>
      derive([
        {
          fields: ['student', 'lessonTerm'],
          references: { list: 'Enrolment', fields: ['student', 'lessonTerm'] },
        },
      ]),
    ).toThrow(/not a declared unique/)
  })

  test('refuses an unknown target list', () => {
    expect(() =>
      derive([{ fields: ['student'], references: { list: 'Nope', fields: ['id'] } }]),
    ).toThrow(/not in the config/)
  })

  test('refuses a virtual and a to-many field', () => {
    const lists = {
      Enrolment: parent,
      Slot: {
        fields: { v: virtual({ type: 'string', hooks: { resolveOutput: () => 'x' } }) },
      },
    } as OpenSaasConfig['lists']
    expect(() =>
      single({
        ...lists,
        Slot: {
          ...lists.Slot,
          db: {
            foreignKeys: [{ fields: ['v'], references: { list: 'Enrolment', fields: ['id'] } }],
          },
        },
      }),
    ).toThrow(/field "v", which stores no database column/)
  })

  test('accepts a reference to the target id', () => {
    const data = derive([
      { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id'] } },
    ])
    expect(data.models[1].compositeForeignKeys?.[0].references.columns).toEqual(['id'])
  })

  test('refuses a reference to a partial unique', () => {
    expect(() =>
      single({
        Enrolment: {
          fields: { student: text() },
          db: { indexes: [{ fields: ['student'], unique: true, name: 'e_s', where: 'true' }] },
        },
        Slot: child([
          { fields: ['student'], references: { list: 'Enrolment', fields: ['student'] } },
        ]),
      } as OpenSaasConfig['lists']),
    ).toThrow(/not a declared unique/)
  })

  test('refuses two foreign keys on the same columns', () => {
    expect(() =>
      derive([
        { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id'] } },
        { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id'] } },
      ]),
    ).toThrow(/already constrains/)
  })

  test('accepts two foreign keys on the same columns under distinct names', () => {
    const data = derive([
      { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id'] }, name: 'a_fk' },
      { fields: ['enrolment'], references: { list: 'Enrolment', fields: ['id'] }, name: 'b_fk' },
    ])
    expect(data.models[1].compositeForeignKeys).toHaveLength(2)
  })

  test('refuses a foreign key name over 63 bytes', () => {
    expect(() =>
      derive([
        {
          fields: ['enrolment'],
          references: { list: 'Enrolment', fields: ['id'] },
          name: 'x'.repeat(64),
        },
      ]),
    ).toThrow(/63-byte/)
  })

  test('refuses a foreign key across differing column types', () => {
    expect(() =>
      single({
        Enrolment: parent,
        Slot: {
          fields: { n: text() },
          db: {
            foreignKeys: [{ fields: ['n'], references: { list: 'Enrolment', fields: ['id'] } }],
          },
        },
      } as OpenSaasConfig['lists']),
    ).toThrow(/column types differ/)
  })

  test('accepts a foreign key between timestamp columns and refuses differing native enums', () => {
    const target = {
      fields: {
        at: timestamp(),
        kind: select({
          options: [{ label: 'A', value: 'a' }],
          db: { type: 'enum', enumName: 'KindA' },
        }),
      },
      db: { indexes: [{ fields: ['at', 'kind'], unique: true }] },
    }
    const child = (kind: string) => ({
      fields: {
        at: timestamp(),
        kind: select({
          options: [{ label: 'A', value: 'a' }],
          db: { type: 'enum', enumName: kind },
        }),
      },
      db: {
        foreignKeys: [
          { fields: ['at', 'kind'], references: { list: 'T', fields: ['at', 'kind'] } },
        ],
      },
    })
    expect(() => single({ T: target, C: child('KindA') } as OpenSaasConfig['lists'])).not.toThrow()
    expect(() => single({ T: target, C: child('KindB') } as OpenSaasConfig['lists'])).toThrow(
      /column types differ/,
    )
  })

  test('refuses an index name over 63 bytes and a name shared across lists', () => {
    const idx = (name: string) => ({
      fields: { a: text() },
      db: { indexes: [{ fields: ['a'], name, where: 'true' }] },
    })
    expect(() => single({ A: idx('x'.repeat(64)) } as OpenSaasConfig['lists'])).toThrow(/63-byte/)
    expect(() => single({ A: idx('dup'), B: idx('dup') } as OpenSaasConfig['lists'])).toThrow(
      /already has/,
    )
  })

  test('refuses a repeated field', () => {
    expect(() =>
      derive([
        {
          fields: ['student', 'student'],
          references: { list: 'Enrolment', fields: ['id', 'student'] },
        },
      ]),
    ).toThrow(/more than once/)
  })
})
