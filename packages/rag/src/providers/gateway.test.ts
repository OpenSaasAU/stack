import { describe, it, expect, vi, beforeEach } from 'vitest'

const embed = vi.fn()
const embedMany = vi.fn()
vi.mock('ai', () => ({ embed, embedMany }))

import { GatewayEmbeddingProvider } from './gateway.js'
import { createEmbeddingProvider } from './index.js'
import { gatewayEmbeddings } from '../config/index.js'

describe('GatewayEmbeddingProvider', () => {
  beforeEach(() => {
    embed.mockReset()
    embedMany.mockReset()
  })

  it('knows dimensions of common models statically', () => {
    const small = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'openai/text-embedding-3-small' }),
    )
    expect(small.dimensions).toBe(1536)
    expect(small.type).toBe('gateway')
    expect(
      new GatewayEmbeddingProvider(gatewayEmbeddings({ model: 'openai/text-embedding-3-large' }))
        .dimensions,
    ).toBe(3072)
  })

  it('requires dimensions for an unknown model', () => {
    expect(() => new GatewayEmbeddingProvider(gatewayEmbeddings({ model: 'x/unknown' }))).toThrow(
      /set `dimensions`/,
    )
    expect(
      new GatewayEmbeddingProvider(gatewayEmbeddings({ model: 'x/unknown', dimensions: 8 }))
        .dimensions,
    ).toBe(8)
  })

  it('is created by the factory', () => {
    const provider = createEmbeddingProvider(
      gatewayEmbeddings({ model: 'openai/text-embedding-3-small' }),
    )
    expect(provider).toBeInstanceOf(GatewayEmbeddingProvider)
  })

  it('embeds through the AI SDK', async () => {
    embed.mockResolvedValue({ embedding: [1, 2] })
    const provider = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'a/b', dimensions: 2 }),
    )
    expect(await provider.embed('hi')).toEqual([1, 2])
    expect(embed).toHaveBeenCalledWith({ model: 'a/b', value: 'hi' })
  })

  it('rejects a vector that does not match the declared dimensions', async () => {
    embed.mockResolvedValue({ embedding: [1, 2, 3] })
    const provider = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'a/b', dimensions: 2 }),
    )
    await expect(provider.embed('x')).rejects.toThrow('returned 3 dimensions, but 2 were declared')
  })

  it('rejects empty text', async () => {
    const provider = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'a/b', dimensions: 2 }),
    )
    await expect(provider.embed('  ')).rejects.toThrow('empty text')
  })

  it('batches, zero-filling empty entries', async () => {
    embedMany.mockResolvedValue({
      embeddings: [
        [1, 1],
        [2, 2],
      ],
    })
    const provider = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'a/b', dimensions: 2 }),
    )
    expect(await provider.embedBatch(['a', '', 'b'])).toEqual([
      [1, 1],
      [0, 0],
      [2, 2],
    ])
    expect(embedMany).toHaveBeenCalledWith({ model: 'a/b', values: ['a', 'b'] })
  })

  it('wraps provider failures', async () => {
    embed.mockRejectedValue(new Error('boom'))
    const provider = new GatewayEmbeddingProvider(
      gatewayEmbeddings({ model: 'a/b', dimensions: 2 }),
    )
    await expect(provider.embed('x')).rejects.toThrow('Gateway embedding generation failed: boom')
  })
})
