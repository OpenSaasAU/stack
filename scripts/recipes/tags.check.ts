import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alice, anonymous, bob, draft, present, published } from './people.ts'

const tag = present(await bob.as.db.Tag.create({ data: { name: 'news' } }), 'tag')
const link = (postId: string) => ({
  post: { connect: { id: postId } },
  tag: { connect: { id: tag.id } },
})
const linked = present(
  await alice.as.db.PostTag.create({ data: link(published.id) }),
  'tag on own post',
)
present(await alice.as.db.PostTag.create({ data: link(draft.id) }), 'tag on own draft')

test('only the author of a post can tag it or take a tag off', async () => {
  await assert.rejects(bob.as.db.PostTag.create({ data: link(published.id) }), /access denied/)
  assert.equal(await bob.as.db.PostTag.delete({ where: { id: linked.id } }), null)
  assert.notEqual(await alice.as.db.PostTag.delete({ where: { id: linked.id } }), null)
  present(await alice.as.db.PostTag.create({ data: link(published.id) }), 'tag put back')
})

test('a post carries a tag once', async () => {
  await assert.rejects(alice.as.db.PostTag.create({ data: link(published.id) }))
})

test('tagging a draft does not reveal it', async () => {
  const tagged = { tagId: { equals: tag.id } }
  assert.equal((await anonymous.db.PostTag.where(tagged).all()).length, 1)
  assert.equal((await alice.as.db.PostTag.where(tagged).all()).length, 2)
})

test('posts can be found by tag', async () => {
  const posts = await anonymous.db.Post.where({
    tags: { some: { tagId: { equals: tag.id } } },
  }).all()
  assert.deepEqual(
    posts.map((post) => post.id),
    [published.id],
  )
})
