import { config, list } from '@opensaas/stack-core'
import { text, checkbox } from '@opensaas/stack-core/fields'
import { ragPlugin, ollamaEmbeddings } from '@opensaas/stack-rag'
import { searchable } from '@opensaas/stack-rag/fields'
import type { AccessControl } from '@opensaas/stack-core'

const publishedOrSignedIn: AccessControl = ({ session }) => {
  if (session) return true
  return { published: { equals: true } }
}

export default config({
  plugins: [
    ragPlugin({
      provider: ollamaEmbeddings({
        baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
        model: 'nomic-embed-text',
        dimensions: 768,
      }),
    }),
  ],
  db: {
    provider: 'postgresql',
  },
  lists: {
    Document: list({
      fields: {
        title: text({
          validation: { isRequired: true },
        }),
        content: searchable(
          text({
            validation: { isRequired: true },
          }),
          { provider: 'ollama' },
        ),
        summary: text(),
        published: checkbox({
          defaultValue: false,
        }),
      },
      access: {
        operation: {
          query: publishedOrSignedIn,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
    }),
    Article: list({
      fields: {
        title: text({
          validation: { isRequired: true },
        }),
        body: searchable(
          text({
            validation: { isRequired: true },
          }),
          {
            provider: 'ollama',
            embeddingFieldName: 'bodyEmbedding',
          },
        ),
        category: text(),
        published: checkbox({
          defaultValue: false,
        }),
      },
      access: {
        operation: {
          query: publishedOrSignedIn,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
    }),
  },
})
