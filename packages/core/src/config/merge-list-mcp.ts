import type { ListMcpConfig, McpCustomTool, McpScopesConfig, McpToolsConfig } from './types.js'

const TOOL_FLAGS: Record<keyof McpToolsConfig, true> = {
  read: true,
  create: true,
  update: true,
  delete: true,
}
const SCOPE_FLAGS: Record<keyof McpScopesConfig, true> = { read: true, write: true }

type Scope = string | string[]

type MergeSite = { pluginName: string; listName: string }

function keysOf<K extends string>(flags: Record<K, true>): K[] {
  const keys: K[] = []
  for (const key in flags) keys.push(key)
  return keys
}

function sameScope(left: Scope, right: Scope): boolean {
  const a = new Set(typeof left === 'string' ? [left] : left)
  const b = new Set(typeof right === 'string' ? [right] : right)
  return a.size === b.size && [...a].every((scope) => b.has(scope))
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
  if (existing === undefined) return extension
  if (same(existing, extension)) return existing
  throw new Error(
    `Plugin "${site.pluginName}" tried to set "${path}" on list "${site.listName}" to ` +
      `${show(extension)}, but the list already sets it to ${show(existing)}. What a list exposes ` +
      `over MCP belongs to whoever set it first, the application or an earlier plugin; a plugin ` +
      `may set a key the list leaves unset, never change one. Remove "${path}" from this ` +
      `extension, or set it on the list itself. See ADR-0103.`,
  )
}

function mergeKeyed<K extends string, V extends boolean | Scope>(
  site: MergeSite,
  prefix: string,
  keys: K[],
  existing: Partial<Record<K, V>> | undefined,
  extension: Partial<Record<K, V>> | undefined,
  same: (left: V, right: V) => boolean,
): Partial<Record<K, V>> | undefined {
  if (extension === undefined) return existing
  if (existing === undefined) return extension
  const merged: Partial<Record<K, V>> = {}
  for (const key of keys) {
    const value = mergeSetting(site, `${prefix}.${key}`, existing[key], extension[key], same)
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
  const taken = new Set((existing ?? []).map((tool) => tool.name))
  for (const tool of extension) {
    if (taken.has(tool.name)) {
      throw new Error(
        `Plugin "${site.pluginName}" tried to add MCP custom tool "${tool.name}" to list ` +
          `"${site.listName}", but the list already has a custom tool of that name. Rename the ` +
          `plugin's tool. See ADR-0103.`,
      )
    }
    taken.add(tool.name)
  }
  return [...(existing ?? []), ...extension]
}

export function mergeListMcp(
  site: MergeSite,
  existing: ListMcpConfig | undefined,
  extension: ListMcpConfig | undefined,
): ListMcpConfig | undefined {
  if (extension === undefined) return existing

  const merged: { [K in keyof Required<ListMcpConfig>]: ListMcpConfig[K] } = {
    enabled: mergeSetting(
      site,
      'mcp.enabled',
      existing?.enabled,
      extension.enabled,
      (a, b) => a === b,
    ),
    scopes: mergeKeyed(
      site,
      'mcp.scopes',
      keysOf(SCOPE_FLAGS),
      existing?.scopes,
      extension.scopes,
      sameScope,
    ),
    tools: mergeKeyed(
      site,
      'mcp.tools',
      keysOf(TOOL_FLAGS),
      existing?.tools,
      extension.tools,
      (a, b) => a === b,
    ),
    customTools: mergeCustomTools(site, existing?.customTools, extension.customTools),
  }
  return merged
}
