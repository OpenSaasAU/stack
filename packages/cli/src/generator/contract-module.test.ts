import { describe, it, expect } from 'vitest'
import type { ContractData } from '@opensaas/stack-core'
import { renderContractModule } from './contract-module.js'

describe('renderContractModule', () => {
  it("escapes a quote in an extension's from", () => {
    const data: ContractData = {
      models: [],
      namespaces: [],
      enums: [],
      extensions: [{ name: 'pack', from: "@acme/it's" }],
    }

    expect(renderContractModule(data)).toContain("import pack from '@acme/it\\'s/pack'")
  })

  describe('a type argument with no JSON form', () => {
    const renderArgs = (args: unknown[]) =>
      renderContractModule({
        models: [
          {
            name: 'Place',
            singleton: false,
            id: { strategy: 'uuid7', type: { pack: 'pg', type: 'text' } },
            columns: [
              // @ts-expect-error: a config can hold values its type refuses
              { name: 'shape', type: { pack: 'geo', type: 'Shape', args }, nullable: true },
            ],
            foreignKeys: [],
            indexes: [],
            relations: [],
            timestamps: { createdAt: false, updatedAt: false },
          },
        ],
        namespaces: [],
        enums: [],
        extensions: [{ name: 'geo', from: '@acme/geo' }],
      })

    it.each([
      ['undefined', undefined],
      ['a function', () => 1],
      ['a symbol', Symbol('s')],
    ])('is refused when it is %s, alone or inside an array', (_, value) => {
      expect(() => renderArgs([value, 2])).toThrow(/a JSON literal is required/)
      expect(() => renderArgs([[value, 2]])).toThrow(/a JSON literal is required/)
    })

    it('is left out when it is an undefined object member', () => {
      expect(renderArgs([{ srid: 4326, dims: undefined }])).toContain(
        'type.geo.Shape({ srid: 4326 })',
      )
    })
  })
})

describe('renderContractModule Postgres extensions', () => {
  const render = (extension: ContractData['extensions'][number], namespaces: string[] = []) =>
    renderContractModule({ models: [], namespaces, enums: [], extensions: [extension] })

  it('declares the extension a known pack needs', () => {
    const out = render({ name: 'pgvector', from: '@prisma/orm-extension-pgvector' })
    expect(out).toContain("entities: [extension('vector')]")
    expect(out).toMatch(/import \{ defineContract, .*\bextension\b.* \} from/)
  })

  it('declares it in the schema the config names', () => {
    const out = render(
      {
        name: 'pgvector',
        from: '@prisma/orm-extension-pgvector',
        postgresExtension: { name: 'vector', schema: 'extensions' },
      },
      ['extensions'],
    )
    expect(out).toContain("entities: [extension('vector', { namespace: 'extensions' })]")
  })

  it('declares nothing for a pack that needs none', () => {
    expect(render({ name: 'pack', from: '@acme/pack' })).not.toContain('entities')
  })
})

describe('renderContractModule partial indexes', () => {
  const model = (where: string): ContractData => ({
    models: [
      {
        name: 'A',
        singleton: false,
        id: { strategy: 'uuid7', type: { pack: 'pg', type: 'uuid' } },
        timestamps: { createdAt: false, updatedAt: false },
        columns: [
          {
            name: 'name',
            type: { pack: 'pg', type: 'text' },
            nullable: false,
            unique: false,
            index: false,
          },
        ],
        indexes: [{ columns: ['name'], unique: true, name: 'A_name_idx', where }],
        foreignKeys: [],
        relations: [],
      },
    ],
    namespaces: [],
    enums: [],
    extensions: [],
  })

  it('emits a unique where as a sql index, not a unique constraint', () => {
    const out = renderContractModule(model(`"name" <> ''`))
    expect(out).toContain('unique: true')
    expect(out).toContain(`where: sql\`"name" <> ''\``)
    expect(out).toContain('import { defineContract, postgres15, postgresDriver, sql } from')
    expect(out).toContain('requiredCapabilities: [...postgres15, ...postgresDriver]')
    expect(out).toMatch(/uniques: \[\],/)
  })

  it('emits a unique flagged asIndex as a unique index, not a constraint', () => {
    const data = model(`"name" <> ''`)
    const [first] = data.models
    if (first === undefined) throw new Error('fixture has no model')
    first.indexes = [{ columns: ['name'], unique: true, name: 'A_name_key', asIndex: true }]
    const out = renderContractModule(data)
    expect(out).toContain("map: 'A_name_key'")
    expect(out).toContain('unique: true')
    expect(out).toMatch(/uniques: \[\],/)
  })

  it('emits the access method of a gin index, named or not', () => {
    const data = model('')
    const [first] = data.models
    if (first === undefined) throw new Error('fixture has no model')
    first.columns[0].index = 'gin'
    first.indexes = [{ columns: ['name'], unique: false, method: 'gin', name: 'A_name_idx' }]
    const out = renderContractModule(data)
    expect(out).toContain("constraints.index([cols.name], { type: 'gin', options: {} })")
    expect(out).toContain(
      "constraints.index([cols.name], { map: 'A_name_idx', type: 'gin', options: {} })",
    )
  })

  it('keeps quotes, backticks and template syntax inside a string literal', () => {
    const where = "kind = 'X' AND note <> `a${b}\\`"
    const out = renderContractModule(model(where))
    expect(out).toContain('Object.assign([')
    expect(out).toContain('${b}')
    expect(out).not.toContain('sql`')
  })
})

describe('renderContractModule updatedAt', () => {
  const withTimestamps = (timestampType?: ContractData['models'][number]['timestampType']) => {
    const data: ContractData = {
      models: [
        {
          name: 'A',
          singleton: false,
          id: { strategy: 'uuid7', type: { pack: 'pg', type: 'uuid' } },
          timestamps: { createdAt: true, updatedAt: true },
          ...(timestampType ? { timestampType } : {}),
          columns: [],
          indexes: [],
          foreignKeys: [],
          relations: [],
        },
      ],
      namespaces: [],
      enums: [],
      extensions: [],
    }
    return renderContractModule(data)
  }

  it('keeps timestamptz when no default is set', () => {
    expect(withTimestamps()).toContain(
      'updatedAt: field.column(type.TimestamptzString()).onCreate(gen.now()).onUpdate(gen.now()),',
    )
  })

  it('follows the timestamp default and keeps no database default', () => {
    const out = withTimestamps({ pack: 'pg', type: 'timestamp', args: [3] })
    const line = out.split('\n').find((l) => l.includes('updatedAt:'))
    expect(line).toContain('timestampStringColumn')
    expect(line).toContain('.onCreate(gen.now()).onUpdate(gen.now())')
    expect(line).not.toContain('.default(')
    expect(line).not.toContain('TimestamptzString')
  })
})
