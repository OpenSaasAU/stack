import { config, list } from '@opensaas/stack-core'
import { text, select, checkbox } from '@opensaas/stack-core/fields'
import { ragPlugin, openaiEmbeddings } from '@opensaas/stack-rag'
import { embedding } from '@opensaas/stack-rag/fields'
import type { AccessControl } from '@opensaas/stack-core'

const publishedOrSignedIn: AccessControl = ({ session }) => {
  if (session) return true
  return { published: { equals: true } }
}

export default config({
  plugins: [
    ragPlugin({
      provider: openaiEmbeddings({
        apiKey: process.env.OPENAI_API_KEY!,
        model: 'text-embedding-3-small',
      }),
    }),
  ],
  db: {
    provider: 'postgresql',
  },
  lists: {
    KnowledgeBase: list({
      fields: {
        title: text({
          validation: { isRequired: true },
          ui: { displayMode: 'input' },
        }),
        content: text({
          validation: { isRequired: true },
          ui: { displayMode: 'textarea' },
        }),
        contentEmbedding: embedding({
          sourceField: 'content',
          provider: 'openai',
          dimensions: 1536,
          distanceFunction: 'cosine',
          autoGenerate: true,
          index: { method: 'hnsw', m: 16, efConstruction: 64 },
        }),
        category: select({
          options: [
            { label: 'AI/ML', value: 'ai-ml' },
            { label: 'Web Development', value: 'web-dev' },
            { label: 'Software Engineering', value: 'software-eng' },
            { label: 'Database', value: 'database' },
            { label: 'DevOps', value: 'devops' },
          ],
          validation: { isRequired: true },
          ui: { displayMode: 'select' },
        }),
        published: checkbox({
          defaultValue: true,
        }),
      },
      access: {
        operation: {
          query: publishedOrSignedIn,
          create: () => false,
          update: () => true,
          delete: () => true,
        },
      },
    }),
  },
})
