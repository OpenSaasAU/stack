import { virtual } from '@opensaas/stack-core/fields'
import { list } from '@opensaas/stack-core'
import type { Lists } from '@/.opensaas/lists'

const testList = list<Lists.User.TypeInfo>({
  fields: {
    displayName: virtual({
      type: 'string',
      needs: ['name', 'email'],
      hooks: {
        resolveOutput: ({ item }) => {
          const name = item.name
          const email = item.email

          return `${name || 'Unknown'} (${email || 'no-email'})`
        },
      },
    }),
  },
})

export { testList }
