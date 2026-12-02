import { config, list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Author: list({
      fields: {
        name: text({ validation: { isRequired: true } }),
        notes: relationship({ ref: 'Note.author', many: true }),
      },
    }),
    Note: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        author: relationship({ ref: 'Author.notes' }),
      },
    }),
  },
})
