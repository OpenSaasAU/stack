import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alice, anonymous, bob, draft, present, published } from './people.ts'

const onPost = (id: string) => ({ body: 'Nice', post: { connect: { id } } })

const comment = present(
  await bob.as.db.Comment.create({ data: onPost(published.id) }),
  'comment on a published post',
)
present(await alice.as.db.Comment.create({ data: onPost(draft.id) }), 'comment on own draft')

test('the author of a comment is whoever wrote it', async () => {
  assert.equal(comment.authorId, bob.id)
  await assert.rejects(
    bob.as.db.Comment.create({
      data: { ...onPost(published.id), author: { connect: { id: alice.id } } },
    }),
    /field-level access denied/,
  )
})

test('a comment is visible exactly where its post is', async () => {
  assert.equal((await anonymous.db.Comment.all()).length, 1)
  assert.equal((await bob.as.db.Comment.all()).length, 1)
  assert.equal((await alice.as.db.Comment.all()).length, 2)
})

test('nobody can comment signed out, or on a draft they cannot see', async () => {
  assert.equal(await anonymous.db.Comment.create({ data: onPost(published.id) }), null)
  assert.equal(await bob.as.db.Comment.create({ data: onPost(draft.id) }), null)
})

test('only its author can edit or delete a comment, and it cannot move to another post', async () => {
  const where = { id: comment.id }
  assert.equal(await alice.as.db.Comment.update({ where, data: { body: 'Edited' } }), null)
  assert.equal(await alice.as.db.Comment.delete({ where }), null)
  await assert.rejects(
    bob.as.db.Comment.update({ where, data: { post: { connect: { id: draft.id } } } }),
    /field-level access denied/,
  )
  assert.equal(
    (await bob.as.db.Comment.update({ where, data: { body: 'Edited' } }))?.body,
    'Edited',
  )
  assert.notEqual(await bob.as.db.Comment.delete({ where }), null)
})
