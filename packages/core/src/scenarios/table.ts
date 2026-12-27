const PERSON = 'person'
const MAX_CASES = 1000
const MAX_LISTED = 10

export const SCENARIO_TABLE: unique symbol = Symbol.for('opensaas.scenario-table.v1')

/** A person, or a value of a fact. Pass `{ value, label }` when a reader should see other words than the code uses. */
export type ScenarioChoice<V extends string = string> =
  V | { readonly value: V; readonly label: string }

/** A {@link ScenarioChoice} as a table holds it: a plain string is its own label. */
export interface ScenarioValue {
  readonly value: string
  readonly label: string
}

/** One combination: who acts, under `person`, and the value of every fact. */
export type Scenario = Readonly<Record<string, string>>

/** Some combinations and the outcome each must have. A fact left out of `when` means any value. */
export interface ScenarioRow {
  readonly when: Readonly<Record<string, readonly string[]>>
  readonly then: string
}

/** A checked table. Every combination of its people and facts matches exactly one row. */
export interface ScenarioTable<S extends Scenario = Scenario, O extends string = string> {
  readonly name: string
  readonly action: string
  readonly people: readonly ScenarioValue[]
  readonly facts: Readonly<Record<string, readonly ScenarioValue[]>>
  /** The name a reader sees for a fact, for each fact given one. */
  readonly factLabels: Readonly<Record<string, string>>
  readonly outcomes: readonly O[]
  readonly rows: readonly ScenarioRow[]
  /** Marks a table {@link defineScenarios} made. */
  readonly [SCENARIO_TABLE]: (scenario: Scenario) => scenario is S
}

/** The person and facts of a case, typed by the table's own values. */
export type ScenarioOf<P extends string, F extends Record<string, string>> = {
  readonly [K in 'person' | keyof F]: K extends 'person' ? P : F[K]
}

type OneOrMore<V extends string> = V | readonly V[]

/** What {@link defineScenarios} takes. */
export interface ScenarioDefinition<
  P extends string,
  F extends Record<string, string>,
  O extends string,
> {
  /** Names the table to people and to a store, so it is unique in an app. */
  name: string
  /** What the person does, such as `cancels the booking`. */
  action: string
  people: readonly ScenarioChoice<P>[]
  /** Everything the outcome depends on besides the person, each with every value it can have. A `select` field's own `options` fit. */
  facts: { readonly [K in keyof F]: readonly ScenarioChoice<F[K]>[] }
  /** The name a reader sees for a fact when its key reads badly, such as `{ movedTo: 'New stage' }`. Part of the fingerprint. */
  factLabels?: { readonly [K in keyof NoInfer<F>]?: string }
  outcomes: readonly O[]
  rows: readonly {
    readonly when: { readonly person?: OneOrMore<NoInfer<P>> } & {
      readonly [K in keyof NoInfer<F>]?: OneOrMore<NoInfer<F>[K]>
    }
    readonly then: NoInfer<O>
  }[]
}

export interface ScenarioCase {
  readonly scenario: Scenario
  readonly labels: Scenario
  readonly expected: string
}

type Dimension = readonly [name: string, values: readonly ScenarioValue[]]

function dimensionsOf(
  people: readonly ScenarioValue[],
  facts: ScenarioTable['facts'],
): readonly Dimension[] {
  return [[PERSON, people], ...Object.entries(facts)]
}

function firstRepeated(values: readonly string[]): string | undefined {
  return values.find((value, index) => values.indexOf(value) !== index)
}

function readValues(
  field: string,
  choices: readonly ScenarioChoice[],
  refuse: (problem: string) => never,
): ScenarioValue[] {
  if (choices.length === 0) refuse(`${field} must list at least one value`)
  const values = choices.map((choice) =>
    typeof choice === 'string'
      ? { value: choice, label: choice }
      : { value: choice.value, label: choice.label },
  )
  for (const { value, label } of values) {
    if (value.trim() === '') refuse(`${field} holds an empty value`)
    if (label.trim() === '') refuse(`${field} holds an empty label for "${value}"`)
  }
  const value = firstRepeated(values.map((entry) => entry.value))
  if (value !== undefined) refuse(`${field} repeats the value "${value}"`)
  const label = firstRepeated(values.map((entry) => entry.label))
  if (label !== undefined) refuse(`${field} repeats the label "${label}"`)
  return values
}

function readRow(
  row: { readonly when: Readonly<Record<string, unknown>>; readonly then: string },
  at: string,
  dimensions: readonly Dimension[],
  outcomes: readonly string[],
  refuse: (problem: string) => never,
): ScenarioRow {
  const known = new Map(dimensions)
  const when = Object.entries(row.when).map(([name, given]): [string, string[]] => {
    const values = known.get(name)
    if (values === undefined) return refuse(`${at} names "${name}", which is not a fact`)
    if (given === undefined) {
      return refuse(`${at}: ${name} is undefined; leave it out to mean any value`)
    }
    const listed: unknown[] = Array.isArray(given) ? given : [given]
    if (listed.length === 0) return refuse(`${at}: ${name} must list at least one value`)
    const chosen = listed.map(
      (entry) =>
        values.find(({ value }) => value === entry)?.value ??
        refuse(`${at}: ${name} has no value "${String(entry)}"`),
    )
    const repeated = firstRepeated(chosen)
    if (repeated !== undefined) return refuse(`${at}: ${name} repeats the value "${repeated}"`)
    return [name, chosen]
  })
  if (!outcomes.includes(row.then)) return refuse(`${at}: "${row.then}" is not an outcome`)
  return { when: Object.fromEntries(when), then: row.then }
}

