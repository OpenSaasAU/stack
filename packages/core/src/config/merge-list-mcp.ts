import type { ListMcpConfig, McpCustomTool, McpScopesConfig, McpToolsConfig } from './types.js'

const TOOL_KEYS = ['read', 'create', 'update', 'delete'] as const
const SCOPE_KEYS = ['read', 'write'] as const

type Scope = string | string[]

type MergeSite = { pluginName: string; listName: string }

function sameScope(left: Scope, right: Scope): boolean {
  const a = typeof left === 'string' ? [left] : left
  const b = typeof right === 'string' ? [right] : right
  return a.length === b.length && a.every((scope, index) => scope === b[index])
}

function show(value: boolean | Scope): string {
  return JSON.stringify(value)
}

function mergeSetting<T extends boolean | Scope>(
  site: MergeSite,
  path: string,
  existing: T | undefined,
  extension: T | undefined,
  same: (left: T, right: T) => boolean,
): T | undefined {
  if (extension === undefined) return existing
  if (existing === undefined || same(existing, extension)) return extension
  throw new Error(
    `Plugin "${site.pluginName}" tried to set "${path}" on list "${site.listName}" to ` +
      `${show(extension)}, but the list already sets it to ${show(existing)}. What a list exposes ` +
      `over MCP belongs to whoever set it first, the application or an earlier plugin; a plugin ` +
      `may set a key the list leaves unset, never change one. Remove "${path}" from this ` +
      `extension, or set it on the list itself. See ADR-0103.`,
  )
}

function mergeTools(
  site: MergeSite,
  existing: McpToolsConfig | undefined,
  extension: McpToolsConfig | undefined,
): McpToolsConfig | undefined {
  if (extension === undefined) return existing
  if (existing === undefined) return extension
  const merged: McpToolsConfig = {}
  for (const key of TOOL_KEYS) {
    const value = mergeSetting(
      site,
      `mcp.tools.${key}`,
      existing[key],
      extension[key],
      (a, b) => a === b,
    )
    if (value !== undefined) merged[key] = value
  }
  return merged
}

function mergeScopes(
  site: MergeSite,
  existing: McpScopesConfig | undefined,
  extension: McpScopesConfig | undefined,
): McpScopesConfig | undefined {
  if (extension === undefined) return existing
  if (existing === undefined) return extension
  const merged: McpScopesConfig = {}
  for (const key of SCOPE_KEYS) {
    const value = mergeSetting(site, `mcp.scopes.${key}`, existing[key], extension[key], sameScope)
    if (value !== undefined) merged[key] = value
  }
  return merged
}

function mergeCustomTools(
  site: MergeSite,
  existing: McpCustomTool[] | undefined,
  extension: McpCustomTool[] | undefined,
): McpCustomTool[] | undefined {
  if (extension === undefined) return existing
  if (existing === undefined) return extension
  const taken = new Set(existing.map((tool) => tool.name))
  for (const tool of extension) {
    if (taken.has(tool.name)) {
      throw new Error(
        `Plugin "${site.pluginName}" tried to add MCP custom tool "${tool.name}" to list ` +
          `"${site.listName}", but the list already has a custom tool of that name. Rename the ` +
          `plugin's tool. See ADR-0103.`,
      )
    }
  }
  return [...existing, ...extension]
}

export function mergeListMcp(
  site: MergeSite,
  existing: ListMcpConfig | undefined,
  extension: ListMcpConfig | undefined,
): ListMcpConfig | undefined {
  if (extension === undefined) return existing
  if (existing === undefined) return extension

  const merged: ListMcpConfig = { ...existing, ...extension }
  const enabled = mergeSetting(
    site,
    'mcp.enabled',
    existing.enabled,
    extension.enabled,
    (a, b) => a === b,
  )
  const scopes = mergeScopes(site, existing.scopes, extension.scopes)
  const tools = mergeTools(site, existing.tools, extension.tools)
  const customTools = mergeCustomTools(site, existing.customTools, extension.customTools)

  if (enabled === undefined) delete merged.enabled
  else merged.enabled = enabled
  if (scopes === undefined) delete merged.scopes
  else merged.scopes = scopes
  if (tools === undefined) delete merged.tools
  else merged.tools = tools
  if (customTools === undefined) delete merged.customTools
  else merged.customTools = customTools
  return merged
}
