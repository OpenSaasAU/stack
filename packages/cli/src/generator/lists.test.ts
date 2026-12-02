import { describe, it, expect } from 'vitest'
import { generateListsNamespace } from './lists.js'
import { deriveDependencyTable, type OpenSaasConfig } from '@opensaas/stack-core'
import {
  text,
  integer,
  bigInt,
  relationship,
  checkbox,
  decimal,
  calendarDay,
  select,
  json,
} from '@opensaas/stack-core/fields'

describe('Lists Namespace Generator', () => {
  describe('generateListsNamespace', () => {
    it('should generate Lists namespace for single list', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text({ validation: { isRequired: true } }),
              content: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export declare namespace Lists {')
      expect(lists).toContain('export type Post')
      expect(lists).toContain('namespace Post {')
      expect(lists).toContain("export type Item = import('./types.ts').Post")
      expect(lists).toContain('export type TypeInfo')
      expect(lists).toContain("key: 'Post'")
      expect(lists).toContain('item: Item')
      expect(lists).toContain('inputs: {')
      expect(lists).toContain("create: import('./types.ts').PostCreateInput")
      expect(lists).toContain("update: import('./types.ts').PostUpdateInput")
    })

    it("keys TypeInfo's `db` member to the generated `DB` surface (#1213)", () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain("db: import('./types.ts').DB")
    })

    it('should generate Lists namespace for multiple lists', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          User: {
            fields: {
              name: text(),
              email: text(),
            },
          },
          Post: {
            fields: {
              title: text(),
            },
          },
          Comment: {
            fields: {
              content: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export type User')
      expect(lists).toContain('export type Post')
      expect(lists).toContain('export type Comment')

      expect(lists).toContain('namespace User {')
      expect(lists).toContain('namespace Post {')
      expect(lists).toContain('namespace Comment {')

      expect(lists).toContain("key: 'User'")
      expect(lists).toContain("key: 'Post'")
      expect(lists).toContain("key: 'Comment'")
    })

    it('should include header comment with usage examples', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('/**')
      expect(lists).toContain('Generated Lists namespace from OpenSaas configuration')
      expect(lists).toContain('DO NOT EDIT')
      expect(lists).toContain('@example')
      expect(lists).toContain('import type { Lists }')
      expect(lists).toContain('list<Lists.Post.TypeInfo>')
      expect(lists).toContain('const Post: Lists.Post = list')
    })

    it('should reference correct import paths', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          User: {
            fields: {
              name: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain("import('@opensaas/stack-core').ListConfig")

      expect(lists).toContain("import('./types.ts').User")

      expect(lists).toContain("import('./types.ts').UserCreateInput")
      expect(lists).toContain("import('./types.ts').UserUpdateInput")
    })

    it('should generate TypeInfo structure correctly', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export type TypeInfo = {')
      expect(lists).toContain("key: 'Post'")
      expect(lists).toContain('item: Item')
      expect(lists).toContain('inputs: {')
      expect(lists).toContain('create:')
      expect(lists).toContain('update:')
    })

    it('should handle lists with relationships', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          User: {
            fields: {
              name: text(),
              posts: relationship({ ref: 'Post.author', many: true }),
            },
          },
          Post: {
            fields: {
              title: text(),
              author: relationship({ ref: 'User.posts' }),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export type User')
      expect(lists).toContain('export type Post')

      expect(lists).toContain("import('./types.ts').UserCreateInput")
      expect(lists).toContain("import('./types.ts').PostCreateInput")
      expect(lists).toContain("import('./types.ts').UserUpdateInput")
      expect(lists).toContain("import('./types.ts').PostUpdateInput")
    })

    it('should handle lists with various field types', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Product: {
            fields: {
              name: text(),
              price: integer(),
              isAvailable: checkbox(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export type Product')
      expect(lists).toContain('namespace Product {')
      expect(lists).toContain('export type TypeInfo')
      expect(lists).toContain("import('./types.ts').ProductCreateInput")
      expect(lists).toContain("import('./types.ts').ProductUpdateInput")
    })

    it('should close namespace properly', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          User: {
            fields: {
              name: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toMatch(/}\s*$/)
    })

    it('should generate for empty lists object', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {},
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export declare namespace Lists {')
      expect(lists).toContain('}')
      expect(lists).toContain('/**')
    })

    it('should maintain consistent formatting', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('  export type Post')
      expect(lists).toContain('  namespace Post {')
      expect(lists).toContain('    export type Item')
      expect(lists).toContain('    export type TypeInfo')
      expect(lists).toContain('      key:')
      expect(lists).toContain('      item:')
      expect(lists).toContain('      inputs: {')
      expect(lists).toContain('        create:')
      expect(lists).toContain('        update:')
    })

    it('should handle list names with special casing', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          BlogPost: {
            fields: {
              title: text(),
            },
          },
          APIKey: {
            fields: {
              key: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain('export type BlogPost')
      expect(lists).toContain('export type APIKey')
      expect(lists).toContain('namespace BlogPost {')
      expect(lists).toContain('namespace APIKey {')
      expect(lists).toContain("key: 'BlogPost'")
      expect(lists).toContain("key: 'APIKey'")
      expect(lists).toContain("import('./types.ts').BlogPostCreateInput")
      expect(lists).toContain("import('./types.ts').APIKeyCreateInput")
    })

    it('should connect List type to TypeInfo via ListConfig generic', () => {
      const config: OpenSaasConfig = {
        db: {
          provider: 'postgresql',
        },
        lists: {
          Post: {
            fields: {
              title: text(),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain(
        "export type Post = import('@opensaas/stack-core').ListConfig<Lists.Post.TypeInfo>",
      )
    })

    it('emits built-in field-config types from the /fields entry point', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Thing: {
            fields: {
              name: text(),
              count: integer(),
              occurredAtMs: bigInt(),
              price: decimal(),
              active: checkbox(),
              date: calendarDay(),
              status: select({ options: [{ label: 'A', value: 'a' }] }),
              meta: json(),
              owner: relationship({ ref: 'User' }),
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain(
        "name: import('@opensaas/stack-core/fields').TextField<Lists.Thing.TypeInfo, 'name'>",
      )
      expect(lists).toContain(
        "price: import('@opensaas/stack-core/fields').DecimalField<Lists.Thing.TypeInfo, 'price'>",
      )
      expect(lists).toContain(
        "occurredAtMs: import('@opensaas/stack-core/fields').BigIntField<Lists.Thing.TypeInfo, 'occurredAtMs'>",
      )
      expect(lists).toContain(
        "date: import('@opensaas/stack-core/fields').CalendarDayField<Lists.Thing.TypeInfo, 'date'>",
      )
      expect(lists).toContain(
        "owner: import('@opensaas/stack-core/fields').RelationshipField<Lists.Thing.TypeInfo, 'owner'>",
      )
      expect(lists).not.toContain('BaseFieldConfig')
    })

    it('falls back to BaseFieldConfig from /extend for unknown (plugin) field types', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Doc: {
            fields: {
              embedding: { type: 'embedding' } as OpenSaasConfig['lists'][string]['fields'][string],
            },
          },
        },
      }

      const lists = generateListsNamespace(config, deriveDependencyTable(config))

      expect(lists).toContain(
        "embedding: import('@opensaas/stack-core/extend').BaseFieldConfig<Lists.Doc.TypeInfo, 'embedding'>",
      )
    })
  })
})
