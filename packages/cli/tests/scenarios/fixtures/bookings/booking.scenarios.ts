import { defineScenarios } from '@opensaas/stack-core/scenarios'
import { BOOKING_STATES } from './opensaas.config.js'

export const changing = defineScenarios({
  name: 'Changing a booking',
  action: 'changes the note on the booking',
  people: [
    { value: 'holder', label: 'Its holder' },
    { value: 'other', label: 'Another member' },
    { value: 'nobody', label: 'Signed out' },
  ],
  facts: { state: BOOKING_STATES },
  factLabels: { state: 'Booking state' },
  outcomes: ['changed', 'refused'],
  rows: [
    { when: { person: 'holder', state: 'held' }, then: 'changed' },
    { when: { person: 'holder', state: 'confirmed' }, then: 'refused' },
    { when: { person: ['other', 'nobody'] }, then: 'refused' },
  ],
})
