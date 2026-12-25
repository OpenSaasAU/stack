import { scenarioFingerprint } from './fingerprint.js'
import { clearResult, resultFilePath, writeResult, type ScenarioDisagreement } from './results.js'
import { SCENARIO_TABLE, casesOf, type Scenario, type ScenarioTable } from './table.js'

/**
 * Try every combination of a table on the app's real code, one at a time in a fixed order.
 * `run` sets up the case, does the action and returns the outcome it saw. Rejects listing every
 * case that disagrees. An error `run` throws rejects too, and never counts as an outcome.
 *
 * With `OPENSAAS_SCENARIO_RESULTS` set to a folder, also writes the result there for
 * `opensaas graph publish --scenario-results`.
 */
export async function runScenarios<S extends Scenario, O extends string>(
  table: ScenarioTable<S, O>,
  run: (scenario: S) => NoInfer<O> | Promise<NoInfer<O>>,
): Promise<void> {
  const folder = process.env.OPENSAAS_SCENARIO_RESULTS
  const file = folder ? resultFilePath(folder, table.name) : undefined
  if (file !== undefined) clearResult(file)

  const cases = casesOf(table)
  const disagree: ScenarioDisagreement[] = []
  for (const { scenario, labels, expected } of cases) {
    const words = Object.values(labels).join(', ')
    if (!table[SCENARIO_TABLE](scenario)) {
      throw new Error(`${table.name}: ${words} is not a case of the table`)
    }
    let actual: O
    try {
      actual = await run(scenario)
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause)
      throw new Error(`${table.name}: ${words} could not be run: ${reason}`, { cause })
    }
    if (!table.outcomes.includes(actual)) {
      throw new Error(
        `${table.name}: ${words} gave "${actual}", which is not an outcome of the table`,
      )
    }
    if (actual === expected) continue
    const { person, ...given } = scenario
    disagree.push({
      person,
      given,
      expected,
      actual,
      sentence: `${words}: expected ${expected}, but it was ${actual}.`,
    })
  }

  if (file !== undefined) {
    writeResult(file, {
      version: 1,
      name: table.name,
      fingerprint: scenarioFingerprint(table),
      cases: cases.length,
      disagree,
    })
  }
  if (disagree.length > 0) {
    throw new Error(
      [
        `${table.name}: ${disagree.length} of ${cases.length} cases disagree`,
        ...disagree.map(({ sentence }) => `- ${sentence}`),
      ].join('\n'),
    )
  }
}
