// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'

type RichText = typeof import('../src/fields/richText.js').richText

const COLD_IMPORT_TIMEOUT_MS = 30_000

describe('server path without a DOM', () => {
  let richText: RichText

  beforeAll(async () => {
    expect(typeof document).toBe('undefined')
    ;({ richText } = await import('../src/fields/richText.js'))
  }, COLD_IMPORT_TIMEOUT_MS)

  it('loads richText and validates', () => {
    expect(typeof document).toBe('undefined')
    const schema = richText({ features: { link: {} } }).getZodSchema!('content', 'create')
    expect(schema.safeParse({ type: 'doc', content: [{ type: 'paragraph' }] }).success).toBe(true)
  })
})
