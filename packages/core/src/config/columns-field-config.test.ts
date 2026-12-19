import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { ColumnsFieldConfig, FieldConfig } from './index.js'

const complete: ColumnsFieldConfig = {
  type: 'money',
  getZodSchema: () => z.object({ amount: z.number(), currency: z.string() }).optional(),
  getContractField: (fieldName) => ({
    kind: 'columns',
    columns: [
      { name: `${fieldName}Amount`, type: { pack: 'pg', type: 'int4' }, nullable: true },
      { name: `${fieldName}Currency`, type: { pack: 'pg', type: 'text' }, nullable: true },
    ],
  }),
  outputType: '{ amount: number; currency: string } | null',
  assembleColumns: (fieldName, row) => ({
    amount: row[`${fieldName}Amount`],
    currency: row[`${fieldName}Currency`],
  }),
}

describe('ColumnsFieldConfig', () => {
  it('is assignable to FieldConfig', () => {
    const asField: FieldConfig = complete
    expect(asField.type).toBe('money')
  })

  it('refuses a multi-column field with no assembleColumns at compile time', () => {
    // @ts-expect-error assembleColumns is required on a multi-column field
    const missing: ColumnsFieldConfig = {
      type: 'money',
      getZodSchema: complete.getZodSchema,
      getContractField: complete.getContractField,
      outputType: complete.outputType,
    }
    expect(missing.assembleColumns).toBeUndefined()
  })

  it('refuses a single-column descriptor at compile time', () => {
    const single: ColumnsFieldConfig = {
      ...complete,
      // @ts-expect-error the descriptor must be kind: 'columns'
      getContractField: (fieldName: string) => ({
        kind: 'column',
        name: fieldName,
        type: { pack: 'pg', type: 'text' },
        nullable: true,
      }),
    }
    expect(single.type).toBe('money')
  })
})
