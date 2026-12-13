import { describe, it, expectTypeOf } from 'vitest'
import type { AccessControlledDB } from '../access/types.js'
import type { HookDb } from './types.js'

type BareTypeInfo = {
  key: 'Post'
  fields: { title: unknown }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- what a hand-authored TypeInfo leaves `item` as
  item: any
  inputs: { create: unknown; update: unknown }
}

interface GeneratedDB {
  Post: { where: (args: unknown) => unknown }
  Comment: { where: (args: unknown) => unknown }
}

type GeneratedTypeInfo = {
  key: 'Post'
  fields: { title: unknown }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- item's shape is irrelevant to HookDb
  item: any
  inputs: { create: unknown; update: unknown }
  db: GeneratedDB
}

describe('HookDb', () => {
  it('falls back to AccessControlledDB when the TypeInfo carries no db member', () => {
    expectTypeOf<HookDb<BareTypeInfo>>().toEqualTypeOf<AccessControlledDB>()
  })

  it('falls back to AccessControlledDB for the untyped list() shape (TTypeInfo = any)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- reproducing the untyped list({...}) shape, whose TTypeInfo resolves to bare `any`
    expectTypeOf<HookDb<any>>().toEqualTypeOf<AccessControlledDB>()
  })

  it('reads the generated db surface off a real Lists.<List>.TypeInfo', () => {
    expectTypeOf<HookDb<GeneratedTypeInfo>>().toEqualTypeOf<GeneratedDB>()
  })
})
