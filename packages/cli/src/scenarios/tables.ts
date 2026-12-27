import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { glob } from 'glob'
import { createJiti } from 'jiti'
import {
  factLabelsOf,
  isScenarioTable,
  scenarioFingerprint,
  type ScenarioDisagreement,
  type ScenarioRow,
  type ScenarioTable,
  type ScenarioValue,
} from '@opensaas/stack-core/scenarios'
import { resolveTsconfigAlias } from '../generator/tsconfig-alias.js'
import { isRecord } from '../graph/access-report.js'

/** A scenario table as a store reads it, without its result. */
export interface ScenarioTableRecord {
  name: string
  action: string
  people: readonly ScenarioValue[]
  facts: Readonly<Record<string, readonly ScenarioValue[]>>
  /** The name a reader sees for a fact, for each fact given one. */
  factLabels: Readonly<Record<string, string>>
  outcomes: readonly string[]
  rows: readonly ScenarioRow[]
  fingerprint: string
}

/** How a table's cases went on the app's real code. */
export interface ScenarioTableResult {
  cases: number
  disagree: ScenarioDisagreement[]
}

/** Every scenario table of an app. `result` is null when the table did not run as it now stands. */
export interface ScenarioReport {
  version: 1
  tables: (ScenarioTableRecord & { result: ScenarioTableResult | null })[]
}

function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

async function matchFiles(cwd: string, patterns: readonly string[]): Promise<string[]> {
  const found = await Promise.all(
    patterns.map((pattern) =>
      existsSync(path.resolve(cwd, pattern))
        ? [path.relative(cwd, path.resolve(cwd, pattern)).split(path.sep).join('/')]
        : glob(pattern, { cwd, ignore: '**/node_modules/**', nodir: true, posix: true }),
    ),
  )
  return [...new Set(found.flat())].sort(byCodeUnit)
}

function record(table: ScenarioTable): ScenarioTableRecord {
  const { name, action, people, facts, outcomes, rows } = table
  return {
    name,
    action,
    people,
    facts,
    factLabels: factLabelsOf(table),
    outcomes,
    rows,
    fingerprint: scenarioFingerprint(table),
  }
}

/**
 * Every scenario table the files matching `patterns` export, sorted by name. Loads the files and
 * runs no case. Throws when a file exports no table or two tables share a name.
 */
export async function loadScenarioTables(
  cwd: string,
  patterns: readonly string[],
): Promise<ScenarioTableRecord[]> {
  const jiti = createJiti(path.join(cwd, 'scenarios.js'), {
    alias: resolveTsconfigAlias(cwd).alias,
  })
  const seen = new Set<ScenarioTable>()
  const files = new Map<string, string>()
  for (const file of await matchFiles(cwd, patterns)) {
    let loaded: unknown
    try {
      loaded = await jiti.import(path.resolve(cwd, file))
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause)
      throw new Error(`${file}: ${reason}`, { cause })
    }
    const tables = (isRecord(loaded) ? Object.values(loaded) : []).filter(isScenarioTable)
    if (tables.length === 0) throw new Error(`${file} exports no scenario table`)
    for (const table of tables) {
      if (seen.has(table)) continue
      seen.add(table)
      const other = files.get(table.name)
      if (other !== undefined) {
        throw new Error(`Two scenario tables are named "${table.name}": ${other} and ${file}`)
      }
      files.set(table.name, file)
    }
  }
  return [...seen].map(record).sort((a, b) => byCodeUnit(a.name, b.name))
}

function isDisagreement(value: unknown): value is ScenarioDisagreement {
  return (
    isRecord(value) &&
    isRecord(value.given) &&
    [value.person, value.expected, value.actual, value.sentence].every(
      (text) => typeof text === 'string',
    ) &&
    Object.values(value.given).every((text) => typeof text === 'string')
  )
}

interface StoredResult extends ScenarioTableResult {
  fingerprint: string
}

function readResult(file: string): { name: string; stored: StoredResult } {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf-8'))
  } catch {
    parsed = null
  }
  if (
    !isRecord(parsed) ||
    parsed.version !== 1 ||
    typeof parsed.name !== 'string' ||
    typeof parsed.fingerprint !== 'string' ||
    typeof parsed.cases !== 'number' ||
    !Array.isArray(parsed.disagree) ||
    !parsed.disagree.every(isDisagreement)
  ) {
    throw new Error(`${file} is not a file \`runScenarios\` wrote`)
  }
  const { name, fingerprint, cases, disagree } = parsed
  return { name, stored: { fingerprint, cases, disagree } }
}

function readResults(folder: string | undefined): Map<string, StoredResult> {
  if (folder === undefined || !existsSync(folder)) return new Map()
  return new Map(
    readdirSync(folder)
      .filter((file) => file.endsWith('.json'))
      .map((file) => {
        const { name, stored } = readResult(path.join(folder, file))
        return [name, stored]
      }),
  )
}

/**
 * Join tables to the results `runScenarios` wrote in `folder`. A table whose result is missing,
 * or was for another fingerprint, gets a null result and a line in `notRun` saying why.
 */
export function reportScenarios(
  tables: readonly ScenarioTableRecord[],
  folder: string | undefined,
): { report: ScenarioReport; notRun: string[] } {
  const results = readResults(folder)
  const notRun: string[] = []
  const reported = tables.map((table) => {
    const stored = results.get(table.name)
    if (stored?.fingerprint === table.fingerprint) {
      return { ...table, result: { cases: stored.cases, disagree: stored.disagree } }
    }
    const reason = stored ? 'its result is for another version of the table' : 'no result'
    notRun.push(`${table.name}: ${reason}, so it is sent as not run`)
    return { ...table, result: null }
  })
  return { report: { version: 1, tables: reported }, notRun }
}
