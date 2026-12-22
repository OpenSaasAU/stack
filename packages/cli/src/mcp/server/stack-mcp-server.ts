import * as path from 'path'
import { validateProjectConfig } from '../../generator/validate-config.js'
import { MigrationWizard } from '../lib/wizards/migration-wizard.js'
import { OpenSaasDocumentationProvider } from '../lib/documentation-provider.js'
import { getRecipe, listRecipes } from '../lib/recipes.js'
import { PrismaIntrospector } from '../../migration/introspectors/prisma-introspector.js'
import { KeystoneIntrospector } from '../../migration/introspectors/keystone-introspector.js'
import type { ProjectType } from '../../migration/types.js'

export class StackMCPServer {
  private migrationWizard: MigrationWizard
  private docsProvider: OpenSaasDocumentationProvider
  private prismaIntrospector: PrismaIntrospector
  private keystoneIntrospector: KeystoneIntrospector

  constructor() {
    this.migrationWizard = new MigrationWizard()
    this.docsProvider = new OpenSaasDocumentationProvider()
    this.prismaIntrospector = new PrismaIntrospector()
    this.keystoneIntrospector = new KeystoneIntrospector()
  }

  async listRecipes() {
    const recipes = await listRecipes()
    const lines = recipes.map(
      ({ id, title, description }) => `- **${id}** (${title}): ${description}`,
    )

    return {
      content: [
        {
          type: 'text' as const,
          text: `# Recipes

Each recipe is a small change to the auth starter, tested against it. Get one with \`opensaas_get_recipe({ id })\`.

${lines.join('\n')}

Authentication, posts, drafts and private notes are already in the auth starter: \`npm create opensaas-app@latest my-app -- --with-auth\`. To add authentication to an existing app, see https://stack.opensaas.au/docs/how-to/authentication. For anything else, search with \`opensaas_feature_docs\`.`,
        },
      ],
    }
  }

  async getRecipe({ id }: { id: string }) {
    const { title, description, packages, body } = await getRecipe(id)
    const install = packages === undefined ? '' : `\n\nInstall first: \`pnpm add ${packages}\``

    return {
      content: [
        {
          type: 'text' as const,
          text: `# ${title}

${description}

The diffs are against the auth starter. In another project, adapt the list and field names and keep the access rules. Afterwards, run \`opensaas_validate_config\`.${install}

${body}`,
        },
      ],
    }
  }

