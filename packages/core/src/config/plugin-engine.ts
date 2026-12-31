import { isPlainObject } from '../hooks/index.js'
import { UsageError } from '../lib/validation-error.js'
import type {
  OpenSaasConfig,
  Plugin,
  PluginContext,
  ListConfig,
  Hooks,
  McpCustomTool,
  BaseFieldConfig,
} from './types.js'
import { nullPrototypeRegistry } from '../lib/null-prototype-registry.js'
import { mergeListMcp } from './merge-list-mcp.js'

const RESERVED_OBJECT_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])

function sortPluginsByDependencies(plugins: Plugin[]): Plugin[] {
  const pluginMap = new Map<string, Plugin>()
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const sorted: Plugin[] = []

  for (const plugin of plugins) {
    if (RESERVED_OBJECT_KEYS.has(plugin.name)) {
      throw new Error(
        `Plugin name "${plugin.name}" is reserved and cannot be used — it is a property every ` +
          `plain JavaScript object inherits, and context.plugins is keyed by plugin name. Rename the plugin.`,
      )
    }
    if (pluginMap.has(plugin.name)) {
      throw new Error(`Duplicate plugin name: ${plugin.name}`)
    }
    pluginMap.set(plugin.name, plugin)
  }

  function visit(pluginName: string, path: string[] = []): void {
    if (visited.has(pluginName)) return

    if (visiting.has(pluginName)) {
      throw new Error(`Circular dependency detected: ${[...path, pluginName].join(' -> ')}`)
    }

    const plugin = pluginMap.get(pluginName)
    if (!plugin) {
      throw new Error(
        `Plugin "${pluginName}" is required by "${path[path.length - 1]}" but not found`,
      )
    }

    visiting.add(pluginName)

    if (plugin.dependencies) {
      for (const dep of plugin.dependencies) {
        visit(dep, [...path, pluginName])
      }
    }

    visiting.delete(pluginName)
    visited.add(pluginName)
    sorted.push(plugin)
  }

  for (const plugin of plugins) {
    visit(plugin.name)
  }

  return sorted
}

function chainSideEffects<TArgs>(
  first: ((args: TArgs) => Promise<void> | void) | undefined,
  second: ((args: TArgs) => Promise<void> | void) | undefined,
): ((args: TArgs) => Promise<void>) | undefined {
  if (!first && !second) return undefined
  return async (args: TArgs) => {
    if (first) await first(args)
    if (second) await second(args)
  }
}

function mergeHooks(existing: Hooks | undefined, extension: Hooks | undefined): Hooks | undefined {
  if (!extension) return existing
  if (!existing) return extension

  const merged: Partial<Hooks> = {}

  if (existing.resolveInput || extension.resolveInput) {
    if (existing.resolveInput && extension.resolveInput) {
      merged.resolveInput = async (args) => {
        const result1 = await existing.resolveInput!(args)
        if (!isPlainObject(result1)) {
          throw new UsageError([
            `resolveInput on "${args.listKey}" must return the resolved data object, got ${result1 === null ? 'null' : typeof result1}.`,
          ])
        }
        const result2 = await extension.resolveInput!({ ...args, resolvedData: result1 })
        return result2
      }
    } else {
      merged.resolveInput = existing.resolveInput || extension.resolveInput
    }
  }

  const validate = chainSideEffects(existing.validate, extension.validate)
  if (validate) merged.validate = validate

  const validateInput = chainSideEffects(existing.validateInput, extension.validateInput)
  if (validateInput) merged.validateInput = validateInput

  const beforeOperation = chainSideEffects(existing.beforeOperation, extension.beforeOperation)
  if (beforeOperation) merged.beforeOperation = beforeOperation

  const afterOperation = chainSideEffects(existing.afterOperation, extension.afterOperation)
  if (afterOperation) merged.afterOperation = afterOperation

  const beforeTransaction = chainSideEffects(
    existing.beforeTransaction,
    extension.beforeTransaction,
  )
  if (beforeTransaction) merged.beforeTransaction = beforeTransaction

  const afterTransaction = chainSideEffects(existing.afterTransaction, extension.afterTransaction)
  if (afterTransaction) merged.afterTransaction = afterTransaction

  return Object.keys(merged).length > 0 ? (merged as Hooks) : undefined
}

/**
 * Read data a plugin stored via `context.setPluginData<T>(pluginName, data)`.
 * The type parameter is asserted here, once, so a consumer reading a plugin's
 * data back never has to cast `config._pluginData` itself.
 */
export function getPluginData<T>(config: OpenSaasConfig, pluginName: string): T | undefined {
  return config._pluginData?.[pluginName] as T | undefined
}

