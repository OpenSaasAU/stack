import { describe, it, expect } from 'vitest'
import { text, integer } from './index.js'
import { applyCreateDefaults } from '../context/apply-defaults.js'
import type { ContractColumnDescriptor, FieldConfig, OpenSaasConfig } from '../config/types.js'

const ON: OpenSaasConfig = { db: { provider: 'postgresql', keystoneCompat: true }, lists: {} }
const OFF: OpenSaasConfig = { db: { provider: 'postgresql' }, lists: {} }
const EXPLICIT_OFF: OpenSaasConfig = {
  db: { provider: 'postgresql', keystoneCompat: false },
  lists: {},
}

function columnOf(
  field: FieldConfig,
  fieldName: string,
  config: OpenSaasConfig,
): ContractColumnDescriptor {
  const descriptor = field.getContractField?.(fieldName, 'User', config)
  if (descriptor?.kind !== 'column') {
    throw new Error(`the field "${fieldName}" did not describe a single column`)
  }
  const { kind: _kind, ...column } = descriptor
  return column
}

describe('text() Keystone-compat empty-string default', () => {
  describe('with keystoneCompat ON', () => {
    it('gives a validation.isRequired text field no default, which its own validator rejects', () => {
      const column = columnOf(text({ validation: { isRequired: true } }), 'name', ON)

      expect(column.type).toEqual({ pack: 'pg', type: 'text' })
      expect(column.nullable).toBe(false)
      expect(column.default).toBeUndefined()
    })

    it('gives a non-null text field with a minimum length no default, which its validator rejects', () => {
      const field = text({ db: { isNullable: false }, validation: { length: { min: 2 } } })
      const column = columnOf(field, 'code', ON)

      expect(column.nullable).toBe(false)
      expect(column.default).toBeUndefined()
    })

    it('defaults a non-null text field declaring a zero minimum length', () => {
      const field = text({ db: { isNullable: false }, validation: { length: { min: 0 } } })

      expect(columnOf(field, 'slug', ON).default).toEqual({ kind: 'literal', value: '' })
    })

    it('defaults a non-null text field constrained only by a maximum length', () => {
      const field = text({ db: { isNullable: false }, validation: { length: { max: 10 } } })

      expect(columnOf(field, 'title', ON).default).toEqual({ kind: 'literal', value: '' })
    })

    it('defaults a text field made non-null via db.isNullable: false to ""', () => {
      const column = columnOf(text({ db: { isNullable: false } }), 'phone', ON)

      expect(column.nullable).toBe(false)
      expect(column.default).toEqual({ kind: 'literal', value: '' })
    })

    it('gives a nullable text field no default', () => {
      const column = columnOf(text(), 'bio', ON)

      expect(column.nullable).toBe(true)
      expect(column.default).toBeUndefined()
    })

    it('gives a text field made nullable via db.isNullable: true no default', () => {
      const field = text({ validation: { isRequired: true }, db: { isNullable: true } })
      const column = columnOf(field, 'note', ON)

      expect(column.nullable).toBe(true)
      expect(column.default).toBeUndefined()
    })

    it('lets an explicit defaultValue win over the compat empty-string default', () => {
      const field = text({ validation: { isRequired: true }, defaultValue: 'PLEASE_UPDATE' })

      expect(columnOf(field, 'status', ON).default).toEqual({
        kind: 'literal',
        value: 'PLEASE_UPDATE',
      })
    })

    it('honours an explicit empty-string defaultValue', () => {
      const field = text({ validation: { isRequired: true }, defaultValue: '' })

      expect(columnOf(field, 'label', ON).default).toEqual({ kind: 'literal', value: '' })
    })

    it('carries the default alongside the field’s other column facts', () => {
      const field = text({
        isIndexed: 'unique',
        db: { isNullable: false, nativeType: 'Text', map: 'full_name' },
      })

      expect(columnOf(field, 'fullName', ON)).toEqual({
        name: 'fullName',
        type: { pack: 'pg', type: 'text' },
        nullable: false,
        nativeType: 'Text',
        map: 'full_name',
        unique: true,
        default: { kind: 'literal', value: '' },
      })
    })
  })

  describe('with keystoneCompat OFF (default)', () => {
    it('gives a required text field no default when the flag is omitted', () => {
      const column = columnOf(text({ validation: { isRequired: true } }), 'name', OFF)

      expect(column.default).toBeUndefined()
    })

    it('gives a required text field no default when the flag is explicitly false', () => {
      const column = columnOf(text({ validation: { isRequired: true } }), 'name', EXPLICIT_OFF)

      expect(column.default).toBeUndefined()
    })

    it('still honours an explicit defaultValue when the flag is off', () => {
      const field = text({ validation: { isRequired: true }, defaultValue: 'PLEASE_UPDATE' })

      expect(columnOf(field, 'status', EXPLICIT_OFF).default).toEqual({
        kind: 'literal',
        value: 'PLEASE_UPDATE',
      })
    })
  })

  describe('the compat default and the create validator agree', () => {
    const shapes: {
      name: string
      field: FieldConfig
      acceptsOmission: boolean
      acceptsEmptyString: boolean
      hasDefault: boolean
    }[] = [
      {
        name: 'name',
        field: text({ validation: { isRequired: true } }),
        acceptsOmission: false,
        acceptsEmptyString: false,
        hasDefault: false,
      },
      {
        name: 'phone',
        field: text({ db: { isNullable: false } }),
        acceptsOmission: true,
        acceptsEmptyString: true,
        hasDefault: true,
      },
      {
        name: 'code',
        field: text({ db: { isNullable: false }, validation: { length: { min: 2 } } }),
        acceptsOmission: true,
        acceptsEmptyString: false,
        hasDefault: false,
      },
      {
        name: 'slug',
        field: text({ db: { isNullable: false }, validation: { length: { min: 0 } } }),
        acceptsOmission: true,
        acceptsEmptyString: true,
        hasDefault: true,
      },
      {
        name: 'title',
        field: text({ db: { isNullable: false }, validation: { length: { max: 10 } } }),
        acceptsOmission: true,
        acceptsEmptyString: true,
        hasDefault: true,
      },
      {
        name: 'bio',
        field: text(),
        acceptsOmission: true,
        acceptsEmptyString: true,
        hasDefault: false,
      },
    ]

    it.each(shapes)('$name', ({ name, field, acceptsOmission, acceptsEmptyString, hasDefault }) => {
      const schema = field.getZodSchema?.(name, 'create')
      expect(schema?.safeParse(undefined).success).toBe(acceptsOmission)
      expect(schema?.safeParse('').success).toBe(acceptsEmptyString)
      expect(columnOf(field, name, ON).default !== undefined).toBe(hasDefault)
    })
  })

  describe('the implicit compat default and an explicit defaultValue: "" agree', () => {
    const shapes: { name: string; options: Parameters<typeof text>[0] }[] = [
      { name: 'name', options: { validation: { isRequired: true } } },
      { name: 'phone', options: { db: { isNullable: false } } },
      { name: 'code', options: { db: { isNullable: false }, validation: { length: { min: 2 } } } },
      { name: 'slug', options: { db: { isNullable: false }, validation: { length: { min: 0 } } } },
      {
        name: 'title',
        options: { db: { isNullable: false }, validation: { length: { max: 10 } } },
      },
    ]

    it.each(shapes)('$name', ({ name, options }) => {
      const implicitCarriesDefault = columnOf(text(options), name, ON).default !== undefined

      const explicit = text({ ...options, defaultValue: '' })
      const resolved = applyCreateDefaults({}, { [name]: explicit })
      const explicitSurvivesValidation =
        explicit.getZodSchema?.(name, 'create').safeParse(resolved[name]).success === true

      expect(resolved[name]).toBe('')
      expect(implicitCarriesDefault).toBe(explicitSurvivesValidation)
    })
  })

  describe('non-text fields are unaffected by the flag', () => {
    it('does not give a required integer field an empty-string default under keystoneCompat', () => {
      const column = columnOf(integer({ validation: { isRequired: true } }), 'count', ON)

      expect(column.type).toEqual({ pack: 'pg', type: 'int' })
      expect(column.default).toBeUndefined()
    })
  })
})
