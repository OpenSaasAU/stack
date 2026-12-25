import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/** A case whose code did not do what the table says. */
export interface ScenarioDisagreement {
  person: string
  /** The value of every fact in the case. */
  given: Record<string, string>
  expected: string
  actual: string
  /** The disagreement in the table's own labels. */
  sentence: string
}

/** What `runScenarios` writes to the folder `OPENSAAS_SCENARIO_RESULTS` names. */
export interface ScenarioResultFile {
  version: 1
  name: string
  fingerprint: string
  cases: number
  disagree: ScenarioDisagreement[]
}

export function resultFilePath(folder: string, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
  const unique = createHash('sha256').update(name).digest('hex').slice(0, 8)
  return path.join(folder, `${slug}-${unique}.json`)
}

export function clearResult(file: string): void {
  rmSync(file, { force: true })
}

export function writeResult(file: string, result: ScenarioResultFile): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`)
}
