import { existsSync, readFileSync } from 'node:fs'
import type { EmbeddingsIndex } from '@opensaas/stack-rag'

export interface DocsChunkMatch {
  documentId: string
  title?: string
  content: string
  chunkIndex: number
  metadata?: Record<string, unknown>
  score: number
}

const cached = new Map<string, EmbeddingsIndex>()

function loadIndex(filePath: string): EmbeddingsIndex {
  const hit = cached.get(filePath)
  if (hit) return hit
  if (!existsSync(filePath)) {
    throw new Error(`Embeddings file not found: ${filePath}. Run embeddings generation first.`)
  }
  const index = JSON.parse(readFileSync(filePath, 'utf-8')) as EmbeddingsIndex
  cached.set(filePath, index)
  return index
}

function dot(a: readonly number[], b: readonly number[]): number {
  let total = 0
  for (let i = 0; i < a.length; i++) total += a[i] * b[i]
  return total
}

function similarity(a: readonly number[], b: readonly number[]): number {
  const norm = Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b))
  if (norm === 0) return 0
  return (dot(a, b) / norm + 1) / 2
}

export function searchEmbeddings(
  filePath: string,
  queryVector: number[],
  options: { limit?: number; minScore?: number } = {},
): DocsChunkMatch[] {
  const { limit = 10, minScore = 0 } = options
  const index = loadIndex(filePath)

  if (queryVector.length !== index.config.dimensions) {
    throw new Error(
      `Query vector dimensions (${queryVector.length}) don't match index dimensions (${index.config.dimensions})`,
    )
  }

  const matches: DocsChunkMatch[] = []
  for (const [documentId, document] of Object.entries(index.documents)) {
    for (const chunk of document.chunks) {
      const score = similarity(queryVector, chunk.embedding)
      if (score < minScore) continue
      matches.push({
        documentId,
        title: document.title,
        content: chunk.text,
        chunkIndex: chunk.metadata.chunkIndex,
        metadata: chunk.metadata,
        score,
      })
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit)
}
