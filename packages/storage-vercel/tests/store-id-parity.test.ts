import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { head } from '@vercel/blob'
import { VercelBlobStorageProvider } from '../src/index.js'

const TOKENS = ['vercel_blob_rw_abc123XYZ_secretvalue', 'vercel_blob_rw_store9_a_b']

describe('store id derivation parity with @vercel/blob', () => {
  let server: Server
  let seenStoreId: string | undefined
  let previousApiUrl: string | undefined

  beforeAll(async () => {
    server = createServer((req, res) => {
      const header = req.headers['x-vercel-blob-store-id']
      seenStoreId = Array.isArray(header) ? header[0] : header
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { code: 'not_found', message: 'not found' } }))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    previousApiUrl = process.env.VERCEL_BLOB_API_URL
    const address = server.address()
    if (address === null || typeof address === 'string')
      throw new Error('server did not bind a port')
    process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    if (previousApiUrl === undefined) delete process.env.VERCEL_BLOB_API_URL
    else process.env.VERCEL_BLOB_API_URL = previousApiUrl
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })

  it.each(TOKENS)('derives the same store id as the SDK for %s', async (token) => {
    seenStoreId = undefined
    await head('probe.txt', { token }).catch(() => undefined)

    const provider = new VercelBlobStorageProvider({ type: 'vercel-blob', token })
    expect(seenStoreId).toBeTruthy()
    expect(provider.getUrl('probe.txt')).toBe(
      `https://${seenStoreId}.public.blob.vercel-storage.com/probe.txt`,
    )
  })
})
