# RAG Integration Specification

**Status**: Superseded — historical record, do not build from this
**Package**: `@opensaas/stack-rag`
**Version**: 0.2.0

> **Superseded by [`specs/prisma-8/architecture-spec.md`](prisma-8/architecture-spec.md).**
>
> The pluggable storage layer this document specifies — `createVectorStorage()`,
> `registerVectorStorage()`, `pgvectorStorage()`, `sqliteVssStorage()`,
> `jsonStorage()` and the `@opensaas/stack-rag/storage` entry point — no longer
> exists. An embedding is now a native pgvector column, and search is
> `nearest()` on the secured read surface, an engine-owned terminal that scopes
> and ranks in one query. See
> [ADR-0045](https://github.com/OpenSaasAU/stack/blob/f07a3b049323adaf0dc24eb7ffb1a43ab1f60d42/docs/adr/0045-vector-search-is-an-engine-owned-terminal-over-a-native-vector-column.md)
> for that decision, and
> [ADR-0065](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0065-the-extension-contract-space-is-a-generator-emission-and-prisma-runs-create-extension.md)
> for how pgvector is provisioned and enabled.
>
> Kept for the history of how the package got here. Every API below is read as a
> record of what was, not as documentation of what is — for that, see the
> [RAG package reference](../docs/content/reference/rag.md).

## Overview

This document specifies the RAG (Retrieval-Augmented Generation) integration for OpenSaas Stack, enabling developers to easily add vector embeddings and semantic search to their applications.

**Breaking Change (v0.2.0)**: Migrated from `withRAG()` wrapper to `ragPlugin()` for better scalability and composition.

## Goals

1. **Easy integration**: Add semantic search with minimal configuration
2. **Multiple abstraction levels**: From automatic to manual control
3. **Provider flexibility**: Support OpenAI, Ollama, and custom providers
4. **Storage flexibility**: Support pgvector, SQLite VSS, and JSON storage
5. **MCP integration**: Automatic semantic search tools for AI assistants
6. **Access control**: Respect existing access control rules in all searches

## Implementation Status

### ✅ Completed

1. **Plugin System** (`packages/rag/src/config/`)
   - `ragPlugin()` - Plugin-based configuration (**NEW in v0.2.0**)
   - Helper functions: `openaiEmbeddings()`, `ollamaEmbeddings()`, `pgvectorStorage()`, etc.
   - Type-safe configuration with normalization
   - **REMOVED**: `withRAG()` wrapper (breaking change)

2. **Embedding Providers** (`packages/rag/src/providers/`)
   - `EmbeddingProvider` interface
   - `OpenAIEmbeddingProvider` - Full OpenAI embeddings API support
   - `OllamaEmbeddingProvider` - Local Ollama integration
   - Provider registry for custom providers
   - Factory pattern: `createEmbeddingProvider(config)`

3. **Vector Storage Backends** (`packages/rag/src/storage/`)
   - `VectorStorage` interface
   - `JsonVectorStorage` - JavaScript-based similarity search (development)
   - `PgVectorStorage` - PostgreSQL pgvector integration
   - `SqliteVssStorage` - SQLite VSS integration
   - Storage registry for custom backends
   - Factory pattern: `createVectorStorage(config)`
   - Utility functions: `cosineSimilarity()`, `dotProduct()`, `l2Distance()`

4. **Field Types** (`packages/rag/src/fields/`)
   - `embedding()` field type with:
     - Prisma JSON type generation
     - TypeScript type generation
     - Zod schema validation
     - Auto-generation from source fields
     - Chunking configuration
     - Provider selection

5. **Documentation**
   - Comprehensive CLAUDE.md with architecture patterns
   - User-friendly README.md with quick start
   - This specification document

6. **Package Infrastructure**
   - TypeScript build configuration
   - Package.json with proper exports
   - Peer dependencies (openai as optional)
   - Monorepo integration

### 🚧 Remaining Work

1. **Automatic Hooks** - ✅ **IMPLEMENTED in ragPlugin** (v0.2.0)
   - ✅ Inject `resolveInput` hooks into embedding fields with `sourceField`
   - ✅ Detect source field changes (hash comparison)
   - ✅ Automatic embedding regeneration
   - ⏳ Batch embedding generation for multiple items (future)

2. **Runtime Utilities** - ✅ **IMPLEMENTED** (v0.2.0) (`packages/rag/src/runtime/`)
   - ✅ `generateEmbedding()` - High-level embedding generation with chunking support
   - ✅ `generateEmbeddings()` - Batch embedding generation
   - ✅ `semanticSearch()` - Simplified search API
   - ✅ `findSimilar()` - Find similar items by ID
   - ✅ `chunkText()` - Text chunking strategies (recursive, sentence, sliding-window, token-aware)
   - ✅ `batchProcess()` - Batch processing with progress tracking
   - ✅ `RateLimiter` - Rate limiting utilities
   - ✅ `ProcessingQueue` - Concurrent processing queue
   - ✅ Helper functions: `hashText()`, `validateEmbeddingDimensions()`, `mergeEmbeddings()`

3. **MCP Integration** - ✅ **IMPLEMENTED in ragPlugin** (v0.2.0)
   - ✅ Automatic semantic search tools via `ragPlugin`
   - ✅ Per-list tool generation (e.g., `semantic_search_article`)
   - ✅ Integration with core MCP runtime
   - ✅ Access control in MCP tools

4. **High-Level Field Wrapper** - ✅ **IMPLEMENTED** (v0.2.0)
   - ✅ `searchable(field, options)` wrapper for automatic RAG
   - ✅ Example: `searchable(text(), { provider: 'openai' })`
   - ✅ Automatically adds embedding field + hooks
   - ✅ Supports custom embedding field names
   - ✅ Simplified options (provider, dimensions, chunking)
   - ✅ Backward compatible with manual `embedding()` pattern

5. **Example Application** (`examples/rag-demo/`)
   - Document search interface
   - Chatbot with knowledge base
   - MCP server integration
   - Multiple provider demonstration

6. **Testing**
   - Provider tests (OpenAI, Ollama)
   - Storage tests (JSON, pgvector, sqlite-vss)
   - Field type tests
   - Integration tests
   - MCP tool tests

7. **CLI Integration**
   - Update `@opensaas/cli init` to include RAG option
   - Generate boilerplate RAG configuration
   - Install required dependencies

## Architecture

### Plugin Pattern (v0.2.0)

Uses the new plugin system for better composition:

```typescript
export function ragPlugin(config: RAGConfig): Plugin {
  return {
    name: 'rag',
    version: '0.1.0',

    init: async (context) => {
      // Find embedding fields with autoGenerate
      // Inject afterOperation hooks for automatic embedding generation
      // Register MCP tools for semantic search
      // Store config in context._pluginData.rag
    },
  }
}
```

### Embedding Field Architecture

Embedding fields are self-contained following stack patterns:

```typescript
export function embedding(options): EmbeddingField {
  return {
    type: 'embedding',
    ...options,

    // Validation
    getZodSchema: () => z.object({ vector, metadata }).nullable().optional(),

    // Database storage (JSON for portability)
    getPrismaType: () => ({ type: 'Json', modifiers: '?' }),

    // TypeScript types
    getTypeScriptType: () => ({ type: 'StoredEmbedding | null', optional: true }),
  }
}
```

### Provider Registry Pattern

Extensible provider system:

```typescript
const providerFactories = new Map<string, Factory>()

providerFactories.set('openai', (config) => new OpenAIEmbeddingProvider(config))
providerFactories.set('ollama', (config) => new OllamaEmbeddingProvider(config))

// Users can register custom providers
export function registerEmbeddingProvider(type, factory) {
  providerFactories.set(type, factory)
}
```

### Storage Registry Pattern

Similar to providers:

```typescript
const storageFactories = new Map<string, Factory>()

storageFactories.set('json', () => new JsonVectorStorage())
storageFactories.set('pgvector', (config) => new PgVectorStorage(config))
storageFactories.set('sqlite-vss', (config) => new SqliteVssStorage(config))

export function registerVectorStorage(type, factory) {
  storageFactories.set(type, factory)
}
```

### Access Control Integration

All searches go through access-controlled context:

```typescript
async search(listKey, fieldName, queryVector, options) {
  const { context, where = {} } = options
  const dbKey = getDbKey(listKey)
  const model = context.db[dbKey]

  // Access control applied automatically via context
  const items = await model.findMany({ where })

  // Calculate similarity and return results
}
```

## Data Model

### StoredEmbedding Type

```typescript
type StoredEmbedding = {
  vector: number[]
  metadata: {
    model: string // e.g., 'text-embedding-3-small'
    provider: string // e.g., 'openai'
    dimensions: number // e.g., 1536
    generatedAt: string // ISO timestamp
    sourceHash?: string // SHA-256 of source text (for change detection)
  }
}
```

Stored as JSON in Prisma:

```prisma
model Article {
  id                String  @id @default(cuid())
  content           String
  contentEmbedding  Json?
}
```

### SearchResult Type

```typescript
type SearchResult<T> = {
  item: T // The matching record
  score: number // Similarity score (0-1, higher is more similar)
  distance: number // Distance metric (depends on backend)
}
```

## Usage Examples

### Basic Setup with searchable() Wrapper (v0.2.0)

```typescript
import { config } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { ragPlugin, openaiEmbeddings, pgvectorStorage } from '@opensaas/stack-rag'
import { searchable } from '@opensaas/stack-rag/fields'

export default config({
  plugins: [
    ragPlugin({
      provider: openaiEmbeddings({ apiKey: process.env.OPENAI_API_KEY! }),
      storage: pgvectorStorage(),
    }),
  ],
  db: { provider: 'postgresql', url: process.env.DATABASE_URL! },
  lists: {
    Article: list({
      fields: {
        // Using searchable() wrapper - automatically creates contentEmbedding field
        content: searchable(text(), {
          provider: 'openai',
          dimensions: 1536,
        }),
      },
    }),
  },
})
```

**Alternative: Manual Pattern**

The manual pattern is still supported for advanced use cases:

```typescript
import { embedding } from '@opensaas/stack-rag/fields'

fields: {
  content: text(),
  contentEmbedding: embedding({
    sourceField: 'content',
    provider: 'openai',
    dimensions: 1536,
    autoGenerate: true,
  }),
}
```

### Semantic Search

```typescript
import { createEmbeddingProvider, createVectorStorage } from '@opensaas/stack-rag'

const provider = createEmbeddingProvider({
  type: 'openai',
  apiKey: process.env.OPENAI_API_KEY!,
})

const queryVector = await provider.embed('articles about AI')

const storage = createVectorStorage({ type: 'pgvector' })
const results = await storage.search('Article', 'contentEmbedding', queryVector, {
  limit: 10,
  minScore: 0.7,
  context,
})
```

### Local Development with Ollama

```typescript
ragPlugin({
  provider: ollamaEmbeddings({
    baseURL: 'http://localhost:11434',
    model: 'nomic-embed-text',
  }),
  storage: jsonStorage(), // No DB extensions needed
})
```

## Database Considerations

### PostgreSQL with pgvector

Best for production deployments:

```sql
-- Enable extension
CREATE EXTENSION vector;

-- Optional: Create index for faster search
CREATE INDEX article_embedding_idx
ON "Article" USING ivfflat (("contentEmbedding"->>'vector')::vector(1536))
WITH (lists = 100);
```

### SQLite with VSS

Good for SQLite-based apps:

```sql
-- Load VSS extension (method depends on SQLite setup)
```

### JSON Storage

No setup needed. Embeddings stored as JSON, similarity computed in JavaScript. Good for:

- Development
- Small datasets (<10k documents)
- Any database (no extensions required)

## Performance Considerations

1. **Embedding Generation**
   - Use `embedBatch()` for multiple texts
   - Implement rate limiting (default: 100 req/min)
   - Cache embeddings using source hash

2. **Vector Search**
   - pgvector with indexes: Sub-second for millions of vectors
   - JSON storage: O(n) search, acceptable for <10k vectors
   - Consider chunking for long documents

3. **Storage**
   - JSON: ~6KB per 1536-dimensional embedding
   - pgvector: More compact binary storage
   - Consider separate embeddings table for very large datasets

## Future Enhancements

1. **Chunking Strategies**
   - Recursive text splitter
   - Sentence-based chunking
   - Sliding window chunking
   - Token-aware chunking

2. **Additional Providers**
   - Cohere embeddings
   - HuggingFace transformers
   - Local transformers.js
   - Voyage AI

3. **Additional Storage**
   - Pinecone integration
   - Qdrant integration
   - Weaviate integration
   - Chroma integration

4. **Advanced Features**
   - Hybrid search (keyword + semantic)
   - Re-ranking
   - Embedding caching layer
   - Automatic re-embedding on provider change
   - Multi-vector per document
   - Cross-encoder re-ranking

5. **UI Components**
   - Semantic search input
   - Similarity visualization
   - Embedding inspection
   - Vector space visualization

## Migration Path

### For Existing Apps

1. Install package: `pnpm add @opensaas/stack-rag openai`
2. Add `ragPlugin()` to your config's `plugins` array
3. Add `embedding()` fields
4. Run `pnpm generate && pnpm db:push`
5. Embeddings auto-generated on create/update

### Storage Backend Changes

Embeddings are stored as portable JSON, so changing backends is seamless:

```typescript
// From JSON to pgvector
storage: pgvectorStorage() // Update config

pnpm generate
pnpm db:push

// Existing embeddings work immediately
```

## Testing Strategy

1. **Unit Tests**
   - Provider tests with mocked APIs
   - Storage tests with test database
   - Field type generation tests
   - Utility function tests

2. **Integration Tests**
   - Full RAG workflow (embed → store → search)
   - Access control enforcement
   - MCP tool generation and execution

3. **E2E Tests**
   - Example app with real providers
   - Semantic search accuracy
   - Performance benchmarks

## Security Considerations

1. **API Keys**
   - Store in environment variables
   - Never commit to repository
   - Rotate regularly

2. **Access Control**
   - All searches respect access control
   - No direct Prisma access bypassing context
   - Session validation in MCP tools

3. **Input Validation**
   - Zod schemas validate all inputs
   - Vector dimension validation
   - Rate limiting on embedding generation

## Dependencies

### Required

- `@opensaas/stack-core` (workspace)
- `zod` (validation)

### Optional Peer Dependencies

- `openai` (for OpenAI provider)

### Dev Dependencies

- `typescript`
- `vitest`
- `@vitest/ui`
- `@vitest/coverage-v8`

## Conclusion

The RAG integration is now feature-complete for v0.2.0 with:

- ✅ Plugin system (v0.2.0)
- ✅ Automatic hooks for embedding generation
- ✅ Embedding providers (OpenAI, Ollama)
- ✅ Vector storage (pgvector, sqlite-vss, JSON)
- ✅ Field types
- ✅ Runtime utilities (chunking, search, batch processing)
- ✅ MCP integration
- ✅ Comprehensive documentation
- ✅ Test coverage (338 tests)

Remaining work focuses on:

- Additional examples and demos
- CLI integration
- Performance optimizations
- Additional providers and storage backends

The architecture follows OpenSaas Stack patterns and is fully extensible for custom providers and storage backends.
