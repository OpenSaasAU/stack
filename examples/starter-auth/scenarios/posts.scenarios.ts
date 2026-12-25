import { defineScenarios } from '@opensaas/stack-core/scenarios'

const people = [
  { value: 'author', label: 'Its author' },
  { value: 'member', label: 'Another member' },
  { value: 'visitor', label: 'Signed out' },
] as const

export const readingAPost = defineScenarios({
  name: 'Reading a post',
  action: 'opens the post',
  people,
  facts: {
    status: [
      { value: 'draft', label: 'Draft' },
      { value: 'published', label: 'Published' },
    ],
  },
  outcomes: ['shown', 'hidden'],
  rows: [
    { when: { status: 'published' }, then: 'shown' },
    { when: { status: 'draft', person: 'author' }, then: 'shown' },
    { when: { status: 'draft', person: ['member', 'visitor'] }, then: 'hidden' },
  ],
})

export const renamingAPost = defineScenarios({
  name: 'Renaming a post',
  action: 'saves a new title',
  people,
  facts: {
    title: [
      { value: 'ordinary', label: 'An ordinary title' },
      { value: 'spam', label: 'A title holding the word "spam"' },
    ],
  },
  outcomes: ['saved', 'refused'],
  rows: [
    { when: { person: 'author', title: 'ordinary' }, then: 'saved' },
    { when: { person: 'author', title: 'spam' }, then: 'refused' },
    { when: { person: ['member', 'visitor'] }, then: 'refused' },
  ],
})
