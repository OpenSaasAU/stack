import { Server, type CallToolResult, type Tool } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { StackMCPServer } from './stack-mcp-server.js'

const TOOLS: Tool[] = [
  {
    name: 'opensaas_list_recipes',
    description:
      'List the recipes for common features (roles, comments, tags, file upload, semantic search). Each is a small, tested change to the auth starter.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'opensaas_get_recipe',
    description:
      'Get one recipe: the diffs to existing files, the new files, and why the access rules are written the way they are. Adapt list and field names to the project, and keep the access rules.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Recipe id from opensaas_list_recipes' },
      },
      required: ['id'],
    },
  },
  {
    name: 'opensaas_feature_docs',
    description:
      'Search OpenSaaS Stack documentation for a specific topic. Returns relevant docs with code examples.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description:
            'Topic to search for (e.g., "access control", "field types", "hooks", "authentication")',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'opensaas_validate_config',
    description:
      "Validate the project's opensaas.config.ts with the same checks `opensaas generate` runs before emitting (field members, relations, indexes, extension packs, contract derivation). Writes no files. Returns every refusal or a pass.",
    inputSchema: {
      type: 'object',
      properties: {
        configPath: {
          type: 'string',
          description: 'Path to opensaas.config.ts (optional)',
        },
      },
    },
  },
  {
    name: 'opensaas_start_migration',
    description:
      'Start the migration wizard for an existing project. Returns the first question to begin the migration process.',
    inputSchema: {
      type: 'object',
      properties: {
        projectType: {
          type: 'string',
          description: 'Type of project being migrated',
          enum: ['prisma', 'keystone', 'nextjs'],
        },
      },
      required: ['projectType'],
    },
  },
  {
    name: 'opensaas_answer_migration',
    description:
      'Answer a question in the migration wizard. Use this after opensaas_start_migration to progress through the migration.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: {
          type: 'string',
          description: 'Migration session ID from the wizard',
        },
        answer: {
          description: 'Answer to the current question',
          oneOf: [
            { type: 'string' },
            { type: 'boolean' },
            { type: 'array', items: { type: 'string' } },
          ],
        },
      },
      required: ['sessionId', 'answer'],
    },
  },
  {
    name: 'opensaas_introspect_prisma',
    description:
      'Analyze a Prisma schema file and return detailed information about models, fields, and relationships. This helps you understand your existing schema before migration.',
    inputSchema: {
      type: 'object',
      properties: {
        schemaPath: {
          type: 'string',
          description: 'Path to schema.prisma (defaults to prisma/schema.prisma)',
        },
      },
    },
  },
  {
    name: 'opensaas_introspect_keystone',
    description:
      'Analyze a KeystoneJS config file and return information about lists and fields. This helps you understand your existing schema before migration.',
    inputSchema: {
      type: 'object',
      properties: {
        configPath: {
          type: 'string',
          description: 'Path to keystone.config.ts (defaults to keystone.config.ts)',
        },
      },
    },
  },
  {
    name: 'opensaas_search_migration_docs',
    description:
      'Search OpenSaaS Stack documentation for migration-related topics. Searches both local AGENTS.md and CLAUDE.md files and online documentation.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Search query (e.g., "prisma to opensaas", "access control patterns", "field types")',
        },
      },
      required: ['query'],
    },
  },
]

export async function startMCPServer() {
  const stackServer = new StackMCPServer()

  const createServer = (): Server => {
    const server = new Server(
      {
        name: 'opensaas-stack-mcp',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      },
    )

    server.setRequestHandler('tools/list', async () => {
      return { tools: TOOLS }
    })

    server.setRequestHandler('tools/call', async (request) => {
      return asToolResult(
        await callTool(stackServer, request.params.name, request.params.arguments),
      )
    })

    return server
  }

  setInterval(
    () => {
      stackServer.cleanup()
    },
    1000 * 60 * 15,
  )

  const handle = serveStdio(createServer)

  process.stdin.on('end', () => {
    void handle.close().finally(() => process.exit(0))
  })

  console.error('OpenSaaS Stack MCP server running on stdio')
}

function asToolResult(result: {
  content: ReadonlyArray<{ text: string }>
  isError?: boolean
}): CallToolResult {
  return {
    content: result.content.map((entry) => ({ type: 'text', text: entry.text })),
    ...(result.isError === undefined ? {} : { isError: result.isError }),
  }
}

async function callTool(
  stackServer: StackMCPServer,
  name: string,
  args: Record<string, unknown> | undefined,
) {
  try {
    switch (name) {
      case 'opensaas_list_recipes':
        return await stackServer.listRecipes()

      case 'opensaas_get_recipe':
        return await stackServer.getRecipe(args as { id: string })

      case 'opensaas_feature_docs':
        return await stackServer.searchFeatureDocs(args as { topic: string })

      case 'opensaas_validate_config':
        return await stackServer.validateConfig(args as { configPath?: string })

      case 'opensaas_start_migration':
        return await stackServer.startMigration(
          args as { projectType: 'prisma' | 'keystone' | 'nextjs' },
        )

      case 'opensaas_answer_migration':
        return await stackServer.answerMigration(
          args as { sessionId: string; answer: string | boolean | string[] },
        )

      case 'opensaas_introspect_prisma':
        return await stackServer.introspectPrisma(args as { schemaPath?: string })

      case 'opensaas_introspect_keystone':
        return await stackServer.introspectKeystone(args as { configPath?: string })

      case 'opensaas_search_migration_docs':
        return await stackServer.searchMigrationDocs(args as { query: string })

      default:
        return {
          content: [
            {
              type: 'text' as const,
              text: `Unknown tool: ${name}`,
            },
          ],
          isError: true,
        }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    console.error(`Error executing tool ${name}:`, error)

    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: ${errorMessage}`,
        },
      ],
      isError: true,
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startMCPServer().catch((error) => {
    console.error('Failed to start MCP server:', error)
    process.exit(1)
  })
}
