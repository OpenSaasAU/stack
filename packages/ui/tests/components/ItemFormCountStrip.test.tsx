import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { buildDetailsItemData, composeItemViewRead } from '../../src/components/ItemForm.js'
import { prepareItemForm } from '../../src/lib/prepareItemForm.js'
import { transformItemFormData } from '../../src/lib/useItemForm.js'
import { deriveItemViewLayout } from '../../src/lib/deriveItemView.js'

function makeConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Post: {
        fields: {
          title: text(),
          comments: relationship({ ref: 'Comment.post', many: true }),
        },
        access: { operation: { query: () => true, create: () => true, update: () => true } },
      },
      Comment: {
        fields: {
          body: text(),
          post: relationship({ ref: 'Post.comments' }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
    },
  }
}

describe('ItemForm derived item-view pipeline (issue #797 regression)', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(makeConfig(), null)
  }, 120_000)

  afterAll(async () => {
    await harness?.close()
  })

  it('never lets the section branch payload survive fetch -> details data -> submit transform', async () => {
    const config = makeConfig()
    const layout = deriveItemViewLayout(config, 'Post')
    expect(layout.sections).toHaveLength(1)

    const context = harness.context as unknown as AccessContext

    const post = await context.db.Post.create({ data: { title: 'Hello' } })
    await context.db.Comment.create({
      data: { body: 'Nice post', post: { connect: { id: post?.id } } },
    })

    const itemData = await composeItemViewRead(
      context.db.Post.where({ id: post?.id as string }),
      config.lists.Post,
      layout,
    ).first()
    if (!itemData) throw new Error('the item view read returned nothing')
    expect(itemData.comments).toMatchObject({ total: 1 })

    const detailsItemData = buildDetailsItemData(itemData, layout)
    expect(detailsItemData).not.toHaveProperty('comments')
    expect(detailsItemData).toMatchObject({ id: post?.id, title: 'Hello' })

    const detailsListConfig = {
      ...config.lists.Post,
      fields: Object.fromEntries(
        layout.detailsFields.map((fieldName) => [fieldName, config.lists.Post.fields[fieldName]]),
      ),
    }

    const { serializableFields, initialData } = await prepareItemForm(
      context,
      config,
      'Post',
      detailsListConfig,
      detailsItemData,
      'update',
    )

    const submitted = transformItemFormData(serializableFields, initialData)

    expect(submitted).not.toHaveProperty('_count')
    expect(submitted).toEqual({ title: 'Hello' })
  })

  it('drops `_count` even if it somehow survived into the form fields map (hardening)', () => {
    const fields = { title: { type: 'text' } }
    const formData = { title: 'Hello', _count: { comments: 5 } }
    expect(transformItemFormData(fields, formData)).toEqual({ title: 'Hello' })
  })
})
