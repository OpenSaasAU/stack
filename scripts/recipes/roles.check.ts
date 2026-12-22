import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alice, anonymous, bob, draft, published } from './people.ts'

const admin = anonymous.withSession({ userId: bob.id, role: 'admin' })

test('nobody but an admin can change a role, their own included', async () => {
  await assert.rejects(
    alice.as.db.User.update({ where: { id: alice.id }, data: { role: 'admin' } }),
    /field-level access denied/,
  )
  const promoted = await admin.db.User.update({ where: { id: alice.id }, data: { role: 'admin' } })
  assert.equal(promoted?.role, 'admin')
})

test('an admin sees every user and draft, and anyone else only their own', async () => {
  assert.equal((await admin.db.User.all()).length, 2)
  assert.equal((await bob.as.db.User.all()).length, 1)
  assert.equal((await admin.db.Post.all()).length, 2)
  assert.deepEqual(
    (await bob.as.db.Post.all()).map((post) => post.id),
    [published.id],
  )
})

test("an admin can publish or delete a post, but not rewrite its author's words", async () => {
  await assert.rejects(
    admin.db.Post.update({ where: { id: draft.id }, data: { title: 'Rewritten' } }),
    /field-level access denied/,
  )
  const updated = await admin.db.Post.update({
    where: { id: draft.id },
    data: { status: 'published' },
  })
  assert.equal(updated?.status, 'published')
  assert.equal(await bob.as.db.Post.delete({ where: { id: draft.id } }), null)
  assert.notEqual(await admin.db.Post.delete({ where: { id: draft.id } }), null)
})
