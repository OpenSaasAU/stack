import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Loan: list({
      fields: { branch: text(), title: text() },
      access: {
        operation: {
          query: ({ session }) =>
            session?.desk === true ? { branch: { equals: session.branch } } : false,
          create: () => false,
        },
      },
    }),
  },
})
