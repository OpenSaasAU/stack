import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import sharp from 'sharp'
import { alice, bob, published } from './people.ts'

after(() => rm('public/uploads', { recursive: true, force: true }))

const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'red' } })
  .png()
  .toBuffer()
const where = { id: published.id }

test('the author can add a cover, and it is stored on disk', async () => {
  const cover = new File([new Uint8Array(png)], 'cover.png', { type: 'image/png' })
  const post = await alice.as.db.Post.update({ where, data: { cover } })
  assert.equal(post?.cover?.mimeType, 'image/png')
  assert.ok(existsSync(path.join('public/uploads/covers', post.cover.filename)))
})

test('a file that is not an image is refused', async () => {
  const cover = new File(['<script>'], 'cover.html', { type: 'text/html' })
  await assert.rejects(
    alice.as.db.Post.update({ where, data: { cover } }),
    /not a recognized image format/,
  )
})

test('nobody else can change the cover', async () => {
  assert.equal(await bob.as.db.Post.update({ where, data: { cover: null } }), null)
})
