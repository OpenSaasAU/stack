import { readFileSync } from 'node:fs'

/** How a rule is held to: by a graph pattern, a lint rule or test, nothing yet, or not by code. */
export type RuleClass = 'pattern' | 'lint-test' | 'uncovered' | 'not code'

/**
 * One check named in a rules file: an ESLint rule id, or a repository-relative test or script.
 * An ESLint check with `appliesTo: 'exempted'` is an allow-list ("only these files may"): the
 * rule applies to the linted files the config exempts from the id, less any matching `exceptFiles`.
 */
export type RuleCheck =
  { eslint: string; appliesTo?: 'exempted'; exceptFiles?: string[] } | { file: string }

/** One entry of the rules file `opensaas graph publish --rules` reads. */
export interface RulesFileEntry {
  adr: string
  rule: string
  class: RuleClass
  checks: RuleCheck[]
}

const RULE_CLASSES: readonly RuleClass[] = ['pattern', 'lint-test', 'uncovered', 'not code']
const ENTRY_KEYS: ReadonlySet<string> = new Set(['adr', 'rule', 'class', 'checks'])
const CHECK_KEYS: ReadonlySet<string> = new Set(['eslint', 'file', 'appliesTo', 'exceptFiles'])

class EntryError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRuleClass(value: unknown): value is RuleClass {
  return RULE_CLASSES.some((ruleClass) => ruleClass === value)
}

function nonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value === '') {
    throw new EntryError(`${field} must be a non-empty string`)
  }
  return value
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  known: ReadonlySet<string>,
  prefix: string,
): void {
  const unknown = Object.keys(value).find((key) => !known.has(key))
  if (unknown !== undefined) throw new EntryError(`${prefix}${unknown} is not a known field`)
}

function parseEslintCheck(value: Record<string, unknown>, field: string): RuleCheck {
  const eslint = nonEmptyString(value.eslint, `${field}.eslint`)
  if (value.appliesTo === undefined) {
    if (value.exceptFiles !== undefined) {
      throw new EntryError(`${field}.exceptFiles needs appliesTo: "exempted"`)
    }
    return { eslint }
  }
  if (value.appliesTo !== 'exempted') {
    throw new EntryError(`${field}.appliesTo must be "exempted"`)
  }
  if (value.exceptFiles === undefined) return { eslint, appliesTo: 'exempted' }
  const exceptFiles = value.exceptFiles
  if (
    !Array.isArray(exceptFiles) ||
    !exceptFiles.every((glob): glob is string => typeof glob === 'string' && glob !== '')
  ) {
    throw new EntryError(`${field}.exceptFiles must be an array of non-empty glob strings`)
  }
  return { eslint, appliesTo: 'exempted', exceptFiles }
}

function parseCheck(value: unknown, index: number): RuleCheck {
  const field = `checks[${index}]`
  if (!isRecord(value)) {
    throw new EntryError(`${field} must be an object with exactly one of eslint or file`)
  }
  rejectUnknownKeys(value, CHECK_KEYS, `${field}.`)
  if ('eslint' in value === 'file' in value) {
    throw new EntryError(`${field} must have exactly one of eslint or file`)
  }
  if ('eslint' in value) return parseEslintCheck(value, field)
  if ('appliesTo' in value || 'exceptFiles' in value) {
    throw new EntryError(`${field} sets appliesTo or exceptFiles, which only an eslint check takes`)
  }
  const file = nonEmptyString(value.file, `${field}.file`)
  if (file.startsWith('/')) {
    throw new EntryError(`${field}.file must be repository-relative, not start with /`)
  }
  return { file }
}

function parseEntry(value: unknown): RulesFileEntry {
  if (!isRecord(value)) throw new EntryError('entry must be an object')
  rejectUnknownKeys(value, ENTRY_KEYS, '')
  const adr = nonEmptyString(value.adr, 'adr')
  const rule = nonEmptyString(value.rule, 'rule')
  if (!isRuleClass(value.class)) {
    throw new EntryError(`class must be one of ${RULE_CLASSES.join(', ')}`)
  }
  if (!Array.isArray(value.checks)) throw new EntryError('checks must be an array')
  return {
    adr,
    rule,
    class: value.class,
    checks: value.checks.map((check: unknown, index) => parseCheck(check, index)),
  }
}

function entryLabel(file: string, value: unknown, index: number): string {
  const adr =
    isRecord(value) && typeof value.adr === 'string' && value.adr !== '' ? ` (${value.adr})` : ''
  return `${file} entry ${index}${adr}`
}

/**
 * Read and validate a rules file: a JSON array of `{ adr, rule, class, checks }`.
 * Throws naming the file when it cannot be read or is not a JSON array, and naming
 * the entry's index, its `adr` when it has one, and the field when an entry is malformed.
 */
export function readRulesFile(file: string): RulesFileEntry[] {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new Error(`${file} could not be read`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`${file} is not valid JSON`)
  }
  return parseRulesEntries(parsed, file)
}

/**
 * Validate parsed rules-file JSON: an array of `{ adr, rule, class, checks }`. Throws naming
 * `label`, and the entry's index, its `adr` when it has one, and the field when an entry is malformed.
 */
export function parseRulesEntries(parsed: unknown, label: string): RulesFileEntry[] {
  if (!Array.isArray(parsed)) throw new Error(`${label} must be a JSON array of rules`)
  return parsed.map((value: unknown, index) => {
    try {
      return parseEntry(value)
    } catch (cause) {
      if (cause instanceof EntryError) {
        throw new Error(`${entryLabel(label, value, index)}: ${cause.message}`)
      }
      throw cause
    }
  })
}

/** A rule's checks written out as `eslint:<id>` (`eslint:<id> exempted` for an allow-list check) and `file:<path>`, joined with `, `. */
export function formatCheckedBy(checks: readonly RuleCheck[]): string {
  return checks
    .map((check) =>
      'file' in check
        ? `file:${check.file}`
        : `eslint:${check.eslint}${check.appliesTo === 'exempted' ? ' exempted' : ''}`,
    )
    .join(', ')
}
