import { describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { foreignKeyNamesOf, isSingletonList, listMembersOf } from '../../src/lib/listMembers.js'

const valid: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    User: { fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) } },
    Post: { fields: { title: text(), author: relationship({ ref: 'User.posts' }) } },
    Settings: { fields: { siteName: text() }, isSingleton: true },
  },
}

const refused: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Post: { fields: { title: text(), author: relationship({ ref: 'Missing.posts' }) } },
    Settings: { fields: { siteName: text() }, isSingleton: true },
  },
}

describe('the admin’s List member reads', () => {
  it('reads foreign-key names and singleton status from the resolver', () => {
    expect(foreignKeyNamesOf(valid, 'Post', 'author')).toEqual(['authorId'])
    expect(foreignKeyNamesOf(valid, 'User', 'posts')).toEqual([])
    expect(isSingletonList(valid, 'Settings')).toBe(true)
    expect(isSingletonList(valid, 'Post')).toBe(false)
    expect(isSingletonList(valid, 'Nowhere')).toBe(false)
  })

  it('never throws for a config generate would refuse', () => {
    expect(listMembersOf(refused, 'Post')).toBeUndefined()
    expect(foreignKeyNamesOf(refused, 'Post', 'author')).toBeUndefined()
    expect(isSingletonList(refused, 'Settings')).toBe(true)
    expect(isSingletonList(refused, 'Post')).toBe(false)
  })
})
