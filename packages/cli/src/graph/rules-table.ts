import {
  parseRulesEntries,
  type RuleCheck,
  type RuleClass,
  type RulesFileEntry,
} from './rules-file.js'

const RULES_HEADING = '## Every rule and its check'
const TOTALS_HEADING = '## Totals by class'
const RULES_HEADER = ['ADR', 'Rule', 'Class', 'Checked by']
const TOTALS_HEADER = ['Class', 'Rules']
const CLASS_ORDER: readonly RuleClass[] = ['pattern', 'lint-test', 'uncovered', 'not code']
const TOTAL_LABEL = '**total**'

const ADR_CELL = /^\[(\d{4})\]\((?:https:\/\/[^)\s]+\/)?(\d{4})-[^)\s/]*\.md\)$/
const DOCUMENT_CELL = /^\[((?:[\w.-]+\/)+[\w.-]+\.md)\]\((?:\.{1,2}\/)*([\w.-][^)\s:]*\.md)\)$/
const ADR_FILE = /(?:^|\/)\d{4}-[^/]*$/
const PATTERN_CELL = /^`([A-Za-z0-9][\w.-]*)`$/
const ALLOW_LIST_CHECK = /^ESLint allow-list `([^`]+)`(?: except (`[^`]+`(?: and `[^`]+`)*))?/
const ESLINT_CHECK = /^ESLint `([^`]+)`/
const FILE_CHECK = /^`([^`]+)`/
const SEPARATOR = /^,\s*/

/** One class's row of a rule-coverage table's totals. */
export interface ClassTotal {
  class: string
  rules: number
}

/** A pattern row of a rule-coverage table: its ADR, the table line it sits on and the pattern it names. */
export interface PatternRow {
  adr: string
  line: number
  pattern: string
}

/**
 * A rule-coverage table read: its rows as rules-file entries, the pattern each pattern row names,
 * the documents that rules with no ADR name, and its totals as written.
 */
export interface RuleCoverage {
  entries: RulesFileEntry[]
  patterns: PatternRow[]
  documents: string[]
  totals: ClassTotal[]
}

interface TableBlock {
  rows: { line: number; cells: string[] }[]
  start: number
  end: number
}

class TableError extends Error {}

function splitRow(line: string): string[] | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|') || trimmed.length < 2) return null
  const cells: string[] = []
  let cell = ''
  for (let index = 1; index < trimmed.length - 1; index += 1) {
    const char = trimmed[index]
    if (char === '\\' && trimmed[index + 1] === '|') {
      cell += '|'
      index += 1
    } else if (char === '|') {
      cells.push(cell.trim())
      cell = ''
    } else {
      cell += char
    }
  }
  cells.push(cell.trim())
  return cells
}

function isSeparator(cells: readonly string[]): boolean {
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell))
}

function findTable(
  lines: readonly string[],
  heading: string,
  header: readonly string[],
): TableBlock {
  const at = lines.findIndex((line) => line.trim() === heading)
  if (at === -1) throw new TableError(`no "${heading}" section`)
  let start = at + 1
  while (start < lines.length && lines[start].trim() === '') start += 1
  const headerCells = start < lines.length ? splitRow(lines[start]) : null
  if (headerCells === null || headerCells.join('|') !== header.join('|')) {
    throw new TableError(
      `line ${start + 1}: the "${heading}" section must start with the table header | ${header.join(' | ')} |`,
    )
  }
  const separator = start + 1 < lines.length ? splitRow(lines[start + 1]) : null
  if (separator === null || separator.length !== header.length || !isSeparator(separator)) {
    throw new TableError(`line ${start + 2}: expected the table's separator row`)
  }
  const rows: TableBlock['rows'] = []
  let end = start + 2
  while (end < lines.length && lines[end].trim().startsWith('|')) {
    const cells = splitRow(lines[end])
    if (cells === null || cells.length !== header.length) {
      throw new TableError(
        `line ${end + 1}: a row of the "${heading}" table must have ${header.length} cells`,
      )
    }
    rows.push({ line: end + 1, cells })
    end += 1
  }
  return { rows, start, end }
}

function isRuleClass(value: string): value is RuleClass {
  return CLASS_ORDER.some((ruleClass) => ruleClass === value)
}

function backticked(list: string): string[] {
  return [...list.matchAll(/`([^`]+)`/g)].map((match) => match[1])
}

function parseLintTestChecks(cell: string): RuleCheck[] {
  const checks: RuleCheck[] = []
  let rest = cell.trim()
  if (rest === '') throw new TableError('a lint-test rule needs at least one check')
  while (rest !== '') {
    const allowList = ALLOW_LIST_CHECK.exec(rest)
    const eslint = allowList === null ? ESLINT_CHECK.exec(rest) : null
    const file = allowList === null && eslint === null ? FILE_CHECK.exec(rest) : null
    if (allowList !== null) {
      checks.push(
        allowList[2] === undefined
          ? { eslint: allowList[1], appliesTo: 'exempted' }
          : { eslint: allowList[1], appliesTo: 'exempted', exceptFiles: backticked(allowList[2]) },
      )
    } else if (eslint !== null) {
      checks.push({ eslint: eslint[1] })
    } else if (file !== null) {
      checks.push({ file: file[1] })
    } else {
      throw new TableError(
        `cannot read the check "${rest}": write a path in backticks, ESLint \`<rule id>\` or ESLint allow-list \`<rule id>\``,
      )
    }
    const matched = (allowList ?? eslint ?? file)?.[0] ?? ''
    rest = rest.slice(matched.length)
    const separator = SEPARATOR.exec(rest)
    if (separator === null && rest !== '') {
      throw new TableError(`expected ", " between checks, found "${rest}"`)
    }
    rest = rest.slice(separator?.[0].length ?? 0)
  }
  return checks
}

