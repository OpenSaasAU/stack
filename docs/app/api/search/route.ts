import { NextRequest, NextResponse } from 'next/server'
import { searchEmbeddings } from '../../../lib/embeddings-search'
import { createProviderFromEnv } from '@opensaas/stack-rag/runtime'
import type { EmbeddingProvider } from '@opensaas/stack-rag/providers'
import { resolve } from 'node:path'

const EMBEDDINGS_PATH = resolve(process.cwd(), '.embeddings/docs.json')

const isSearchEnabled = (): boolean =>
  process.env.EMBEDDING_PROVIDER === 'ollama' || Boolean(process.env.OPENAI_API_KEY)

let cachedProvider: EmbeddingProvider | undefined
const getProvider = (): EmbeddingProvider => {
  if (!cachedProvider) {
    cachedProvider = createProviderFromEnv()
  }
  return cachedProvider
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { query: string; limit?: number; minScore?: number }
    const { query, limit = 10, minScore = 0.6 } = body

    if (!query || typeof query !== 'string') {
      return NextResponse.json({ error: 'Invalid query parameter' }, { status: 400 })
    }

    if (!isSearchEnabled()) {
      return NextResponse.json({
        results: [],
        query,
        count: 0,
        totalChunks: 0,
        searchDisabled: true,
      })
    }

    const provider = getProvider()

    const queryEmbedding = await provider.embed(query)

    const results = searchEmbeddings(EMBEDDINGS_PATH, queryEmbedding, { limit, minScore })

    const seenDocuments = new Map<
      string,
      {
        documentId: string
        title?: string
        content: string
        chunkIndex: number
        metadata?: Record<string, unknown>
        score: number
        bestScore: number
      }
    >()

    for (const result of results) {
      const documentId = result.documentId
      if (!documentId) continue

      const existing = seenDocuments.get(documentId)
      const isTitle = result.metadata?.isTitle === true

      if (!existing) {
        seenDocuments.set(documentId, {
          documentId,
          title: result.title,
          content: result.content,
          chunkIndex: result.chunkIndex,
          metadata: result.metadata,
          score: result.score,
          bestScore: result.score,
        })
      } else {
        const newBestScore = Math.max(existing.bestScore, result.score)

        const existingIsTitle = existing.metadata?.isTitle === true
        const shouldReplace =
          (existingIsTitle && !isTitle) ||
          (!existingIsTitle && !isTitle && result.score > existing.score)

        if (shouldReplace) {
          seenDocuments.set(documentId, {
            documentId,
            title: result.title,
            content: result.content,
            chunkIndex: result.chunkIndex,
            metadata: result.metadata,
            score: result.score,
            bestScore: newBestScore,
          })
        } else {
          existing.bestScore = newBestScore
        }
      }
    }

    const formattedResults = Array.from(seenDocuments.values())
      .sort((a, b) => b.bestScore - a.bestScore)
      .map((result) => ({
        documentId: result.documentId,
        title: result.title,
        content: result.content,
        chunkIndex: result.chunkIndex,
        metadata: result.metadata,
        score: Math.min(result.bestScore, 1.0),
      }))

    return NextResponse.json({
      results: formattedResults,
      query,
      count: formattedResults.length,
      totalChunks: results.length,
    })
  } catch (error) {
    console.error('Search API error:', error)

    return NextResponse.json(
      {
        error: 'Search failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    )
  }
}

export async function GET() {
  if (!isSearchEnabled()) {
    return NextResponse.json({
      message:
        'Search is disabled. Set OPENAI_API_KEY (or EMBEDDING_PROVIDER=ollama) to enable it.',
      searchDisabled: true,
    })
  }

  const provider = getProvider()
  return NextResponse.json({
    message: 'POST to this endpoint with { query: string } to search documentation',
    provider: provider.type,
    model: provider.model,
    dimensions: provider.dimensions,
  })
}
