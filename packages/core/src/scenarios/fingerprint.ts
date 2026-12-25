import { createHash } from 'node:crypto'
import { casesOf, type ScenarioTable } from './table.js'

/**
 * A hash of what a table says: its name, its action and the outcome of every combination,
 * labels included. Regrouping or reordering rows keeps it, so equal fingerprints mean the
 * same scenarios were agreed to.
 */
export function scenarioFingerprint(table: ScenarioTable): string {
  const cases = casesOf(table)
    .map(({ scenario, labels, expected }) => {
      const facts = Object.keys(scenario)
        .sort()
        .map((fact) => [fact, scenario[fact], labels[fact]])
      return JSON.stringify([facts, expected])
    })
    .sort()
  const bytes = `[${JSON.stringify(table.name)},${JSON.stringify(table.action)},[${cases.join(',')}]]`
  return createHash('sha256').update(bytes).digest('hex')
}
