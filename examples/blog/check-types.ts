import { list } from '@opensaas/stack-core'
import { virtual } from '@opensaas/stack-core/fields'
import type { Lists } from './.opensaas/lists'

const testUser = list<Lists.User.TypeInfo>({
  fields: {
    displayName: virtual({
      type: 'string',
      needs: ['name', 'email'],
      hooks: {
        resolveOutput: ({ item }) => {
          const _name: string = item.name
          const _email: string = item.email

          return `${item.name} (${item.email})`
        },
      },
    }),
  },
})

export { testUser }
