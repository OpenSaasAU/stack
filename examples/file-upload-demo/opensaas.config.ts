import { config, list } from '@opensaas/stack-core'
import { text, relationship } from '@opensaas/stack-core/fields'
import { localStorage } from '@opensaas/stack-storage'
import { file, image } from '@opensaas/stack-storage/fields'
import type { Lists } from '@/.opensaas/lists'

export default config({
  db: {
    provider: 'postgresql',
  },

  storage: {
    documents: localStorage({
      uploadDir: './public/uploads/documents',
      serveUrl: '/uploads/documents',
    }),

    avatars: localStorage({
      uploadDir: './public/uploads/avatars',
      serveUrl: '/uploads/avatars',
    }),
  },

  lists: {
    User: list<Lists.User.TypeInfo>({
      fields: {
        name: text({ validation: { isRequired: true } }),
        email: text({ validation: { isRequired: true } }),

        avatar: image({
          storage: 'avatars',
          transformations: {
            thumbnail: { width: 100, height: 100, fit: 'cover', format: 'webp' },
            profile: { width: 400, height: 400, fit: 'cover', format: 'webp' },
          },
          validation: {
            maxFileSize: 5 * 1024 * 1024,
            acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          },
          ui: {
            label: 'Profile Picture',
            helpText: 'Upload a profile picture (max 5MB, JPG/PNG/WebP)',
          },
        }),

        posts: relationship({ ref: 'Post.author', many: true }),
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

    Post: list<Lists.Post.TypeInfo>({
      fields: {
        title: text({ validation: { isRequired: true } }),
        content: text({ ui: { placeholder: 'Write your post content...' } }),

        coverImage: image({
          storage: 'avatars',
          transformations: {
            thumbnail: { width: 300, height: 200, fit: 'cover', format: 'webp' },
            large: { width: 1200, height: 800, fit: 'cover', format: 'jpeg', quality: 90 },
          },
          validation: {
            maxFileSize: 10 * 1024 * 1024,
            acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          },
          ui: {
            label: 'Cover Image',
            helpText: 'Upload a cover image for your post (max 10MB)',
          },
        }),

        attachment: file({
          storage: 'documents',
          validation: {
            maxFileSize: 10 * 1024 * 1024,
            acceptedMimeTypes: [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ],
          },
          ui: {
            label: 'Attachment',
            helpText: 'Upload a document (PDF or Word, max 10MB)',
          },
        }),

        author: relationship({ ref: 'User.posts' }),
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