export async function executePlugins(config: OpenSaasConfig): Promise<OpenSaasConfig> {
  if (!config.plugins || config.plugins.length === 0) {
    return config
  }

  const sortedPlugins = sortPluginsByDependencies(config.plugins)

  let currentConfig: OpenSaasConfig = {
    ...config,
    lists: { ...config.lists },
    _pluginData: nullPrototypeRegistry(),
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Registry must accept any field config builder
  const fieldTypeRegistry = new Map<string, (options?: unknown) => BaseFieldConfig<any>>()

  const mcpToolsRegistry: McpCustomTool[] = []

  const fieldOwners = new Map<string, Map<string, string>>()
  const claimFields = (listKey: string, fieldKeys: string[], owner: string) => {
    const owners = fieldOwners.get(listKey) ?? new Map<string, string>()
    for (const key of fieldKeys) if (!owners.has(key)) owners.set(key, owner)
    fieldOwners.set(listKey, owners)
  }

  for (const plugin of sortedPlugins) {
    const context: PluginContext = {
      config: currentConfig,

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Plugin context must accept any list config
      addList: (name: string, listConfig: ListConfig<any>) => {
        if (RESERVED_OBJECT_KEYS.has(name)) {
          throw new Error(
            `Plugin "${plugin.name}" tried to add list "${name}", which is reserved — it is a property every ` +
              `plain JavaScript object inherits, and config.lists is keyed by list name. Use a different list name.`,
          )
        }
        if (Object.hasOwn(currentConfig.lists, name)) {
          throw new Error(
            `Plugin "${plugin.name}" tried to add list "${name}" but it already exists. Use extendList() to modify existing lists.`,
          )
        }
        currentConfig.lists[name] = listConfig
        claimFields(name, Object.keys(listConfig.fields), plugin.name)
      },

      extendList: (name, extension) => {
        if (RESERVED_OBJECT_KEYS.has(name)) {
          throw new Error(
            `Plugin "${plugin.name}" tried to extend list "${name}", which is reserved — it is a property every ` +
              `plain JavaScript object inherits, and config.lists is keyed by list name. Use a different list name.`,
          )
        }
        const existing = Object.hasOwn(currentConfig.lists, name)
          ? currentConfig.lists[name]
          : undefined
        if (!existing) {
          throw new Error(
            `Plugin "${plugin.name}" tried to extend list "${name}" but it doesn't exist. Use addList() to create new lists.`,
          )
        }

        if (extension.access?.operation) {
          throw new Error(
            `Plugin "${plugin.name}" tried to set operation-level access while extending list "${name}", ` +
              `but access control belongs to the application (or whichever party created the list), never a ` +
              `plugin extending it. Remove "access" from this extension.`,
          )
        }

        const owners = fieldOwners.get(name)
        for (const fieldKey of Object.keys(extension.fields ?? {})) {
          const owner = owners?.get(fieldKey)
          if (owner !== undefined && owner !== plugin.name) {
            throw new Error(
              `Plugin "${plugin.name}" tried to redeclare field "${fieldKey}" on list "${name}", but that field ` +
                `was introduced by plugin "${owner}". A field belongs to the plugin that introduced it — ` +
                `redeclaring it would silently discard its access, hooks and options.`,
            )
          }
        }

        const mergedFields = {
          ...existing.fields,
          ...extension.fields,
        }

        claimFields(
          name,
          Object.keys(extension.fields ?? {}).filter((key) => !Object.hasOwn(existing.fields, key)),
          plugin.name,
        )

        const mergedHooks = mergeHooks(existing.hooks, extension.hooks)

        const mergedMcp = mergeListMcp(
          { pluginName: plugin.name, listName: name },
          existing.mcp,
          extension.mcp,
        )

        currentConfig.lists[name] = {
          ...existing,
          fields: mergedFields,
          hooks: mergedHooks,
          mcp: mergedMcp,
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Field type registry must accept any field config
      registerFieldType: (type: string, builder: (options?: unknown) => BaseFieldConfig<any>) => {
        if (fieldTypeRegistry.has(type)) {
          throw new Error(
            `Plugin "${plugin.name}" tried to register field type "${type}" but it's already registered`,
          )
        }
        fieldTypeRegistry.set(type, builder)
      },

      registerMcpTool: (tool: McpCustomTool) => {
        mcpToolsRegistry.push(tool)
      },

      addExtension: (descriptor) => {
        const { name, from } = descriptor
        const declared = currentConfig.db?.extensions ?? []
        const existing = declared.find((candidate) => candidate.name === name)
        if (existing) {
          if (existing.from !== from) {
            throw new Error(
              `Plugin "${plugin.name}" tried to add extension pack "${name}" from "${from}", but the config already declares "${name}" from "${existing.from}". ` +
                `Two packs cannot share a name — rename one of them, or point both declarations at the same package.`,
            )
          }
          return
        }
        currentConfig.db = { ...currentConfig.db, extensions: [...declared, { ...descriptor }] }
      },

      setPluginData: <T>(pluginName: string, data: T) => {
        if (!currentConfig._pluginData) {
          currentConfig._pluginData = nullPrototypeRegistry()
        }
        currentConfig._pluginData[pluginName] = data
      },
    }

    await plugin.init(context)
  }

  if (mcpToolsRegistry.length > 0) {
    if (!currentConfig._pluginData) {
      currentConfig._pluginData = nullPrototypeRegistry()
    }
    currentConfig._pluginData.__mcpTools = mcpToolsRegistry
  }

  if (!currentConfig._plugins) {
    currentConfig._plugins = []
  }
  currentConfig._plugins = sortedPlugins

  return currentConfig
}

export async function executeBeforeGenerateHooks(config: OpenSaasConfig): Promise<OpenSaasConfig> {
  if (!config.plugins || config.plugins.length === 0) {
    return config
  }

  let currentConfig = config

  for (const plugin of config.plugins) {
    if (plugin.beforeGenerate) {
      currentConfig = await plugin.beforeGenerate(currentConfig)
    }
  }

  return currentConfig
}

export async function executeAfterGenerateHooks(
  config: OpenSaasConfig,
  files: { contractModule: string; types: string; context: string; [key: string]: string },
): Promise<{ contractModule: string; types: string; context: string; [key: string]: string }> {
  if (!config.plugins || config.plugins.length === 0) {
    return files
  }

  let currentFiles = files

  for (const plugin of config.plugins) {
    if (plugin.afterGenerate) {
      currentFiles = await plugin.afterGenerate(currentFiles)
    }
  }

  return currentFiles
}
