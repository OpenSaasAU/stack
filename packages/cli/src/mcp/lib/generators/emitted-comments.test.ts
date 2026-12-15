import { describe, expect, it } from 'vitest'
import { FeatureGenerator } from './feature-generator.js'
import type { Feature } from '../types.js'

function feature(id: string, category: Feature['category']): Feature {
  return { id, name: id, description: id, includes: [], questions: [], category }
}

const LINE_COMMENT = /(^|[^:'"`])\/\/(?!\s*\S+\.\S+\/)/m
const BLOCK_COMMENT = /\{?\/\*(?!\*)/

const cases: Array<{
  id: string
  category: Feature['category']
  answers: Record<string, string | boolean | string[]>
  followUp?: Record<string, string | boolean | string[]>
}> = [
  {
    id: 'authentication',
    category: 'authentication',
    answers: {
      'auth-methods': ['Email & Password', 'Google OAuth', 'GitHub OAuth'],
      'user-roles': true,
      'user-fields': ['Avatar', 'Bio', 'Phone', 'Location', 'Website'],
      'email-verification': true,
    },
    followUp: { 'user-roles_followup': 'admin, user' },
  },
  {
    id: 'blog',
    category: 'content',
    answers: {
      'content-editor': 'Rich text editor (Tiptap)',
      'post-status': true,
      taxonomy: ['Categories', 'Tags'],
      'post-fields': [
        'Featured image',
        'Excerpt/summary',
        'SEO metadata (title, description)',
        'Reading time estimate',
      ],
    },
  },
  {
    id: 'comments',
    category: 'content',
    answers: {
      'comment-targets': ['Post'],
      moderation: 'Require admin approval',
      'nested-replies': true,
    },
  },
  {
    id: 'file-upload',
    category: 'storage',
    answers: {
      'storage-provider': 'Cloudflare R2',
      'file-types': ['Images (jpg, png, webp)', 'Documents (pdf)'],
      'file-associations': ['User avatars', 'Post featured images', 'General attachments'],
    },
  },
  {
    id: 'semantic-search',
    category: 'search',
    answers: {
      'searchable-content': ['Posts'],
      'embedding-provider': 'OpenAI',
      'search-fields': ['Title', 'Content/body'],
    },
  },
]

describe('emitted feature code', () => {
  it.each(cases)('carries no comments in the $id config or files', (testCase) => {
    const implementation = new FeatureGenerator(
      feature(testCase.id, testCase.category),
      testCase.answers,
      testCase.followUp ?? {},
    ).generate()

    const code = [implementation.configUpdates, ...implementation.files.map((f) => f.content)]
    for (const emitted of code) {
      const withoutUrls = emitted.replace(/https?:\/\/\S+/g, '')
      expect(withoutUrls).not.toMatch(LINE_COMMENT)
      expect(withoutUrls).not.toMatch(BLOCK_COMMENT)
    }
  })
})