  async searchFeatureDocs({ topic }: { topic: string }) {
    const docs = await this.docsProvider.getTopicDocs(topic)

    return {
      content: [
        {
          type: 'text' as const,
          text: `# ${docs.topic}

${docs.content}

${docs.codeExamples.length > 0 ? `\n## Code Examples\n\n${docs.codeExamples.join('\n\n')}` : ''}

${docs.relatedTopics.length > 0 ? `\n## Related Topics\n\n${docs.relatedTopics.map((t) => `- ${t}`).join('\n')}` : ''}

---

📚 **Full documentation**: ${docs.url}`,
        },
      ],
    }
  }

  async validateConfig({ configPath }: { configPath?: string }) {
    const result = await validateProjectConfig(process.cwd(), configPath)
    const relativePath = path.relative(process.cwd(), result.configPath) || result.configPath

    const verdict = result.ok
      ? `# Config validation passed\n\n\`${relativePath}\` passes the validation \`opensaas generate\` runs before emitting: field members, \`needs\` declarations, relations, database config, extension packs and contract derivation. No files were written.`
      : `# Config validation failed\n\n\`${relativePath}\` has ${result.problems.length} problem(s) that \`opensaas generate\` would refuse. No files were written.\n\n${result.problems.join('\n\n')}`

    return {
      content: [{ type: 'text' as const, text: verdict }],
    }
  }

  async startMigration({ projectType }: { projectType: ProjectType }) {
    return this.migrationWizard.startMigration(projectType)
  }

  async answerMigration({
    sessionId,
    answer,
  }: {
    sessionId: string
    answer: string | boolean | string[]
  }) {
    return this.migrationWizard.answerQuestion(sessionId, answer)
  }

  async introspectPrisma({ schemaPath }: { schemaPath?: string }) {
    const cwd = process.cwd()
    const path = schemaPath || 'prisma/schema.prisma'

    try {
      const schema = await this.prismaIntrospector.introspect(cwd, path)

      const modelList = schema.models
        .map((m) => {
          const fields = m.fields
            .map((f) => {
              let type = f.type
              if (f.relation) type = `→ ${f.relation.model}`
              if (f.isList) type = `${type}[]`
              if (!f.isRequired) type = `${type}?`
              return `    - ${f.name}: ${type}`
            })
            .join('\n')
          return `### ${m.name}\n${fields}`
        })
        .join('\n\n')

      const enumList =
        schema.enums.length > 0
          ? `\n## Enums\n\n${schema.enums.map((e) => `- **${e.name}**: ${e.values.join(', ')}`).join('\n')}`
          : ''

      return {
        content: [
          {
            type: 'text' as const,
            text: `# Prisma Schema Analysis

**Provider:** ${schema.provider}
**Models:** ${schema.models.length}
**Enums:** ${schema.enums.length}

## Models

${modelList}
${enumList}

---

**Ready to migrate?** Use \`opensaas_start_migration({ projectType: "prisma" })\` to begin the wizard.`,
          },
        ],
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [
          {
            type: 'text' as const,
            text: `❌ Failed to introspect Prisma schema: ${message}\n\nMake sure the file exists at: ${path}`,
          },
        ],
        isError: true,
      }
    }
  }

  async introspectKeystone({ configPath }: { configPath?: string }) {
    const cwd = process.cwd()
    const path = configPath || 'keystone.config.ts'

    try {
      const config = await this.keystoneIntrospector.introspect(cwd, path)

      const listInfo = config.models
        .map((m) => {
          const fields = m.fields.map((f) => `    - ${f.name}: ${f.type}`).join('\n')
          return `### ${m.name}\n${fields}`
        })
        .join('\n\n')

      return {
        content: [
          {
            type: 'text' as const,
            text: `# KeystoneJS Config Analysis

**Lists:** ${config.models.length}

## Lists

${listInfo}

---

**Note:** KeystoneJS → OpenSaaS migration is mostly 1:1. Field types and access control patterns map directly.

**Ready to migrate?** Use \`opensaas_start_migration({ projectType: "keystone" })\` to begin.`,
          },
        ],
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [
          {
            type: 'text' as const,
            text: `❌ Failed to introspect KeystoneJS config: ${message}\n\nMake sure the file exists at: ${path}`,
          },
        ],
        isError: true,
      }
    }
  }

  async searchMigrationDocs({ query }: { query: string }) {
    const localDocs = await this.docsProvider.searchLocalDocs(query)
    const hostedDocs = await this.docsProvider.searchDocs(query)

    const sections: string[] = []

    if (localDocs.content) {
      sections.push(`## Local Documentation\n\n${localDocs.content}`)
    }

    if (hostedDocs.content && hostedDocs.content !== 'No documentation found for this query.') {
      sections.push(`## Online Documentation\n\n${hostedDocs.content}`)
    }

    if (sections.length === 0) {
      return {
        content: [
          {
            type: 'text' as const,
            text: `No documentation found for "${query}".

Try these searches:
- "access control" - How to restrict access to data
- "field types" - Available field types in OpenSaaS
- "authentication" - Setting up auth with Better-auth
- "hooks" - Data transformation and side effects

Or visit: https://stack.opensaas.au/`,
          },
        ],
      }
    }

    return {
      content: [
        {
          type: 'text' as const,
          text: `# Documentation: ${query}\n\n${sections.join('\n\n---\n\n')}`,
        },
      ],
    }
  }

  cleanup() {
    this.docsProvider.clearExpiredCache()
  }
}
