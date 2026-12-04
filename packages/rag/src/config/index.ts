import type {
  RAGConfig,
  NormalizedRAGConfig,
  OpenAIEmbeddingConfig,
  OllamaEmbeddingConfig,
  GatewayEmbeddingConfig,
} from './types.js'

export function normalizeRAGConfig(config: RAGConfig): NormalizedRAGConfig {
  return {
    provider: config.provider || null,
    providers: config.providers || {},
    enableMcpTools: config.enableMcpTools ?? true,
    batchSize: config.batchSize || 10,
    rateLimit: config.rateLimit || 100,
  }
}

/**
 * Helper to create OpenAI embedding provider configuration
 *
 * @example
 * ```typescript
 * const provider = openaiEmbeddings({
 *   apiKey: process.env.OPENAI_API_KEY,
 *   model: 'text-embedding-3-small'
 * })
 * ```
 */
export function openaiEmbeddings(
  config: Omit<OpenAIEmbeddingConfig, 'type'>,
): OpenAIEmbeddingConfig {
  return {
    type: 'openai',
    ...config,
  }
}

/**
 * Helper to create Ollama embedding provider configuration
 *
 * @example
 * ```typescript
 * const provider = ollamaEmbeddings({
 *   baseURL: 'http://localhost:11434',
 *   model: 'nomic-embed-text',
 *   dimensions: 768,
 * })
 * ```
 */
export function ollamaEmbeddings(
  config: Omit<OllamaEmbeddingConfig, 'type'>,
): OllamaEmbeddingConfig {
  return {
    type: 'ollama',
    baseURL: config.baseURL || 'http://localhost:11434',
    model: config.model || 'nomic-embed-text',
    dimensions: config.dimensions,
  }
}

export type { RAGConfig, NormalizedRAGConfig }
export * from './types.js'

/**
 * Helper to create Vercel AI Gateway embedding provider configuration.
 * Auth is the AI SDK's own: the Vercel OIDC token on Vercel, `AI_GATEWAY_API_KEY` elsewhere.
 *
 * @example
 * ```typescript
 * const provider = gatewayEmbeddings({ model: 'openai/text-embedding-3-small' })
 * ```
 */
export function gatewayEmbeddings(
  config: Omit<GatewayEmbeddingConfig, 'type'>,
): GatewayEmbeddingConfig {
  return {
    type: 'gateway',
    ...config,
  }
}
