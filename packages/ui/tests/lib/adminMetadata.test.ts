import { describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { adminMetadata } from '../../src/lib/adminMetadata.js'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  ui: { brand: { name: 'Acme Console' } },
  lists: {
    BlogPost: { fields: { title: text() } },
    Person: { fields: { name: text() }, ui: { plural: 'People' } },
    SiteSettings: { fields: { name: text() }, isSingleton: true },
  },
}

const titleOf = (params?: string[]) => adminMetadata({ config, params }).title.absolute

describe('adminMetadata', () => {
  it.each([
    [undefined, 'Dashboard - Acme Console'],
    [[], 'Dashboard - Acme Console'],
    [['blog-post'], 'Blog Posts - Acme Console'],
    [['blog-post', 'create'], 'New Blog Post - Acme Console'],
    [['blog-post', '42'], 'Edit Blog Post - Acme Console'],
    [['person'], 'People - Acme Console'],
    [['site-settings'], 'Site Settings - Acme Console'],
    [['no-such-list'], 'Not found - Acme Console'],
  ])('titles %j as %s', (params, title) => {
    expect(titleOf(params)).toBe(title)
  })

  it('falls back to the name the admin shows when the app sets no brand', () => {
    expect(adminMetadata({ config: { ...config, ui: undefined } }).title.absolute).toBe(
      'Dashboard - OpenSaas Admin',
    )
  })
})
