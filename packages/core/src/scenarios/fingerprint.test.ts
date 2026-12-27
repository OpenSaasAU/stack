import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { defineScenarios, isScenarioTable, scenarioFingerprint } from './index.js'

const base = {
  name: 'Cancelling a booking',
  action: 'cancels the booking',
  people: [{ value: 'member', label: 'Member' }, 'visitor'],
  facts: { starts: ['today', 'tomorrow'], paid: ['yes'] },
  outcomes: ['cancelled', 'refused'],
  rows: [
    { when: { person: 'member', starts: 'tomorrow' }, then: 'cancelled' },
    { when: { person: 'member', starts: 'today' }, then: 'refused' },
    { when: { person: 'visitor' }, then: 'refused' },
  ],
} as const

const original = scenarioFingerprint(defineScenarios(base))

describe('scenarioFingerprint', () => {
  test('is the SHA-256 of the name, the action and every sorted case with its labels', () => {
    const agreedBytes =
      '["Cancelling a booking","cancels the booking",[' +
      '[[["paid","yes","yes"],["person","member","Member"],["starts","today","today"]],"refused"],' +
      '[[["paid","yes","yes"],["person","member","Member"],["starts","tomorrow","tomorrow"]],"cancelled"],' +
      '[[["paid","yes","yes"],["person","visitor","visitor"],["starts","today","today"]],"refused"],' +
      '[[["paid","yes","yes"],["person","visitor","visitor"],["starts","tomorrow","tomorrow"]],"refused"]]]'
    expect(original).toBe(createHash('sha256').update(agreedBytes).digest('hex'))
  })

  test('is the same when rows are regrouped or reordered, and people, facts and values are reordered', () => {
    const regrouped = defineScenarios({
      ...base,
      people: ['visitor', { value: 'member', label: 'Member' }],
      facts: { paid: ['yes'], starts: ['tomorrow', 'today'] },
      rows: [
        { when: { starts: 'today' }, then: 'refused' },
        { when: { person: 'visitor', starts: 'tomorrow' }, then: 'refused' },
        { when: { person: 'member', starts: 'tomorrow' }, then: 'cancelled' },
      ],
    })
    expect(scenarioFingerprint(regrouped)).toBe(original)
  })

  test('changes with an outcome', () => {
    const changed = defineScenarios({
      ...base,
      rows: [
        { when: { person: 'member' }, then: 'cancelled' },
        { when: { person: 'visitor' }, then: 'refused' },
      ],
    })
    expect(scenarioFingerprint(changed)).not.toBe(original)
  })

  test.each([
    ['the name', { name: 'Cancelling' }],
    ['the action', { action: 'deletes the booking' }],
    ['a label', { people: [{ value: 'member', label: 'Staff' }, 'visitor'] }],
    ['an added value', { facts: { ...base.facts, paid: ['yes', 'no'] } }],
  ] as const)('changes with %s', (_, change) => {
    expect(scenarioFingerprint(defineScenarios({ ...base, ...change }))).not.toBe(original)
  })

  test('is the same for a table that names no fact, and changes with the name of a fact', () => {
    expect(scenarioFingerprint(defineScenarios({ ...base, factLabels: {} }))).toBe(original)
    const named = scenarioFingerprint(
      defineScenarios({ ...base, factLabels: { starts: 'Start day' } }),
    )
    const renamed = scenarioFingerprint(defineScenarios({ ...base, factLabels: { starts: 'Day' } }))
    expect(named).not.toBe(original)
    expect(renamed).not.toBe(named)
  })

  test('is the same whatever order the names of facts are given in', () => {
    const one = defineScenarios({ ...base, factLabels: { starts: 'Start day', paid: 'Deposit' } })
    const other = defineScenarios({ ...base, factLabels: { paid: 'Deposit', starts: 'Start day' } })
    expect(scenarioFingerprint(one)).toBe(scenarioFingerprint(other))
  })

  test('for a table that names facts, appends each fact and its name, sorted by fact', () => {
    const named = defineScenarios({ ...base, factLabels: { starts: 'Start day', paid: 'Deposit' } })
    const agreedBytes =
      '["Cancelling a booking","cancels the booking",[' +
      '[[["paid","yes","yes"],["person","member","Member"],["starts","today","today"]],"refused"],' +
      '[[["paid","yes","yes"],["person","member","Member"],["starts","tomorrow","tomorrow"]],"cancelled"],' +
      '[[["paid","yes","yes"],["person","visitor","visitor"],["starts","today","today"]],"refused"],' +
      '[[["paid","yes","yes"],["person","visitor","visitor"],["starts","tomorrow","tomorrow"]],"refused"]],' +
      '[["paid","Deposit"],["starts","Start day"]]]'
    expect(scenarioFingerprint(named)).toBe(createHash('sha256').update(agreedBytes).digest('hex'))
  })

  test('reads a table from a copy of core that had no names for facts as naming none', () => {
    const { factLabels, ...withoutNames } = defineScenarios(base)
    const older: unknown = withoutNames
    expect(factLabels).toEqual({})
    if (!isScenarioTable(older)) throw new Error('not a scenario table')
    expect(scenarioFingerprint(older)).toBe(original)
  })
})