function combinations(dimensions: readonly Dimension[]): readonly ScenarioValue[][] {
  return dimensions.reduce<ScenarioValue[][]>(
    (partial, [, values]) => partial.flatMap((chosen) => values.map((value) => [...chosen, value])),
    [[]],
  )
}

function matches(row: ScenarioRow, scenario: Scenario): boolean {
  return Object.entries(row.when).every(([name, values]) => values.includes(scenario[name]))
}

function named(dimensions: readonly Dimension[], pick: (index: number) => string): Scenario {
  return Object.fromEntries(dimensions.map(([name], index) => [name, pick(index)]))
}

function describeScenario(scenario: Scenario): string {
  return Object.entries(scenario)
    .map(([name, value]) => `${name} "${value}"`)
    .join(', ')
}

function matchRows(
  dimensions: readonly Dimension[],
  rows: readonly ScenarioRow[],
): { cases: ScenarioCase[]; problems: string[] } {
  const cases: ScenarioCase[] = []
  const problems: string[] = []
  for (const chosen of combinations(dimensions)) {
    const scenario = named(dimensions, (index) => chosen[index].value)
    const covering = rows.flatMap((row, index) => (matches(row, scenario) ? [index] : []))
    if (covering.length === 1) {
      const labels = named(dimensions, (index) => chosen[index].label)
      cases.push({ scenario, labels, expected: rows[covering[0]].then })
    } else if (covering.length === 0) {
      problems.push(`no row covers ${describeScenario(scenario)}`)
    } else {
      const numbers = covering.map((index) => index + 1)
      const listed = `${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}`
      const all = covering.length === 2 ? 'both' : 'all'
      problems.push(`rows ${listed} ${all} cover ${describeScenario(scenario)}`)
    }
  }
  return { cases, problems }
}

/** Every combination of a table in a fixed order: people first, then facts as declared. */
export function casesOf(table: ScenarioTable): ScenarioCase[] {
  return matchRows(dimensionsOf(table.people, table.facts), table.rows).cases
}

/**
 * Check a scenario table: who acts, the facts that matter, and the outcome of every combination.
 * Throws naming the table and what is wrong when a combination matches no row or several, or a
 * value is empty, repeated or unknown.
 */
export function defineScenarios<
  const P extends string,
  const F extends Record<string, string>,
  const O extends string,
>(definition: ScenarioDefinition<P, F, O>): ScenarioTable<ScenarioOf<P, F>, O> {
  const { name, action, outcomes } = definition
  const refuse = (problem: string): never => {
    throw new Error(`Scenario table "${name}": ${problem}`)
  }
  if (name.trim() === '') refuse('name must not be empty')
  if (action.trim() === '') refuse('action must not be empty')
  if (Object.hasOwn(definition.facts, PERSON)) refuse(`a fact cannot be called ${PERSON}`)

  const people = readValues('people', definition.people, refuse)
  const facts = Object.fromEntries(
    Object.entries<readonly ScenarioChoice[]>(definition.facts).map(([fact, choices]) => [
      fact,
      readValues(fact, choices, refuse),
    ]),
  )
  const factLabels = Object.fromEntries(
    Object.entries<string | undefined>(definition.factLabels ?? {}).flatMap(([fact, label]) => {
      if (!Object.hasOwn(facts, fact)) refuse(`factLabels names "${fact}", which is not a fact`)
      if (label === undefined) return []
      if (label.trim() === '') refuse(`factLabels holds an empty name for "${fact}"`)
      return [[fact, label]]
    }),
  )
  readValues('outcomes', outcomes, refuse)
  const dimensions = dimensionsOf(people, facts)
  const count = dimensions.reduce((product, [, values]) => product * values.length, 1)
  if (count > MAX_CASES) refuse(`${count} combinations, over the limit of ${MAX_CASES}`)

  const rows = definition.rows.map((row, index) =>
    readRow(row, `row ${index + 1}`, dimensions, outcomes, refuse),
  )
  const { problems } = matchRows(dimensions, rows)
  if (problems.length > 0) {
    const more = problems.length - MAX_LISTED
    refuse([...problems.slice(0, MAX_LISTED), ...(more > 0 ? [`and ${more} more`] : [])].join('\n'))
  }

  const covers = (scenario: Scenario): scenario is ScenarioOf<P, F> =>
    dimensions.every(([fact, values]) => values.some(({ value }) => value === scenario[fact]))
  return { name, action, people, facts, factLabels, outcomes, rows, [SCENARIO_TABLE]: covers }
}

/** Whether a value is a table {@link defineScenarios} made, by this copy of the package or another. */
export function isScenarioTable(value: unknown): value is ScenarioTable {
  return typeof value === 'object' && value !== null && SCENARIO_TABLE in value
}

export function factLabelsOf(table: ScenarioTable): Readonly<Record<string, string>> {
  return table.factLabels ?? {}
}
