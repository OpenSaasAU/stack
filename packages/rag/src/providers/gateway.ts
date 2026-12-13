import type { EmbeddingProvider } from './types.js'
import type { GatewayEmbeddingConfig } from '../config/types.js'

export const GATEWAY_MODEL_DIMENSIONS: ReadonlyMap<string, number> = new Map([
  ['openai/text-embedding-3-small', 1536],
  ['openai/text-embedding-3-large', 3072],
  ['openai/text-embedding-ada-002', 1536],
])

type GatewayAI = {
  embed: (params: { model: string; value: string }) => Promise<{ embedding: number[] }>
  embedMany: (params: { model: string; values: string[] }) => Promise<{ embeddings: number[][] }>
}

async function getAI(): Promise<GatewayAI> {
  try {
    return (await import('ai')) as unknown as GatewayAI
  } catch {
    throw new Error('AI SDK package not found. Install it with: npm install ai')
  }
}

/** Requires the `ai` package (optional peer dependency). */
export class GatewayEmbeddingProvider implements EmbeddingProvider {
  readonly type = 'gateway'
  readonly model: string
  readonly dimensions: number

  constructor(config: GatewayEmbeddingConfig) {
    this.model = config.model
    const dimensions = config.dimensions ?? GATEWAY_MODEL_DIMENSIONS.get(config.model)
    if (dimensions === undefined) {
      throw new Error(
        `Unknown gateway embedding model "${config.model}": set \`dimensions\` explicitly.`,
      )
    }
    this.dimensions = dimensions
  }

  private assertWidth(embedding: number[]): void {
    if (embedding.length !== this.dimensions) {
      throw new Error(
        `model "${this.model}" returned ${embedding.length} dimensions, but ${this.dimensions} were declared`,
      )
    }
  }

  async embed(text: string): Promise<number[]> {
    if (!text || text.trim().length === 0) {
      throw new Error('Cannot generate embedding for empty text')
    }
    try {
      const ai = await getAI()
      const { embedding } = await ai.embed({ model: this.model, value: text })
      this.assertWidth(embedding)
      return embedding
    } catch (error) {
      throw new Error(`Gateway embedding generation failed: ${(error as Error).message}`)
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return []

    const validTexts: string[] = []
    const validIndices: number[] = []
    texts.forEach((text, index) => {
      if (text && text.trim().length > 0) {
        validTexts.push(text)
        validIndices.push(index)
      }
    })

    if (validTexts.length === 0) {
      throw new Error('Cannot generate embeddings for all empty texts')
    }

    try {
      const ai = await getAI()
      const { embeddings } = await ai.embedMany({ model: this.model, values: validTexts })
      const results: number[][] = texts.map(() => new Array<number>(this.dimensions).fill(0))
      embeddings.forEach((embedding, i) => {
        this.assertWidth(embedding)
        results[validIndices[i]] = embedding
      })
      return results
    } catch (error) {
      throw new Error(`Gateway batch embedding generation failed: ${(error as Error).message}`)
    }
  }
}

/**
 * @example
 * ```typescript
 * const provider = createGatewayProvider({ type: 'gateway', model: 'openai/text-embedding-3-small' })
 * ```
 */
export function createGatewayProvider(config: GatewayEmbeddingConfig): GatewayEmbeddingProvider {
  return new GatewayEmbeddingProvider(config)
}
