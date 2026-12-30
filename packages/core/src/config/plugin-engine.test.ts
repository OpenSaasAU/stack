import { describe, test, expect, vi } from 'vitest'
import {
  executePlugins,
  executeBeforeGenerateHooks,
  executeAfterGenerateHooks,
  getPluginData,
} from './plugin-engine.js'
import { z } from 'zod'
import type {
  BaseFieldConfig,
  ListMcpConfig,
  OpenSaasConfig,
  Plugin,
  PluginContext,
  TypeInfo,
} from './types.js'
import { text, integer } from '../fields/index.js'

describe('Plugin Engine', () => {
  describe('dependency resolution', () => {
    test('executes plugins with no dependencies', async () => {
      const initSpy = vi.fn()
      const plugin: Plugin = {
        name: 'test-plugin',
        init: initSpy,
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      await executePlugins(config)
      expect(initSpy).toHaveBeenCalledTimes(1)
    })

    test('sorts plugins by dependencies', async () => {
      const executionOrder: string[] = []

      const pluginA: Plugin = {
        name: 'plugin-a',
        init: async () => {
          executionOrder.push('a')
        },
      }

      const pluginB: Plugin = {
        name: 'plugin-b',
        dependencies: ['plugin-a'],
        init: async () => {
          executionOrder.push('b')
        },
      }

      const pluginC: Plugin = {
        name: 'plugin-c',
        dependencies: ['plugin-b', 'plugin-a'],
        init: async () => {
          executionOrder.push('c')
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [pluginC, pluginB, pluginA],
      }

      await executePlugins(config)
      expect(executionOrder).toEqual(['a', 'b', 'c'])
    })

    test('detects circular dependencies', async () => {
      const pluginA: Plugin = {
        name: 'plugin-a',
        dependencies: ['plugin-b'],
        init: async () => {},
      }

      const pluginB: Plugin = {
        name: 'plugin-b',
        dependencies: ['plugin-a'],
        init: async () => {},
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [pluginA, pluginB],
      }

      await expect(executePlugins(config)).rejects.toThrow('Circular dependency detected')
    })

    test('throws on missing dependencies', async () => {
      const plugin: Plugin = {
        name: 'plugin-a',
        dependencies: ['missing-plugin'],
        init: async () => {},
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow(
        'Plugin "missing-plugin" is required by "plugin-a" but not found',
      )
    })

    test('throws on duplicate plugin names', async () => {
      const plugin1: Plugin = {
        name: 'duplicate',
        init: async () => {},
      }

      const plugin2: Plugin = {
        name: 'duplicate',
        init: async () => {},
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin1, plugin2],
      }

      await expect(executePlugins(config)).rejects.toThrow('Duplicate plugin name: duplicate')
    })

    test.each(['__proto__', 'constructor', 'prototype'])(
      'throws on the reserved plugin name %s',
      async (name) => {
        const plugin: Plugin = { name, init: async () => {} }

        const config: OpenSaasConfig = {
          db: { provider: 'postgresql' },
          lists: {},
          plugins: [plugin],
        }

        await expect(executePlugins(config)).rejects.toThrow(`Plugin name "${name}" is reserved`)
      },
    )

    test('handles complex dependency chains', async () => {
      const executionOrder: string[] = []

      const plugins: Plugin[] = [
        {
          name: 'base',
          init: async () => {
            executionOrder.push('base')
          },
        },
        {
          name: 'auth',
          dependencies: ['base'],
          init: async () => {
            executionOrder.push('auth')
          },
        },
        {
          name: 'profile',
          dependencies: ['auth'],
          init: async () => {
            executionOrder.push('profile')
          },
        },
        {
          name: 'notifications',
          dependencies: ['auth'],
          init: async () => {
            executionOrder.push('notifications')
          },
        },
        {
          name: 'admin',
          dependencies: ['auth', 'profile', 'notifications'],
          init: async () => {
            executionOrder.push('admin')
          },
        },
      ]

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: plugins.reverse(),
      }

      await executePlugins(config)

      expect(executionOrder.indexOf('base')).toBeLessThan(executionOrder.indexOf('auth'))
      expect(executionOrder.indexOf('auth')).toBeLessThan(executionOrder.indexOf('profile'))
      expect(executionOrder.indexOf('auth')).toBeLessThan(executionOrder.indexOf('notifications'))
      expect(executionOrder.indexOf('profile')).toBeLessThan(executionOrder.indexOf('admin'))
      expect(executionOrder.indexOf('notifications')).toBeLessThan(executionOrder.indexOf('admin'))
    })
  })

  describe('plugin initialization', () => {
    test('provides correct context to init', async () => {
      let receivedContext: PluginContext | undefined

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          receivedContext = context
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
        plugins: [plugin],
      }

      await executePlugins(config)

      expect(receivedContext).toBeDefined()
      expect(receivedContext!.config).toBeDefined()
      expect(receivedContext!.config.lists.Post).toBeDefined()
      expect(typeof receivedContext!.addList).toBe('function')
      expect(typeof receivedContext!.extendList).toBe('function')
      expect(typeof receivedContext!.registerFieldType).toBe('function')
      expect(typeof receivedContext!.registerMcpTool).toBe('function')
      expect(typeof receivedContext!.addExtension).toBe('function')
      expect(typeof receivedContext!.setPluginData).toBe('function')
    })

    test('stores plugin data correctly', async () => {
      const pluginData = { apiKey: 'secret', enabled: true }

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.setPluginData('test-plugin', pluginData)
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result._pluginData).toBeDefined()
      expect(result._pluginData!['test-plugin']).toEqual(pluginData)
    })

    test('allows multiple plugins to store data', async () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.setPluginData('plugin-1', { value: 1 })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.setPluginData('plugin-2', { value: 2 })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      expect(result._pluginData!['plugin-1']).toEqual({ value: 1 })
      expect(result._pluginData!['plugin-2']).toEqual({ value: 2 })
    })

    test('getPluginData reads back what setPluginData stored', async () => {
      type TestPluginData = { apiKey: string; enabled: boolean }
      const pluginData: TestPluginData = { apiKey: 'secret', enabled: true }

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.setPluginData<TestPluginData>('test-plugin', pluginData)
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(getPluginData<TestPluginData>(result, 'test-plugin')).toEqual(pluginData)
    })

    test('getPluginData returns undefined for a name no plugin stored', async () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
      }

      expect(getPluginData(config, 'nonexistent')).toBeUndefined()
    })

    test('handles empty plugin list', async () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [],
      }

      const result = await executePlugins(config)
      expect(result).toEqual(config)
    })

    test('handles no plugins property', async () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
      }

      const result = await executePlugins(config)
      expect(result).toEqual(config)
    })
  })

  describe('addList', () => {
    test('adds a new list to config', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.addList('User', {
            fields: {
              email: text(),
              age: integer(),
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.lists.User).toBeDefined()
      expect(result.lists.User.fields.email).toBeDefined()
      expect(result.lists.User.fields.age).toBeDefined()
    })

    test('throws when adding duplicate list', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.addList('Post', {
            fields: {
              title: text(),
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              content: text(),
            },
          },
        },
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow(
        'Plugin "test-plugin" tried to add list "Post" but it already exists',
      )
    })

    test.each(['__proto__', 'constructor', 'prototype'])(
      'throws when adding a list named %s',
      async (name) => {
        const plugin: Plugin = {
          name: 'test-plugin',
          init: async (context) => {
            context.addList(name, { fields: { title: text() } })
          },
        }

        const config: OpenSaasConfig = {
          db: { provider: 'postgresql' },
          lists: {},
          plugins: [plugin],
        }

        await expect(executePlugins(config)).rejects.toThrow(
          `Plugin "test-plugin" tried to add list "${name}", which is reserved`,
        )
      },
    )

    test('multiple plugins can add different lists', async () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.addList('User', { fields: { email: text() } })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.addList('Session', { fields: { token: text() } })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      expect(result.lists.User).toBeDefined()
      expect(result.lists.Session).toBeDefined()
    })
  })

  describe('extendList', () => {
    test('extends existing list with new fields', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('Post', {
            fields: {
              views: integer(),
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.lists.Post.fields.title).toBeDefined()
      expect(result.lists.Post.fields.views).toBeDefined()
    })

    describe('field ownership', () => {
      const run = (plugins: Plugin[], app = true) =>
        executePlugins({
          db: { provider: 'postgresql' },
          lists: app ? { Post: { fields: { title: text() } } } : {},
          plugins,
        })
      const a: Plugin = {
        name: 'a',
        init: async (c) => c.extendList('Post', { fields: { summary: text() } }),
      }

      test('throws when a plugin redeclares a field another plugin extended in', async () => {
        const b: Plugin = {
          name: 'b',
          dependencies: ['a'],
          init: async (c) => c.extendList('Post', { fields: { summary: text() } }),
        }
        await expect(run([a, b])).rejects.toThrow(
          /Plugin "b".*"summary".*"Post".*introduced by plugin "a"/,
        )
      })

      test('throws when the field was introduced through addList', async () => {
        const adder: Plugin = {
          name: 'a',
          init: async (c) => c.addList('Note', { fields: { body: text() } }),
        }
        const b: Plugin = {
          name: 'b',
          dependencies: ['a'],
          init: async (c) => c.extendList('Note', { fields: { body: text() } }),
        }
        await expect(run([adder, b])).rejects.toThrow(/"body".*"Note".*introduced by plugin "a"/)
      })

      test('allows a plugin to redeclare its own field', async () => {
        const self: Plugin = {
          name: 'a',
          init: async (c) => {
            c.extendList('Post', { fields: { summary: text() } })
            c.extendList('Post', { fields: { summary: integer() } })
          },
        }
        const result = await run([self])
        expect(result.lists.Post.fields.summary.type).toBe('integer')
      })

      test('allows a plugin to redeclare an app-declared field', async () => {
        const p: Plugin = {
          name: 'p',
          init: async (c) => c.extendList('Post', { fields: { title: integer() } }),
        }
        const result = await run([p])
        expect(result.lists.Post.fields.title.type).toBe('integer')
      })

      test('keeps an app-declared field app-owned across successive plugin refinements', async () => {
        const first: Plugin = {
          name: 'first',
          init: async (c) => c.extendList('Post', { fields: { title: integer() } }),
        }
        const second: Plugin = {
          name: 'second',
          dependencies: ['first'],
          init: async (c) => c.extendList('Post', { fields: { title: text() } }),
        }
        const result = await run([first, second])
        expect(result.lists.Post.fields.title.type).toBe('text')
      })

      test('allows a plugin to add a new field to a list another plugin created', async () => {
        const adder: Plugin = {
          name: 'a',
          init: async (c) => c.addList('Note', { fields: { body: text() } }),
        }
        const b: Plugin = {
          name: 'b',
          dependencies: ['a'],
          init: async (c) => c.extendList('Note', { fields: { tag: text() } }),
        }
        const result = await run([adder, b])
        expect(result.lists.Note.fields.tag).toBeDefined()
      })
    })

    test('throws when extending non-existent list', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('User', {
            fields: {
              name: text(),
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow(
        'Plugin "test-plugin" tried to extend list "User" but it doesn\'t exist',
      )
    })

    test.each(['__proto__', 'constructor', 'prototype'])(
      'throws when extending a list named %s, even when the config declares one',
      async (name) => {
        const plugin: Plugin = {
          name: 'test-plugin',
          init: async (context) => {
            context.extendList(name, { fields: { views: integer() } })
          },
        }

        const config: OpenSaasConfig = {
          db: { provider: 'postgresql' },
          lists: {},
          plugins: [plugin],
        }

        await expect(executePlugins(config)).rejects.toThrow(
          `Plugin "test-plugin" tried to extend list "${name}", which is reserved`,
        )
      },
    )

    test('merges fields from multiple plugins', async () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            fields: { views: integer() },
          })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.extendList('Post', {
            fields: { likes: integer() },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      expect(result.lists.Post.fields.title).toBeDefined()
      expect(result.lists.Post.fields.views).toBeDefined()
      expect(result.lists.Post.fields.likes).toBeDefined()
    })
  })

  describe('hook merging', () => {
    test('merges resolveInput hooks from multiple plugins', async () => {
      const values: string[] = []

      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              resolveInput: async ({ resolvedData }) => {
                values.push('plugin-1')
                return { ...resolvedData, field1: 'value1' }
              },
            },
          })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              resolveInput: async ({ resolvedData }) => {
                values.push('plugin-2')
                return { ...resolvedData, field2: 'value2' }
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      const resolvedData = await result.lists.Post.hooks!.resolveInput!({
        operation: 'create',
        resolvedData: { title: 'test' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(values).toEqual(['plugin-1', 'plugin-2'])
      expect(resolvedData).toEqual({
        title: 'test',
        field1: 'value1',
        field2: 'value2',
      })
    })

    test('merges validateInput hooks from multiple plugins', async () => {
      const validations: string[] = []

      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              validateInput: async () => {
                validations.push('plugin-1')
              },
            },
          })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              validateInput: async () => {
                validations.push('plugin-2')
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      await result.lists.Post.hooks!.validateInput!({
        operation: 'create',
        resolvedData: { title: 'test' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(validations).toEqual(['plugin-1', 'plugin-2'])
    })

    test('merges beforeOperation hooks from multiple plugins', async () => {
      const operations: string[] = []

      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              beforeOperation: async () => {
                operations.push('plugin-1')
              },
            },
          })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              beforeOperation: async () => {
                operations.push('plugin-2')
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      await result.lists.Post.hooks!.beforeOperation!({
        operation: 'create',
        resolvedData: { title: 'test' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(operations).toEqual(['plugin-1', 'plugin-2'])
    })

    test('merges afterOperation hooks from multiple plugins', async () => {
      const operations: string[] = []

      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              afterOperation: async () => {
                operations.push('plugin-1')
              },
            },
          })
        },
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              afterOperation: async () => {
                operations.push('plugin-2')
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin1, plugin2],
      }

      const result = await executePlugins(config)

      await result.lists.Post.hooks!.afterOperation!({
        operation: 'create',
        item: { id: '1', title: 'test' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(operations).toEqual(['plugin-1', 'plugin-2'])
    })

    test('handles single hook without merging', async () => {
      const plugin: Plugin = {
        name: 'plugin-1',
        init: async (context) => {
          context.extendList('Post', {
            hooks: {
              resolveInput: async ({ resolvedData }) => {
                return { ...resolvedData, modified: true }
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      const resolvedData = await result.lists.Post.hooks!.resolveInput!({
        operation: 'create',
        resolvedData: { title: 'test' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(resolvedData).toEqual({
        title: 'test',
        modified: true,
      })
    })
  })

  describe('access control guardrail (ADR-0013)', () => {
    test('throws when an extension carries operation access for a pre-existing list', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('Post', {
            access: {
              operation: {
                query: () => true,
                create: ({ session }) => !!session,
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            access: {
              operation: {
                update: ({ session }) => !!session,
              },
            },
          },
        },
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow(
        'Plugin "test-plugin" tried to set operation-level access while extending list "Post"',
      )
    })

    test('extension attempting to override existing access throws instead of silently winning', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('Post', {
            access: {
              operation: {
                query: () => false,
              },
            },
          })
        },
      }

      const originalQuery = vi.fn(() => true)

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            access: {
              operation: {
                query: originalQuery,
              },
            },
          },
        },
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow('Post')

      expect(config.lists.Post.access?.operation?.query).toBe(originalQuery)
    })

    test('extension providing only fields/hooks for a pre-existing list leaves its access untouched', async () => {
      const originalQuery = vi.fn(() => true)

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('Post', {
            fields: { views: integer() },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            access: {
              operation: {
                query: originalQuery,
              },
            },
          },
        },
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.lists.Post.fields.views).toBeDefined()
      expect(result.lists.Post.access?.operation?.query).toBe(originalQuery)
    })

    test('a plugin creating a new list may still set its access via addList', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.addList('Widget', {
            fields: { name: text() },
            access: {
              operation: {
                query: () => true,
              },
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.lists.Widget.access?.operation?.query).toBeDefined()
    })
  })

  describe('MCP integration', () => {
    test('registers MCP tools from plugins', async () => {
      const customTool = {
        name: 'customTool',
        listKey: 'Post',
        handler: async () => ({ success: true }),
        description: 'Custom tool',
        inputSchema: {
          type: 'object' as const,
          properties: {},
        },
      }

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.registerMcpTool!(customTool)
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result._pluginData?.__mcpTools).toEqual([customTool])
    })

    test('merges MCP config on list extension', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.extendList('Post', {
            mcp: {
              enabled: true,
              customTools: [
                {
                  name: 'publishPost',
                  handler: async () => ({ success: true }),
                  description: 'Publish a post',
                  inputSchema: {
                    type: 'object' as const,
                    properties: {},
                  },
                },
              ],
            },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            mcp: {
              tools: { create: true },
            },
          },
        },
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.lists.Post.mcp?.enabled).toBe(true)
      expect(result.lists.Post.mcp?.tools).toEqual({ create: true })
      expect(result.lists.Post.mcp?.customTools).toHaveLength(1)
    })

    test('a plugin cannot change an mcp key the list already sets', async () => {
      const cases: Array<{ app: ListMcpConfig; plugin: ListMcpConfig; path: string }> = [
        { app: { enabled: false }, plugin: { enabled: true }, path: 'mcp.enabled' },
        {
          app: { tools: { update: true } },
          plugin: { tools: { update: false } },
          path: 'mcp.tools.update',
        },
        {
          app: { scopes: { write: 'app:write' } },
          plugin: { scopes: { write: ['other'] } },
          path: 'mcp.scopes.write',
        },
      ]
      for (const { app, plugin: extension, path } of cases) {
        const plugin: Plugin = {
          name: 'widening-plugin',
          init: async (context) => {
            context.extendList('Post', { mcp: extension })
          },
        }
        await expect(
          executePlugins({
            db: { provider: 'postgresql' },
            lists: { Post: { fields: { title: text() }, mcp: app } },
            plugins: [plugin],
          }),
        ).rejects.toThrow(`Plugin "widening-plugin" tried to set "${path}" on list "Post"`)
      }
    })

    test('a plugin restating an mcp key at the same value, and unset keys, merge per key', async () => {
      const plugin: Plugin = {
        name: 'agreeing-plugin',
        init: async (context) => {
          context.extendList('Post', {
            mcp: {
              scopes: { write: ['app:write'], read: 'p:read' },
              tools: { update: true, delete: true },
            },
          })
        },
      }
      const result = await executePlugins({
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            mcp: { scopes: { write: 'app:write' }, tools: { create: true, update: true } },
          },
        },
        plugins: [plugin],
      })
      expect(result.lists.Post.mcp?.tools).toEqual({ create: true, update: true, delete: true })
      expect(result.lists.Post.mcp?.scopes).toEqual({ read: 'p:read', write: 'app:write' })
    })

    test("every mcp key a plugin sets reaches the list, its custom tools after the list's own", async () => {
      const toolNamed = (name: string) => ({
        name,
        description: name,
        inputSchema: { type: 'object' as const, properties: {} },
        handler: async () => ({ success: true }),
      })
      const listTool = toolNamed('publishPost')
      const pluginTool = toolNamed('auditPost')
      const everyKey: Required<ListMcpConfig> = {
        enabled: true,
        tools: { read: false, create: true, update: true, delete: true },
        scopes: { read: 'p:read', write: 'p:write' },
        customTools: [pluginTool],
      }
      const result = await executePlugins({
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
            mcp: { tools: {}, scopes: {}, customTools: [listTool] },
          },
        },
        plugins: [
          {
            name: 'filling-plugin',
            init: async (context) => context.extendList('Post', { mcp: everyKey }),
          },
        ],
      })
      expect(result.lists.Post.mcp).toEqual({ ...everyKey, customTools: [listTool, pluginTool] })
    })

    test('a plugin custom tool whose name the list already uses is refused', async () => {
      const tool = {
        name: 'publishPost',
        description: 'Publish a post',
        inputSchema: { type: 'object' as const, properties: {} },
        handler: async () => ({ success: true }),
      }
      const plugin: Plugin = {
        name: 'clashing-plugin',
        init: async (context) => {
          context.extendList('Post', { mcp: { customTools: [tool] } })
        },
      }
      await expect(
        executePlugins({
          db: { provider: 'postgresql' },
          lists: { Post: { fields: { title: text() }, mcp: { customTools: [tool] } } },
          plugins: [plugin],
        }),
      ).rejects.toThrow('tried to add MCP custom tool "publishPost" to list "Post"')
    })

    test("a plugin adding a scope to the list's own is refused", async () => {
      await expect(
        executePlugins({
          db: { provider: 'postgresql' },
          lists: {
            Post: { fields: { title: text() }, mcp: { scopes: { write: ['a:write'] } } },
          },
          plugins: [
            {
              name: 'adding-plugin',
              init: async (context) => {
                context.extendList('Post', {
                  mcp: { scopes: { write: ['a:write', 'b:write'] } },
                })
              },
            },
          ],
        }),
      ).rejects.toThrow('tried to set "mcp.scopes.write" on list "Post"')
    })

    test('a plugin restating scopes in another order is the same scopes', async () => {
      const plugin: Plugin = {
        name: 'reordering-plugin',
        init: async (context) => {
          context.extendList('Post', { mcp: { scopes: { write: ['b:write', 'a:write'] } } })
        },
      }
      const result = await executePlugins({
        db: { provider: 'postgresql' },
        lists: {
          Post: { fields: { title: text() }, mcp: { scopes: { write: ['a:write', 'b:write'] } } },
        },
        plugins: [plugin],
      })
      expect(result.lists.Post.mcp?.scopes?.write).toEqual(['a:write', 'b:write'])
    })

    test('a plugin passing two custom tools of one name is refused on a list with none', async () => {
      const tool = {
        name: 'auditPost',
        description: 'Audit a post',
        inputSchema: { type: 'object' as const, properties: {} },
        handler: async () => ({ audited: true }),
      }
      const plugin: Plugin = {
        name: 'doubling-plugin',
        init: async (context) => {
          context.extendList('Post', {
            mcp: { tools: { create: true }, customTools: [tool, tool] },
          })
        },
      }
      await expect(
        executePlugins({
          db: { provider: 'postgresql' },
          lists: { Post: { fields: { title: text() } } },
          plugins: [plugin],
        }),
      ).rejects.toThrow('tried to add MCP custom tool "auditPost" to list "Post"')
    })
  })

  describe('addExtension (ADR-0049)', () => {
    const pgvector = { name: 'pgvector', from: '@prisma/orm-extension-pgvector' }

    test('declares a pack the config did not, reachable from the resolved db.extensions', async () => {
      const plugin: Plugin = {
        name: 'rag',
        init: async (context) => {
          context.addExtension(pgvector)
        },
      }

      const result = await executePlugins({
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      })

      expect(result.db.extensions).toEqual([pgvector])
    })

    test('merges idempotently with an app declaration whose from agrees', async () => {
      const plugin: Plugin = {
        name: 'rag',
        init: async (context) => {
          context.addExtension(pgvector)
          context.addExtension({ ...pgvector })
        },
      }

      const result = await executePlugins({
        db: { provider: 'postgresql', extensions: [{ ...pgvector }] },
        lists: {},
        plugins: [plugin],
      })

      expect(result.db.extensions).toEqual([pgvector])
    })

    test('refuses a pack whose name is already declared from a different package', async () => {
      const plugin: Plugin = {
        name: 'rag',
        init: async (context) => {
          context.addExtension({ name: 'pgvector', from: '@acme/vector-pack' })
        },
      }

      await expect(
        executePlugins({
          db: { provider: 'postgresql', extensions: [pgvector] },
          lists: {},
          plugins: [plugin],
        }),
      ).rejects.toThrow(
        'Plugin "rag" tried to add extension pack "pgvector" from "@acme/vector-pack", but the config already declares "pgvector" from "@prisma/orm-extension-pgvector"',
      )
    })

    test('does not mutate the original db config', async () => {
      const plugin: Plugin = {
        name: 'rag',
        init: async (context) => {
          context.addExtension(pgvector)
        },
      }
      const db = { provider: 'postgresql' as const, extensions: [] }

      await executePlugins({ db, lists: {}, plugins: [plugin] })

      expect(db.extensions).toEqual([])
    })
  })

  describe('field type registration', () => {
    test('throws when registering duplicate field type', async () => {
      const customFieldBuilder = (): BaseFieldConfig<TypeInfo> => ({
        type: 'customField',
        getZodSchema: () => z.string(),
        getContractField: (fieldName: string) => ({
          kind: 'column',
          name: fieldName,
          type: { pack: 'pg', type: 'text' },
          nullable: false,
        }),
      })

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.registerFieldType!('customField', customFieldBuilder)
          context.registerFieldType!('customField', customFieldBuilder)
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      await expect(executePlugins(config)).rejects.toThrow(
        'Plugin "test-plugin" tried to register field type "customField" but it\'s already registered',
      )
    })
  })

  describe('generation lifecycle hooks', () => {
    test('executes beforeGenerate hooks', async () => {
      const beforeGenerate = vi.fn((config: OpenSaasConfig) => {
        return {
          ...config,
          lists: {
            ...config.lists,
            NewList: {
              fields: {
                title: text(),
              },
            },
          },
        }
      })

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async () => {},
        beforeGenerate,
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const result = await executeBeforeGenerateHooks(config)

      expect(beforeGenerate).toHaveBeenCalledTimes(1)
      expect(result.lists.NewList).toBeDefined()
    })

    test('chains beforeGenerate hooks', async () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async () => {},
        beforeGenerate: async (config) => ({
          ...config,
          lists: {
            ...config.lists,
            List1: { fields: { field1: text() } },
          },
        }),
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async () => {},
        beforeGenerate: async (config) => ({
          ...config,
          lists: {
            ...config.lists,
            List2: { fields: { field2: text() } },
          },
        }),
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin1, plugin2],
      }

      const result = await executeBeforeGenerateHooks(config)

      expect(result.lists.List1).toBeDefined()
      expect(result.lists.List2).toBeDefined()
    })

    test('executes afterGenerate hooks', async () => {
      const afterGenerate = vi.fn((files) => {
        return {
          ...files,
          contractModule: files.contractModule + '\n// Modified by plugin',
        }
      })

      const plugin: Plugin = {
        name: 'test-plugin',
        init: async () => {},
        afterGenerate,
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin],
      }

      const files = {
        contractModule: 'schema content',
        types: 'types content',
        context: 'context content',
      }

      const result = await executeAfterGenerateHooks(config, files)

      expect(afterGenerate).toHaveBeenCalledTimes(1)
      expect(result.contractModule).toContain('// Modified by plugin')
    })

    test('chains afterGenerate hooks', async () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        init: async () => {},
        afterGenerate: async (files) => ({
          ...files,
          contractModule: files.contractModule + '\n// Plugin 1',
        }),
      }

      const plugin2: Plugin = {
        name: 'plugin-2',
        init: async () => {},
        afterGenerate: async (files) => ({
          ...files,
          contractModule: files.contractModule + '\n// Plugin 2',
        }),
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [plugin1, plugin2],
      }

      const files = {
        contractModule: 'schema',
        types: 'types',
        context: 'context',
      }

      const result = await executeAfterGenerateHooks(config, files)

      expect(result.contractModule).toBe('schema\n// Plugin 1\n// Plugin 2')
    })

    test('handles no lifecycle hooks', async () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {},
        plugins: [],
      }

      const configResult = await executeBeforeGenerateHooks(config)
      expect(configResult).toEqual(config)

      const files = {
        contractModule: 'schema',
        types: 'types',
        context: 'context',
      }

      const filesResult = await executeAfterGenerateHooks(config, files)
      expect(filesResult).toEqual(files)
    })
  })

  describe('config preservation', () => {
    test('preserves original config properties', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async () => {},
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        storage: {
          uploads: { type: 's3', bucket: 'my-bucket' },
        },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin],
      }

      const result = await executePlugins(config)

      expect(result.db).toEqual(config.db)
      expect(result.storage).toEqual(config.storage)
      expect(result.lists.Post).toBeDefined()
    })

    test('does not mutate original config', async () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        init: async (context) => {
          context.addList('NewList', {
            fields: { title: text() },
          })
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: { title: text() },
          },
        },
        plugins: [plugin],
      }

      const originalListsKeys = Object.keys(config.lists)

      await executePlugins(config)

      expect(Object.keys(config.lists)).toEqual(originalListsKeys)
      expect(config.lists.NewList).toBeUndefined()
    })
  })
})
