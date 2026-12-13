/**
 * @opensaas/stack-rag
 * RAG and AI embeddings integration for OpenSaas Stack
 */

export { openaiEmbeddings, ollamaEmbeddings, gatewayEmbeddings } from './config/index.js'

export { ragPlugin } from './config/plugin.js'

export type { RAGRuntimeServices } from './runtime/types.js'

export type {
  RAGConfig,
  NormalizedRAGConfig,
  EmbeddingProviderConfig,
  OpenAIEmbeddingConfig,
  OllamaEmbeddingConfig,
  GatewayEmbeddingConfig,
  ChunkingConfig,
  ChunkingConfigStrategy,
  EmbeddingMetadata,
  StoredEmbedding,
  SearchResult,
  EmbeddingsIndex,
  EmbeddedDocument,
  EmbeddingChunk,
} from './config/types.js'

export type {
  EmbeddingIndexConfig,
  ResolvedEmbeddingIndex,
  VectorColumnType,
  VectorIndexMethod,
} from './fields/embedding.js'
