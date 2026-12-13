import { config, list } from '@opensaas/stack-core'
import { text, json } from '@opensaas/stack-core/fields'
import type { Lists } from '@/.opensaas/lists'

export default config({
  db: {
    provider: 'postgresql',
  },
  lists: {
    Product: list<Lists.Product.TypeInfo>({
      fields: {
        name: text({
          validation: { isRequired: true },
        }),

        metadata: json({
          validation: { isRequired: false },
          ui: {
            placeholder: 'Enter product metadata as JSON...',
            rows: 8,
            formatted: true,
          },
        }),

        settings: json({
          validation: { isRequired: false },
          ui: {
            fieldType: 'jsonEditor',
            placeholder: 'Enter product settings as JSON...',
            rows: 12,
          },
        }),

        configuration: json({
          validation: { isRequired: true },
          ui: {
            fieldType: 'jsonEditor',
            placeholder: 'Enter product configuration (required)...',
          },
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
    }),

    Article: list<Lists.Article.TypeInfo>({
      fields: {
        title: text({
          validation: { isRequired: true },
        }),

        content: json({
          validation: { isRequired: false },
          ui: {
            fieldType: 'jsonEditor',
            placeholder: 'Enter article content structure...',
            rows: 15,
          },
        }),

        taxonomy: json({
          validation: { isRequired: false },
          ui: {
            fieldType: 'taxonomy',
          },
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
    }),
  },
})