function patternName(cell: string): string {
  const name = PATTERN_CELL.exec(cell)
  if (name === null) throw new TableError('a pattern rule names exactly one pattern, in backticks')
  return name[1]
}

function ruleSource(cell: string): { adr: string; document?: string } {
  const adr = ADR_CELL.exec(cell)
  if (adr !== null && adr[1] === adr[2]) return { adr: `ADR-${adr[1]}` }
  const document = DOCUMENT_CELL.exec(cell)
  if (document !== null && !ADR_FILE.test(document[1])) {
    const [, name, target] = document
    if (`/${name}`.endsWith(`/${target}`)) return { adr: name, document: name }
  }
  throw new TableError(
    `the ADR cell "${cell}" must be a link [NNNN](NNNN-<slug>.md) to the ADR it numbers, or an https URL ending in that file name. A rule with no ADR links to the document that owns its area, named by its repository path, such as [docs/topics/billing.md](../topics/billing.md)`,
  )
}

interface ParsedRow {
  entry: RulesFileEntry
  document?: string
  pattern?: string
}

function rowFromCells(cells: readonly string[]): ParsedRow {
  const [adrCell, rule, classCell, checkedBy] = cells
  const { adr, document } = ruleSource(adrCell)
  if (rule === '') throw new TableError('the rule is empty')
  if (!isRuleClass(classCell)) {
    throw new TableError(`the class "${classCell}" must be one of ${CLASS_ORDER.join(', ')}`)
  }
  const base = { adr, rule, class: classCell }
  if (classCell === 'lint-test')
    return { entry: { ...base, checks: parseLintTestChecks(checkedBy) }, document }
  if (classCell === 'pattern')
    return { entry: { ...base, checks: [] }, document, pattern: patternName(checkedBy) }
  return { entry: { ...base, checks: [] }, document }
}

function withLabel<T>(label: string, read: () => T): T {
  try {
    return read()
  } catch (cause) {
    if (cause instanceof TableError) throw new Error(`${label}: ${cause.message}`)
    throw cause
  }
}

/**
 * Read a rule-coverage table: the rows of its "Every rule and its check" table as rules-file
 * entries, validated as a rules file is, and the rows of its "Totals by class" table as written.
 * A pattern row has no checks, since `graph publish` publishes the pattern itself, and its name is
 * returned in `patterns`; an uncovered or not code row has none either. Throws naming `label` and
 * the line of a malformed row.
 */
export function parseRuleCoverage(markdown: string, label: string): RuleCoverage {
  const lines = markdown.split('\n')
  return withLabel(label, () => {
    const rules = findTable(lines, RULES_HEADING, RULES_HEADER)
    const entries: RulesFileEntry[] = []
    const patterns: PatternRow[] = []
    const documents = new Set<string>()
    for (const { line, cells } of rules.rows) {
      let row: ParsedRow
      try {
        row = rowFromCells(cells)
      } catch (cause) {
        if (cause instanceof TableError) throw new TableError(`line ${line}: ${cause.message}`)
        throw cause
      }
      const [entry] = parseRulesEntries([row.entry], `${label}: line ${line}`)
      entries.push(entry)
      if (row.document !== undefined) documents.add(row.document)
      if (row.pattern !== undefined) patterns.push({ adr: entry.adr, line, pattern: row.pattern })
    }
    const totals = findTable(lines, TOTALS_HEADING, TOTALS_HEADER).rows.map(({ cells }) => ({
      class: cells[0],
      rules: /^\d+$/.test(cells[1]) ? Number(cells[1]) : Number.NaN,
    }))
    return { entries, patterns, documents: [...documents], totals }
  })
}

/** The totals by class the entries add up to, in table order, ending with the total. */
export function countTotals(entries: readonly RulesFileEntry[]): ClassTotal[] {
  return [
    ...CLASS_ORDER.map((ruleClass) => ({
      class: ruleClass,
      rules: entries.filter((entry) => entry.class === ruleClass).length,
    })),
    { class: TOTAL_LABEL, rules: entries.length },
  ]
}

/** Whether two totals tables hold the same rows in the same order. */
export function sameTotals(a: readonly ClassTotal[], b: readonly ClassTotal[]): boolean {
  return (
    a.length === b.length &&
    a.every((row, index) => row.class === b[index].class && row.rules === b[index].rules)
  )
}

/** The rules file the entries make, as `opensaas graph rules --write` writes it. */
export function renderRulesFile(entries: readonly RulesFileEntry[]): string {
  return `${JSON.stringify(entries, null, 2)}\n`
}

function renderTable(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const widths = header.map((cell, column) =>
    Math.max(3, cell.length, ...rows.map((row) => row[column].length)),
  )
  const line = (cells: readonly string[]): string =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column])).join(' | ')} |`
  return [line(header), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)]
}

/** The markdown with its "Totals by class" table rewritten to the totals its rows add up to. */
export function rewriteTotals(markdown: string, label: string): string {
  const { entries } = parseRuleCoverage(markdown, label)
  const lines = markdown.split('\n')
  const { start, end } = withLabel(label, () => findTable(lines, TOTALS_HEADING, TOTALS_HEADER))
  const table = renderTable(
    TOTALS_HEADER,
    countTotals(entries).map((row) => [row.class, String(row.rules)]),
  )
  return [...lines.slice(0, start), ...table, ...lines.slice(end)].join('\n')
}
