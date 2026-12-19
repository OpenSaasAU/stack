import { z } from 'zod'
import type { McpCustomTool, OpenSaasConfig } from './types.js'
import { getPluginData } from './plugin-engine.js'

const CRUD_TOOL_NAME = /^list_([a-z][a-zA-Z0-9]*)_(query|create|update|delete)$/

export function isReservedMcpToolName(name: string): boolean {
  return CRUD_TOOL_NAME.test(name)
}

export interface McpToolSnapshot {
  readonly listTools: ReadonlyMap<string, readonly McpCustomTool[]>
  readonly pluginTools: readonly McpCustomTool[]
}

export function snapshotMcpTools(config: OpenSaasConfig): McpToolSnapshot {
  const listTools = new Map<string, readonly McpCustomTool[]>()
  for (const [listKey, listConfig] of Object.entries(config.lists)) {
    const tools = listConfig.mcp?.customTools
    if (tools !== undefined) listTools.set(listKey, Object.freeze(tools.map(copyTool)))
  }
  return Object.freeze({
    listTools,
    pluginTools: Object.freeze(
      (getPluginData<McpCustomTool[]>(config, '__mcpTools') ?? []).map(copyTool),
    ),
  })
}

function copyTool(tool: McpCustomTool): McpCustomTool {
  return Object.freeze({ ...tool })
}

interface DeclaredTool {
  name: string
  owner: string
  tool: McpCustomTool
}

function declaredTools(snapshot: McpToolSnapshot): DeclaredTool[] {
  const declared: DeclaredTool[] = []
  for (const [listKey, tools] of snapshot.listTools) {
    for (const tool of tools) {
      declared.push({ name: tool.name, owner: `a custom tool on list "${listKey}"`, tool })
    }
  }
  for (const tool of snapshot.pluginTools) {
    declared.push({ name: tool.name, owner: 'a plugin tool registered with registerMcpTool', tool })
  }
  return declared
}

export function findMcpToolOwner(
  source: OpenSaasConfig | McpToolSnapshot,
  name: string,
): string | undefined {
  const snapshot = 'listTools' in source ? source : snapshotMcpTools(source)
  return declaredTools(snapshot).find((tool) => tool.name === name)?.owner
}

function isZodSchema(schema: unknown): schema is z.ZodType {
  return (
    typeof schema === 'object' &&
    schema !== null &&
    'safeParse' in schema &&
    typeof schema.safeParse === 'function'
  )
}

/**
 * The JSON Schema a custom tool's `inputSchema` is advertised as: a JSON
 * Schema as given, a Zod schema converted.
 *
 * @throws when a Zod schema cannot be converted, naming the tool and its owner.
 */
export function mcpToolInputJsonSchema(tool: McpCustomTool, owner: string): unknown {
  if (!isZodSchema(tool.inputSchema)) return tool.inputSchema
  try {
    const { $schema: _$schema, ...jsonSchema } = z.toJSONSchema(tool.inputSchema)
    return jsonSchema
  } catch (error) {
    throw new Error(
      `MCP tool "${tool.name}", ${owner}, has a Zod inputSchema that cannot be converted to JSON Schema (${error instanceof Error ? error.message : String(error)}). Use a schema Zod can represent, or pass a JSON Schema object as inputSchema.`,
      { cause: error },
    )
  }
}

export function assertUniqueMcpToolNames(config: OpenSaasConfig): OpenSaasConfig {
  assertUniqueMcpTools(snapshotMcpTools(config))
  return config
}

export function assertUniqueMcpTools(snapshot: McpToolSnapshot): void {
  const owners = new Map<string, string>()
  for (const tool of declaredTools(snapshot)) {
    claim(owners, tool.name, tool.owner)
    mcpToolInputJsonSchema(tool.tool, tool.owner)
  }
}

function claim(owners: Map<string, string>, name: string, owner: string): void {
  if (isReservedMcpToolName(name)) {
    throw new Error(
      `MCP tool name "${name}" is declared by ${owner} but matches the reserved list_<list>_<operation> pattern, which always runs a built-in tool. Rename the custom tool.`,
    )
  }
  const existing = owners.get(name)
  if (existing !== undefined) {
    throw new Error(
      `MCP tool name "${name}" is declared by ${owner} but is already taken by ${existing}. Rename the custom tool.`,
    )
  }
  owners.set(name, owner)
}
