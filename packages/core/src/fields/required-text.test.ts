import { describe, expect, it } from 'vitest'
import { password, text } from './index.js'

function schemaOf(
  field: { getZodSchema?: (name: string, op: 'create' | 'update') => import('zod').ZodType },
  name: string,
) {
  if (!field.getZodSchema) throw new Error('field has no schema')
  return field.getZodSchema(name, 'create')
}

describe('required text', () => {
  it('refuses whitespace-only input', () => {
    const schema = schemaOf(text({ validation: { isRequired: true } }), 'title')
    const result = schema.safeParse('   ')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe('Title is required')
  })

  it('still accepts text with surrounding whitespace', () => {
    const schema = schemaOf(text({ validation: { isRequired: true } }), 'title')
    expect(schema.safeParse(' a ').success).toBe(true)
  })

  it('reports a missing required password as required', () => {
    const schema = schemaOf(password({ validation: { isRequired: true } }), 'secret')
    const result = schema.safeParse(undefined)
    expect(result.error?.issues[0].message).toBe('Secret is required')
  })
})
