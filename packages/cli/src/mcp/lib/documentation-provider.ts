import fs from 'fs-extra'
import path from 'path'
import { glob } from 'glob'
import type { DocumentationLookup } from './types.js'

interface SearchResult {
  content: string
  metadata: {
    title?: string
    slug?: string
    section?: string
  }
  score: number
}

interface SearchResponse {
  results: SearchResult[]
  query: string
  count: number
}

interface LocalDocResult {
  content: string
  files: string[]
}

export class OpenSaasDocumentationProvider {
  private readonly DOCS_API = 'https://stack.opensaas.au/api/search'
  private cache = new Map<string, { data: DocumentationLookup; timestamp: number }>()
  private readonly CACHE_TTL = 1000 * 60 * 30

  private topicMappings: Record<string, string> = {
    fields: 'field-types',
    'field types': 'field-types',
    'field type': 'field-types',
    access: 'access-control',
    'access control': 'access-control',
    permissions: 'access-control',
    auth: 'authentication',
    authentication: 'authentication',
    login: 'authentication',
    'sign in': 'authentication',
    hooks: 'hooks',
    hook: 'hooks',
    lifecycle: 'hooks',
    plugins: 'plugin-system',
    plugin: 'plugin-system',
    rag: 'rag',
    search: 'semantic-search',
    'semantic search': 'semantic-search',
    storage: 'file-storage',
    files: 'file-storage',
    upload: 'file-storage',
    config: 'configuration',
    configuration: 'configuration',
    prisma: 'prisma-integration',
    database: 'database-setup',
    deployment: 'deployment',
    deploy: 'deployment',
  }

  async searchDocs(query: string, limit = 5, minScore = 0.7): Promise<DocumentationLookup> {
    const cacheKey = `search:${query}:${limit}:${minScore}`

    const cached = this.cache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data
    }

