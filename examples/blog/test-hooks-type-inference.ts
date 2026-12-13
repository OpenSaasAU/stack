import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import type { Lists } from './.opensaas/lists'

const testHooksTypeInference = list<Lists.Post.TypeInfo>({
  fields: {
    title: text(),
    content: text(),
  },
  hooks: {
    resolveInput: async ({ operation, resolvedData }) => {
      if (operation === 'create') {
        const _title: string | undefined = resolvedData.title
        const _content: string | null | undefined = resolvedData.content
      }

      if (operation === 'update') {
        const title = resolvedData.title
        if (title && typeof title === 'string') {
          console.log(title.length)
        }
      }

      return resolvedData
    },

    validateInput: async (args) => {
      if (args.operation === 'delete') return
      const { resolvedData, addValidationError } = args
      const title = resolvedData.title
      if (title && typeof title === 'string' && title.length < 3) {
        addValidationError('Title must be at least 3 characters')
      }
    },

    beforeOperation: async (args) => {
      if (args.operation === 'update' || args.operation === 'delete') {
        const _existingTitle: string = args.item.title
        const _existingContent: string | null = args.item.content
        const _id: string = args.item.id
        const _createdAt: string = args.item.createdAt
      }

      if (args.operation === 'create') {
        console.log('Creating new post')
      }
    },

    afterOperation: async (args) => {
      if (args.operation === 'create' || args.operation === 'update') {
        const _title: string = args.item.title
        const _content: string | null = args.item.content
        const _id: string = args.item.id

        console.log(`Operation ${args.operation} completed on post: ${args.item.title}`)
      } else if (args.operation === 'delete') {
        console.log(`Operation delete completed on post: ${args.originalItem.title}`)
      }
    },
  },
})

export { testHooksTypeInference }
