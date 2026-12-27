import { describe, expect, test } from 'vitest'
import { defineScenarios } from './index.js'

const cancelling = {
  name: 'Cancelling a booking',
  action: 'cancels the booking',
  people: ['member', 'signed out'],
  facts: { starts: ['today', 'tomorrow'] },
  outcomes: ['cancelled', 'refused'],
} as const

describe('defineScenarios', () => {
  test('accepts a table whose rows cover every combination once', () => {
    const table = defineScenarios({
      ...cancelling,
      rows: [
        { when: { person: 'member', starts: 'tomorrow' }, then: 'cancelled' },
        { when: { person: 'member', starts: ['today'] }, then: 'refused' },
        { when: { person: 'signed out' }, then: 'refused' },
      ],
    })
    expect(table.people).toEqual([
      { value: 'member', label: 'member' },
      { value: 'signed out', label: 'signed out' },
    ])
    expect(table.rows).toEqual([
      { when: { person: ['member'], starts: ['tomorrow'] }, then: 'cancelled' },
      { when: { person: ['member'], starts: ['today'] }, then: 'refused' },
      { when: { person: ['signed out'] }, then: 'refused' },
    ])
  })

  test("takes a select field's own options, and keeps only their value and label", () => {
    const options = [
      { value: 'draft', label: 'Draft', ui: { variant: 'secondary' } },
      { value: 'live', label: 'Live', ui: { variant: 'success' } },
    ] as const
    const table = defineScenarios({
      name: 'Reading a post',
      action: 'reads the post',
      people: [{ value: 'visitor', label: 'Signed out' }],
      facts: { status: options },
      outcomes: ['read', 'hidden'],
      rows: [
        { when: { status: 'draft' }, then: 'hidden' },
        { when: { status: 'live' }, then: 'read' },
      ],
    })
    expect(table.facts).toEqual({
      status: [
        { value: 'draft', label: 'Draft' },
        { value: 'live', label: 'Live' },
      ],
    })
  })

  test('refuses a combination no row covers, naming the table and the combination', () => {
    expect(() =>
      defineScenarios({
        ...cancelling,
        rows: [
          { when: { person: 'member' }, then: 'cancelled' },
          { when: { person: 'signed out', starts: 'today' }, then: 'refused' },
        ],
      }),
    ).toThrow(
      'Scenario table "Cancelling a booking": no row covers person "signed out", starts "tomorrow"',
    )
  })

  test('refuses a combination two rows cover, naming both rows', () => {
    expect(() =>
      defineScenarios({
        ...cancelling,
        rows: [
          { when: { person: 'member' }, then: 'cancelled' },
          { when: { starts: 'today' }, then: 'refused' },
          { when: { person: 'signed out', starts: 'tomorrow' }, then: 'refused' },
        ],
      }),
    ).toThrow(
      'Scenario table "Cancelling a booking": rows 1 and 2 both cover person "member", starts "today"',
    )
  })

  test('names every combination at fault, up to ten', () => {
    const days = Array.from({ length: 12 }, (_, day) => `day ${day}`)
    const define = () =>
      defineScenarios({
        ...cancelling,
        people: ['member'],
        facts: { starts: days },
        rows: [],
      })
    expect(define).toThrow('no row covers person "member", starts "day 9"')
    expect(define).toThrow('and 2 more')
    expect(define).not.toThrow('starts "day 10"')
  })

  test.each([
    ['an empty name', { name: ' ' }, 'name must not be empty'],
    ['an empty action', { action: '' }, 'action must not be empty'],
    ['no people', { people: [] }, 'people must list at least one value'],
    ['no outcomes', { outcomes: [] }, 'outcomes must list at least one value'],
    ['a fact with no values', { facts: { starts: [] } }, 'starts must list at least one value'],
    ['an empty value', { people: ['member', ''] }, 'people holds an empty value'],
    [
      'an empty label',
      { people: [{ value: 'member', label: '' }] },
      'people holds an empty label for "member"',
    ],
    ['a repeated person', { people: ['member', 'member'] }, 'people repeats the value "member"'],
    [
      'a repeated label',
      { people: ['member', { value: 'admin', label: 'member' }] },
      'people repeats the label "member"',
    ],
    [
      'a repeated fact value',
      { facts: { starts: ['today', 'today'] } },
      'starts repeats the value "today"',
    ],
    [
      'a repeated outcome',
      { outcomes: ['refused', 'refused'] },
      'outcomes repeats the value "refused"',
    ],
    ['a fact called person', { facts: { person: ['today'] } }, 'a fact cannot be called person'],
    [
      'a row naming an unknown fact',
      { rows: [{ when: { day: 'today' }, then: 'refused' }] },
      'row 1 names "day", which is not a fact',
    ],
    [
      'a row with an unknown value',
      { rows: [{ when: { starts: 'tody' }, then: 'refused' }] },
      'row 1: starts has no value "tody"',
    ],
    [
      'a row with an unknown person',
      { rows: [{ when: { person: 'mamber' }, then: 'refused' }] },
      'row 1: person has no value "mamber"',
    ],
    [
      'a row repeating a value',
      { rows: [{ when: { starts: ['today', 'today'] }, then: 'refused' }] },
      'row 1: starts repeats the value "today"',
    ],
    [
      'a row with an empty list',
      { rows: [{ when: { starts: [] }, then: 'refused' }] },
      'row 1: starts must list at least one value',
    ],
    [
      'a row with an unknown outcome',
      { rows: [{ when: {}, then: 'refsued' }] },
      'row 1: "refsued" is not an outcome',
    ],
  ])('refuses %s', (_, change, message) => {
    const loose: {
      name: string
      action: string
      people: readonly (string | { value: string; label: string })[]
      facts: Record<string, readonly string[]>
      outcomes: readonly string[]
      rows: readonly { when: Record<string, string | readonly string[]>; then: string }[]
    } = { ...cancelling, rows: [{ when: {}, then: 'refused' }], ...change }
    expect(() => defineScenarios(loose)).toThrow(message)
  })

  test('refuses a row whose value is undefined, rather than reading it as any', () => {
    const missing: { day?: 'today' } = {}
    expect(() =>
      defineScenarios({
        ...cancelling,
        facts: { starts: ['today'] },
        rows: [{ when: { starts: missing.day }, then: 'refused' }],
      }),
    ).toThrow('row 1: starts is undefined; leave it out to mean any value')
  })

  test('takes 1,000 combinations and refuses more', () => {
    const values = (count: number) => Array.from({ length: count }, (_, index) => `v${index}`)
    const sized = (last: number) =>
      defineScenarios({
        name: 'Big',
        action: 'acts',
        people: values(10),
        facts: { a: values(10), b: values(last) },
        outcomes: ['yes'],
        rows: [{ when: {}, then: 'yes' }],
      })
    expect(sized(10).rows).toHaveLength(1)
    expect(() => sized(11)).toThrow('1100 combinations, over the limit of 1000')
  })
})

