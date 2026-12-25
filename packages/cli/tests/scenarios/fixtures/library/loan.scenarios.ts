import { defineScenarios } from '@opensaas/stack-core/scenarios'

export const reading = defineScenarios({
  name: 'Seeing a loan',
  action: 'opens the loan',
  people: ['desk', 'reader'],
  facts: { branch: ['theirs', 'another'] },
  outcomes: ['seen', 'hidden'],
  rows: [
    { when: { person: 'desk' }, then: 'seen' },
    { when: { person: 'reader' }, then: 'hidden' },
  ],
})
