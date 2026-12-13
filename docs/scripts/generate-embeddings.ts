import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { getAllDocSlugs, getDocBySlug } from '../lib/content.js'
import type { EmbeddingsIndex } from '@opensaas/stack-rag'
import {
  createProviderFromEnv,
  generateDocumentEmbeddings,
  stripMarkdown,
} from '@opensaas/stack-rag/runtime'

const CHUNK_SIZE_CHARS = 500
const CHUNK_OVERLAP_CHARS = 50
const OUTPUT_PATH = '.embeddings/docs.json'

async function main() {
  console.log('🚀 Generating documentation embeddings...\n')

  const provider = createProviderFromEnv()
  console.log(
    `Using ${provider.type} provider (model: ${provider.model}, dimensions: ${provider.dimensions})\n`,
  )

  const allSlugs = getAllDocSlugs()
  console.log(`Found ${allSlugs.length} documents\n`)

  const documents: EmbeddingsIndex['documents'] = {}

  for (const slug of allSlugs) {
    try {
      const doc = getDocBySlug(slug)
      if (!doc) {
        console.warn(`⚠️  Skipping ${slug.join('/')}: not found`)
        continue
      }

      const documentId = slug.join('/')
      console.log(`Processing: ${documentId}`)

      const cleanText = stripMarkdown(doc.content)

      const embeddedDoc = await generateDocumentEmbeddings(documentId, cleanText, provider, {
        title: doc.title,
        chunkSize: CHUNK_SIZE_CHARS,
        chunkOverlap: CHUNK_OVERLAP_CHARS,
        metadata: {
          slug: documentId,
          section: doc.title,
        },
      })

      documents[embeddedDoc.id] = embeddedDoc
      console.log(`  ✓ Generated ${embeddedDoc.chunks.length} chunks`)
    } catch (error) {
      console.error(`❌ Error processing ${slug.join('/')}:`, error)
    }
  }

  const index: EmbeddingsIndex = {
    version: '1.0',
    config: {
      provider: provider.type,
      model: provider.model,
      dimensions: provider.dimensions,
      chunkSize: CHUNK_SIZE_CHARS,
      chunkOverlap: CHUNK_OVERLAP_CHARS,
    },
    documents,
    generatedAt: new Date().toISOString(),
  }

  const outputPath = resolve(process.cwd(), OUTPUT_PATH)
  const outputDir = dirname(outputPath)

  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true })
  }

  writeFileSync(outputPath, JSON.stringify(index, null, 2), 'utf-8')

  console.log(`\n✅ Generated embeddings for ${Object.keys(documents).length} documents`)
  console.log(`📁 Saved to: ${outputPath}`)
  console.log(
    `📊 Total chunks: ${Object.values(documents).reduce((sum, doc) => sum + doc.chunks.length, 0)}`,
  )
}

main().catch((error) => {
  console.error('❌ Error:', error)
  process.exit(1)
})
