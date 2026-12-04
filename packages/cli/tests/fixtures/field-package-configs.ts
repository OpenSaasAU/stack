import type { OpenSaasConfig } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { file, image } from '@opensaas/stack-storage/fields'
import { richText } from '@opensaas/stack-tiptap/fields'

export const fieldPackageConfig: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    Article: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        body: richText({ validation: { isRequired: true } }),
        teaser: richText(),
        hero: image({ storage: 'images' }),
        attachment: file({ storage: 'documents' }),
      },
    },
    Legacy: {
      fields: {
        title: text(),
        hero: image({ storage: 'images', db: { columns: 'keystone' } }),
        attachment: file({ storage: 'documents', db: { columns: 'keystone' } }),
        brochure: file({
          storage: 'documents',
          db: { columns: { mode: 'keystone', map: { url: 'brochure_href' } } },
        }),
      },
    },
  },
}
