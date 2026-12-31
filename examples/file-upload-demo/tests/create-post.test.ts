import { expect, it, vi } from 'vitest'
import { createPost } from '../app/custom-form/actions'

const create = vi.hoisted(() => vi.fn())

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/.opensaas/context', () => ({ getContext: async () => ({ db: { Post: { create } } }) }))

it('answers with the id alone, never the stored file details', async () => {
  create.mockResolvedValue({ id: 'p1', attachment: { storageProvider: 'private', filename: 'a' } })

  const result = await createPost({ title: 't', content: 'c', coverImage: null, attachment: null })

  expect(result).toEqual({ success: true, id: 'p1' })
})