    try {
      const response = await fetch(this.DOCS_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, limit, minScore }),
      })

      if (!response.ok) {
        throw new Error(`Docs API error: ${response.statusText}`)
      }

      const data = (await response.json()) as SearchResponse

      const docLookup: DocumentationLookup = {
        topic: query,
        content: this.formatSearchResults(data.results),
        url: 'https://stack.opensaas.au/',
        codeExamples: this.extractCodeExamples(data.results),
        relatedTopics: this.extractRelatedTopics(data.results),
      }

      this.cache.set(cacheKey, { data: docLookup, timestamp: Date.now() })

      return docLookup
    } catch (error) {
      console.error('Error fetching documentation:', error)
      return this.getFallbackDocs(query)
    }
  }

  async getTopicDocs(topic: string): Promise<DocumentationLookup> {
    const normalizedTopic = this.topicMappings[topic.toLowerCase()] || topic

    return this.searchDocs(normalizedTopic, 3, 0.8)
  }

  private formatSearchResults(results: SearchResult[]): string {
    if (results.length === 0) {
      return 'No documentation found for this query.'
    }

    return results
      .map((result, index) => {
        const title = result.metadata.title || `Section ${index + 1}`
        const section = result.metadata.section || ''
        const score = (result.score * 100).toFixed(0)

        return `### ${title}${section ? ` (${section})` : ''} [Relevance: ${score}%]\n\n${result.content}\n`
      })
      .join('\n---\n\n')
  }

  private extractCodeExamples(results: SearchResult[]): string[] {
    const codeExamples: string[] = []
    const codeBlockRegex = /```[\s\S]*?```/g

    for (const result of results) {
      const matches = result.content.match(codeBlockRegex)
      if (matches) {
        codeExamples.push(...matches)
      }
    }

    return codeExamples
  }

  private extractRelatedTopics(results: SearchResult[]): string[] {
    const topics = new Set<string>()

    for (const result of results) {
      if (result.metadata.section) {
        topics.add(result.metadata.section)
      }
    }

    return Array.from(topics)
  }

  private getFallbackDocs(query: string): DocumentationLookup {
    return {
      topic: query,
      content: `Unable to fetch documentation from the docs site at this time.

Please visit the OpenSaaS Stack documentation directly:
https://stack.opensaas.au/

For ${query}, you can also check:
- GitHub repository: https://github.com/OpenSaasAU/stack
- Example projects in the examples/ directory`,
      url: 'https://stack.opensaas.au/',
      codeExamples: [],
      relatedTopics: [],
    }
  }

  async searchLocalDocs(query: string): Promise<LocalDocResult> {
    const cwd = await fs.realpath(process.cwd())

    const matches = await glob('**/{AGENTS,CLAUDE}.md', {
      cwd,
      ignore: ['node_modules/**', '.next/**', 'dist/**', 'build/**'],
      absolute: true,
    })
    const readable = await Promise.all(matches.map((match) => fs.pathExists(match)))
    const agentGuides = new Set(
      await Promise.all(matches.filter((_, index) => readable[index]).map((m) => fs.realpath(m))),
    )

    const results: Array<{ file: string; content: string; score: number }> = []
    const queryLower = query.toLowerCase()
    const queryTerms = queryLower.split(/\s+/)

    for (const file of agentGuides) {
      try {
        const content = await fs.readFile(file, 'utf-8')
        const contentLower = content.toLowerCase()

        let score = 0
        for (const term of queryTerms) {
          if (contentLower.includes(term)) {
            score += (contentLower.match(new RegExp(term, 'g')) || []).length
          }
        }

        if (score > 0) {
          const lines = content.split('\n')
          const relevantLines: string[] = []
          let inRelevantSection = false

          for (const line of lines) {
            const lineLower = line.toLowerCase()

            if (line.startsWith('#')) {
              const titleRelevant = queryTerms.some((term) => lineLower.includes(term))
              if (titleRelevant) {
                inRelevantSection = true
                relevantLines.push(line)
              } else if (inRelevantSection) {
                break
              }
            } else if (inRelevantSection) {
              relevantLines.push(line)
            } else if (queryTerms.some((term) => lineLower.includes(term))) {
              relevantLines.push(line)
            }
          }

          if (relevantLines.length > 0) {
            results.push({
              file: path.relative(cwd, file),
              content: relevantLines.slice(0, 50).join('\n'),
              score,
            })
          }
        }
      } catch {}
    }

    results.sort((a, b) => b.score - a.score)

    if (results.length === 0) {
      return { content: '', files: [] }
    }

    const content = results
      .slice(0, 3)
      .map((r) => `### From \`${r.file}\`\n\n${r.content}`)
      .join('\n\n---\n\n')

    return {
      content,
      files: results.map((r) => r.file),
    }
  }

  async findMigrationGuide(projectType: string): Promise<string> {
    const guides: Record<string, string> = {
      prisma: `# Prisma to OpenSaaS Migration

## Type Mapping

| Prisma Type | OpenSaaS Field |
|-------------|----------------|
| String | text() |
| Int | integer() |
| Boolean | checkbox() |
| DateTime | timestamp() |
| Json | text() with custom handling |
| Enum | select() |
| @relation | relationship() |

## Key Changes

1. **Models → Lists**: Prisma models become OpenSaaS lists
2. **Access Control**: Add operation-level and field-level access
3. **Database URL**: Read from \`DATABASE_URL\`; leave it unset and \`opensaas dev\` runs a Dev database for you
4. **Relationships**: Use \`ref: 'ListName.fieldName'\` format

## Common Patterns

### Before (Prisma)
\`\`\`prisma
model Post {
  id        String   @id @default(cuid())
  title     String
  author    User     @relation(fields: [authorId], references: [id])
  authorId  String
}
\`\`\`

### After (OpenSaaS)
\`\`\`typescript
Post: list({
  fields: {
    title: text({ validation: { isRequired: true } }),
    author: relationship({ ref: 'User.posts' }),
  },
  access: {
    operation: {
      query: () => true,
      create: ({ session }) => !!session,
    },
  },
})
\`\`\`
`,

      keystone: `# KeystoneJS to OpenSaaS Migration

## Good News!

KeystoneJS and OpenSaaS Stack are very similar. Migration is mostly:
1. Update import paths
2. Minor syntax adjustments
3. Point the database config at Postgres

## Key Changes

### Imports
\`\`\`typescript
// Before (KeystoneJS)
import { config, list } from '@keystone-6/core'
import { text, relationship } from '@keystone-6/core/fields'

// After (OpenSaaS)
import { config, list } from '@opensaas/stack-core'
import { text, relationship } from '@opensaas/stack-core/fields'
\`\`\`

### Database Config
\`\`\`typescript
// Before
db: {
  provider: 'sqlite',
  url: 'file:./dev.db',
}

// After — Postgres only, and the URL comes from DATABASE_URL
db: {
  provider: 'postgresql',
}
\`\`\`

\`DATABASE_URL\` unset means \`opensaas dev\` starts a Dev database for the
project; set it and everything talks to the server you point it at.

## Field Types (1:1 mapping)

Most field types work identically:
- text() → text()
- integer() → integer()
- checkbox() → checkbox()
- timestamp() → timestamp()
- select() → select()
- relationship() → relationship()

## Access Control (same patterns)

Access control functions work the same way. Just copy them over!
`,

      nextjs: `# Next.js to OpenSaaS Migration

## Overview

If you have a Next.js project without Prisma, you'll need to:
1. Define your data models in opensaas.config.ts
2. Run the generator to create Prisma schema
3. Set up your database

## Steps

1. **Install Dependencies**
\`\`\`bash
pnpm add @opensaas/stack-core @prisma/orm-postgres
pnpm add -D @opensaas/stack-cli prisma
\`\`\`

2. **Create opensaas.config.ts**
\`\`\`typescript
import { config, list } from '@opensaas/stack-core'
import { text, integer } from '@opensaas/stack-core/fields'

export default config({
  db: {
    provider: 'postgresql',
  },
  lists: {
    // Define your models here
  },
})
\`\`\`

3. **Generate and Run**
\`\`\`bash
pnpm opensaas generate
pnpm opensaas dev
\`\`\`

\`opensaas dev\` starts a Dev database (unless \`DATABASE_URL\` is set),
regenerates, and reconciles the database on every config edit. A change it
holds back as destructive is applied with \`opensaas db update\`.

## If You're Using an Auth Library

- **next-auth**: Consider migrating to Better-auth via @opensaas/stack-auth
- **clerk**: Can continue using Clerk alongside OpenSaaS
- **better-auth**: Use @opensaas/stack-auth plugin
`,
    }

    return guides[projectType.toLowerCase()] || guides.prisma
  }

  clearExpiredCache(): void {
    const now = Date.now()
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp >= this.CACHE_TTL) {
        this.cache.delete(key)
      }
    }
  }

  clearCache(): void {
    this.cache.clear()
  }
}
