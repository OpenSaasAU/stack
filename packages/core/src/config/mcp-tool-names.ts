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
    if (tools !== undefined) listTools.set(listKey, Object.freeze([...tools]))
  }
  return Object.freeze({
    listTools,
    pluginTools: Object.freeze([...(getPluginData<McpCustomTool[]>(config, '__mcpTools') ?? [])]),
  })
}

function declaredTools(snapshot: McpToolSnapshot): { name: string; owner: string }[] {
  const declared: { name: string; owner: string }[] = []
  for (const [listKey, tools] of snapshot.listTools) {
    for (const tool of tools) {
      declared.push({ name: tool.name, owner: `a custom tool on list "${listKey}"` })
    }
  }
  for (const tool of snapshot.pluginTools) {
    declared.push({ name: tool.name, owner: 'a plugin tool registered with registerMcpTool' })
  }
  return declared
}

export function findMcpToolOwner(config: OpenSaasConfig, name: string): string | undefined {
  return declaredTools(snapshotMcpTools(config)).find((tool) => tool.name === name)?.owner
}

export function assertUniqueMcpToolNames(config: OpenSaasConfig): OpenSaasConfig {
  assertUniqueMcpTools(snapshotMcpTools(config))
  return config
}

export function assertUniqueMcpTools(snapshot: McpToolSnapshot): void {
  const owners = new Map<string, string>()
  for (const tool of declaredTools(snapshot)) claim(owners, tool.name, tool.owner)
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
