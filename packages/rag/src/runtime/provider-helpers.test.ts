import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProviderFromEnv, getProviderConfigFromEnv } from './provider-helpers.js'

describe('the Ollama provider these helpers build from the environment', () => {
  const saved = { ...process.env }

  beforeEach(() => {
    delete process.env.OLLAMA_BASE_URL
    delete process.env.OLLAMA_EMBEDDING_DIMENSIONS
    process.env.EMBEDDING_PROVIDER = 'ollama'
  })

  afterEach(() => {
    process.env = { ...saved }
    vi.unstubAllGlobals()
  })

  it('carries nomic-embed-text’s 768 dimensions when the environment names none', () => {
    expect(createProviderFromEnv().dimensions).toBe(768)
    expect(getProviderConfigFromEnv()).toMatchObject({ type: 'ollama', dimensions: 768 })
  })

  it('takes the declared size for a model of another width', () => {
    process.env.OLLAMA_EMBEDDING_DIMENSIONS = '1024'

    expect(createProviderFromEnv().dimensions).toBe(1024)
    expect(getProviderConfigFromEnv()).toMatchObject({ dimensions: 1024 })
  })

  it('prefers an explicit override to the environment', () => {
    process.env.OLLAMA_EMBEDDING_DIMENSIONS = '1024'

    expect(createProviderFromEnv({ dimensions: 384 }).dimensions).toBe(384)
  })

  it('refuses a declared size that is not a positive integer', () => {
    process.env.OLLAMA_EMBEDDING_DIMENSIONS = 'lots'

    expect(() => createProviderFromEnv()).toThrow(
      'OLLAMA_EMBEDDING_DIMENSIONS is "lots", which is not a positive integer.',
    )
  })

  it('pads an empty input to a zero vector of the model’s width', async () => {
    const answer = new Array<number>(768).fill(0.5)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ embedding: answer, model: 'nomic' }))),
    )

    const provider = createProviderFromEnv()
    const [real, padded] = await provider.embedBatch(['hello', ''])

    expect(real).toEqual(answer)
    expect(padded).toHaveLength(768)
    expect(padded.every((value) => value === 0)).toBe(true)
  })
})
