'use server'

import { getContext } from '@/.opensaas/context'
import { createEmbeddingProvider } from '@opensaas/stack-rag/providers'

export interface SearchResult {
  id: string
  title: string
  content: string
  category: string
  score: number
}

const MAX_LIMIT = 20
const MAX_QUERY_LENGTH = 500

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback
}

export async function searchKnowledge(
  query: string,
  options?: { limit?: number; minScore?: number }
): Promise<SearchResult[]> {
  const { limit: requestedLimit = 5, minScore: requestedMinScore = 0.2 } = options || {}
  const limit = Math.trunc(clamp(requestedLimit, 1, MAX_LIMIT, 5))
  const minScore = clamp(requestedMinScore, 0, 1, 0.2)

  if (typeof query !== 'string' || query.trim().length === 0) {
    return []
  }
  if (query.length > MAX_QUERY_LENGTH) {
    throw new Error('Query is too long')
  }

  try {
    const context = await getContext()

    const provider = createEmbeddingProvider({
      type: 'openai',
      apiKey: process.env.OPENAI_API_KEY!,
      model: 'text-embedding-3-small',
    })

    const queryVector = await provider.embed(query)

    const matches = await context.db.KnowledgeBase.nearest(
      'contentEmbedding',
      queryVector,
      {
        limit,
        minScore,
      }
    )

    return matches.map((match) => ({
      id: match.item.id,
      title: match.item.title,
      content: match.item.content,
      category: match.item.category,
      score: match.score,
    }))
  } catch (error) {
    console.error('Search error:', error)
    throw new Error('Failed to perform semantic search')
  }
}