describe('the types of a table', () => {
  test('a misspelt person, fact, value or outcome does not compile', () => {
    const misspelt = [
      () =>
        defineScenarios({
          ...cancelling,
          // @ts-expect-error -- not one of the people
          rows: [{ when: { person: 'mamber' }, then: 'refused' }],
        }),
      () =>
        defineScenarios({
          ...cancelling,
          // @ts-expect-error -- not one of the facts
          rows: [{ when: { start: 'today' }, then: 'refused' }],
        }),
      () =>
        defineScenarios({
          ...cancelling,
          // @ts-expect-error -- not one of the values
          rows: [{ when: { starts: ['today', 'tomorow'] }, then: 'refused' }],
        }),
      () =>
        defineScenarios({
          ...cancelling,
          // @ts-expect-error -- not one of the outcomes
          rows: [{ when: {}, then: 'refsued' }],
        }),
    ]
    for (const define of misspelt) expect(define).toThrow('Scenario table')
  })

  const rows = [{ when: {}, then: 'cancelled' }] as const

  test('keeps the name a reader sees for a fact, and holds none for a fact left unnamed', () => {
    expect(defineScenarios({ ...cancelling, rows }).factLabels).toEqual({})
    const table = defineScenarios({ ...cancelling, factLabels: { starts: 'Start day' }, rows })
    expect(table.factLabels).toEqual({ starts: 'Start day' })
  })

  test('refuses a name for something that is not a fact, and an empty name', () => {
    const named = (factLabels: Record<string, string>) => () =>
      defineScenarios({ ...cancelling, factLabels, rows })
    expect(named({ ends: 'End day' })).toThrow(
      'Scenario table "Cancelling a booking": factLabels names "ends", which is not a fact',
    )
    expect(named({ starts: ' ' })).toThrow(
      'Scenario table "Cancelling a booking": factLabels holds an empty name for "starts"',
    )
  })
})
