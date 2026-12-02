import { describe, it, expectTypeOf } from 'vitest'
import { list } from './index.js'
import { text, timestamp, virtual } from '../fields/index.js'
import type {
  BaseFieldConfig,
  FieldKeys,
  GetFieldValueType,
  TextField,
  TimestampField,
  TypeInfo,
  VirtualField,
} from './types.js'

type PostStoredRow = {
  id: string
  title: string
  publishedAt: Date | null
  badge: string
}

type GeneratedTypeInfo = {
  key: 'Post'
  fields: {
    title: TextField<GeneratedTypeInfo, 'title'>
    publishedAt: TimestampField<GeneratedTypeInfo, 'publishedAt'>
    badge: BaseFieldConfig<GeneratedTypeInfo, 'badge'>
    wordCount: VirtualField<GeneratedTypeInfo, 'wordCount'>
  }
  item: PostStoredRow
  inputs: { create: unknown; update: unknown }
}

type GeneratedStoredTypeInfo = {
  key: 'Post'
  fields: {
    title: TextField<GeneratedStoredTypeInfo, 'title'>
    publishedAt: TimestampField<GeneratedStoredTypeInfo, 'publishedAt'>
    badge: BaseFieldConfig<GeneratedStoredTypeInfo, 'badge'>
  }
  item: PostStoredRow
  inputs: { create: unknown; update: unknown }
}

type BadgeField<
  TTypeInfo extends TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'badge'
  outputType: 'string'
}

type MixedTypeInfo = {
  key: 'Post'
  fields: {
    title: TextField<MixedTypeInfo, 'title'>
    publishedAt: TimestampField<MixedTypeInfo, 'publishedAt'>
    badge: BadgeField<MixedTypeInfo, 'badge'>
  }
  item: PostStoredRow
  inputs: { create: unknown; update: unknown }
}

type BareTypeInfo = {
  key: 'Post'
  fields: { title: TextField<BareTypeInfo, 'title'> }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- what a hand-authored TypeInfo leaves `item` as
  item: any
  inputs: { create: unknown; update: unknown }
}

describe('GetFieldValueType', () => {
  it('types a stored field from the generated item', () => {
    expectTypeOf<GetFieldValueType<GeneratedTypeInfo, 'title'>>().toEqualTypeOf<string>()
    expectTypeOf<GetFieldValueType<GeneratedTypeInfo, 'publishedAt'>>().toEqualTypeOf<Date | null>()
    expectTypeOf<GetFieldValueType<GeneratedTypeInfo, 'badge'>>().toEqualTypeOf<string>()
  })

  it('leaves a virtual field unknown through a generated TypeInfo', () => {
    expectTypeOf<GetFieldValueType<GeneratedTypeInfo, 'wordCount'>>().toEqualTypeOf<unknown>()
  })

  it('lets a statically declared outputType win over the stored column', () => {
    expectTypeOf<GetFieldValueType<MixedTypeInfo, 'badge'>>().toEqualTypeOf<string>()
  })

  it('keeps a sibling of a declaring field on its own column type', () => {
    expectTypeOf<GetFieldValueType<MixedTypeInfo, 'publishedAt'>>().toEqualTypeOf<Date | null>()
  })

  it('is unknown when the key names several fields', () => {
    expectTypeOf<
      GetFieldValueType<GeneratedTypeInfo, 'title' | 'publishedAt'>
    >().toEqualTypeOf<unknown>()
    expectTypeOf<GetFieldValueType<MixedTypeInfo, 'title' | 'badge'>>().toEqualTypeOf<unknown>()
  })

  it('falls back to unknown when the TypeInfo carries no item facts', () => {
    expectTypeOf<GetFieldValueType<BareTypeInfo, 'title'>>().toEqualTypeOf<unknown>()
  })
})

describe("a field builder's hooks through the config surface", () => {
  it('types a stored field precisely, and rejects the wrong return type', () => {
    void list<GeneratedStoredTypeInfo>({
      fields: {
        title: text({
          hooks: {
            resolveOutput: ({ value }) => {
              expectTypeOf(value).toEqualTypeOf<string>()
              return value.toUpperCase()
            },
          },
        }),
        publishedAt: timestamp({
          hooks: {
            resolveOutput: ({ value }) => {
              expectTypeOf(value).toEqualTypeOf<Date | null>()
              return value
            },
          },
        }),
        badge: text({
          hooks: {
            // @ts-expect-error -- a Date is not this field's stored `string`
            resolveOutput: () => new Date(),
          },
        }),
      },
    })
  })

  it('leaves a virtual field unknown, since a generated TypeInfo carries no static face for it', () => {
    void list<GeneratedTypeInfo>({
      fields: {
        title: text(),
        publishedAt: timestamp(),
        badge: text(),
        wordCount: virtual({
          type: 'number',
          hooks: {
            resolveOutput: ({ value }) => {
              expectTypeOf(value).toEqualTypeOf<unknown>()
              return 1
            },
          },
        }),
      },
    })
  })

  it('lets a statically declared outputType win over the stored column', () => {
    void list<MixedTypeInfo>({
      fields: {
        title: text(),
        publishedAt: timestamp({
          hooks: {
            resolveOutput: ({ value }) => {
              expectTypeOf(value).toEqualTypeOf<Date | null>()
              return value
            },
          },
        }),
        badge: {
          type: 'badge',
          outputType: 'string',
          hooks: {
            resolveOutput: ({ value }) => {
              expectTypeOf(value).toEqualTypeOf<string>()
              return value.toUpperCase()
            },
          },
        },
      },
    })
  })
})
