import { config, list } from '@opensaas/stack-core'
import {
  checkbox,
  relationship,
  select,
  text,
  timestamp,
  virtual,
} from '@opensaas/stack-core/fields'
import { file, image } from '@opensaas/stack-storage/fields'
import { richText } from '@opensaas/stack-tiptap/fields'

export default config({
  db: {
    provider: 'postgresql',
    idField: 'uuid7',
    timestamps: true,
    schemas: ['public', 'audit'],
    extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
  },
  lists: {
    User: list({
      fields: {
        email: text({ validation: { isRequired: true }, isIndexed: 'unique' }),
        name: text(),
        active: checkbox({ defaultValue: true }),
        posts: relationship({ ref: 'Post.author', many: true }),
        profile: relationship({ ref: 'Profile.user' }),
        manager: relationship({ ref: 'User.reports' }),
        reports: relationship({ ref: 'User.manager', many: true }),
      },
    }),
    Profile: list({
      fields: {
        bio: text(),
        user: relationship({ ref: 'User.profile', db: { foreignKey: true, onDelete: 'cascade' } }),
      },
    }),
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        status: select({
          options: [
            { label: 'Draft', value: 'draft' },
            { label: 'Published', value: 'published' },
          ],
          defaultValue: 'draft',
          db: { type: 'enum' },
        }),
        publishedAt: timestamp(),
        body: richText(),
        hero: image({ storage: 'images' }),
        attachment: file({ storage: 'documents' }),
        author: relationship({ ref: 'User.posts', db: { onDelete: 'setNull' } }),
        category: relationship({ ref: 'Category' }),
        byline: virtual({
          type: 'string',
          needs: ['author', 'title'],
          hooks: { resolveOutput: ({ item }) => `${item.title} by ${item.authorId ?? '?'}` },
        }),
      },
      db: {
        map: 'post',
        indexes: [{ fields: ['author', 'status'], name: 'post_author_status' }],
      },
    }),
    Category: list({
      fields: { name: text({ validation: { isRequired: true }, isIndexed: 'unique' }) },
      db: { timestamps: false },
    }),
    AuditEntry: list({
      fields: {
        action: text({ validation: { isRequired: true } }),
        actor: relationship({ ref: 'User' }),
      },
      db: { schema: 'audit' },
    }),
    Settings: list({
      isSingleton: true,
      fields: {
        siteName: text({ defaultValue: 'Fixture' }),
        maintenanceMode: checkbox({ defaultValue: false }),
      },
    }),
  },
})
