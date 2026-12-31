import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server'

delete process.env.OPENAI_API_KEY
delete process.env.EMBEDDING_PROVIDER

test('search loads without a key and answers with no results', async () => {
  const { POST } = await import('../app/api/search/route')
  const response = await POST(
    new NextRequest('http://localhost/api/search', {
      method: 'POST',
      body: JSON.stringify({ query: 'hooks' }),
    }),
  )

  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(body.results, [])
  assert.equal(body.searchDisabled, true)
})
