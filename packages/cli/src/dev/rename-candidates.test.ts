import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renameCandidates } from './rename-candidates.js'

let directory: string

function contract(name: string, fields: Record<string, string>): string {
  const file = path.join(directory, name)
  const typed = Object.fromEntries(
    Object.entries(fields).map(([field, codecId]) => [
      field,
      { nullable: false, type: { kind: 'scalar', codecId } },
    ]),
  )
  fs.writeFileSync(
    file,
    JSON.stringify({
      domain: { namespaces: { public: { models: { Product: { fields: typed } } } } },
    }),
  )
  return file
}

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'rename-candidates-'))
})

afterEach(() => {
  fs.rmSync(directory, { recursive: true, force: true })
})

describe('renameCandidates', () => {
  it('pairs a dropped field with each added field of the same type', () => {
    const before = contract('before.json', { stock: 'pg/int4@1', name: 'pg/text@1' })
    const after = contract('after.json', {
      quantity: 'pg/int4@1',
      reserved: 'pg/int4@1',
      label: 'pg/text@1',
      name: 'pg/text@1',
    })
    expect(renameCandidates(before, after, ['Product.stock'])).toEqual([
      'Product.stock:Product.quantity',
      'Product.stock:Product.reserved',
    ])
  })

  it('keeps the namespace Prisma named the field with', () => {
    const before = contract('before.json', { stock: 'pg/int4@1' })
    const after = contract('after.json', { quantity: 'pg/int4@1' })
    expect(renameCandidates(before, after, ['public.Product.stock'])).toEqual([
      'public.Product.stock:public.Product.quantity',
    ])
  })

  it('offers nothing for a dropped list, or a field that kept its name', () => {
    const before = contract('before.json', { stock: 'pg/int4@1' })
    const after = contract('after.json', { stock: 'pg/text@1', quantity: 'pg/int4@1' })
    expect(renameCandidates(before, after, ['Product.stock', 'Legacy'])).toEqual([])
  })
})
