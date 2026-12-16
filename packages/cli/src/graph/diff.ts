import type { PatternReport, Violation } from './pattern.js'

/** The first line of {@link formatNewViolations}' output, so a bot can find and replace its own comment. */
export const NEW_VIOLATIONS_MARKER = '<!-- opensaas-graph-diff -->'

/** A pattern with only the violations a change adds. */
export interface NewViolations {
  name: string
  description: string
  violations: Violation[]
}

function violationKey(violation: Violation): string {
  return JSON.stringify([violation.file, violation.reason])
}

/**
 * The violations in `head` that `base` does not have, matched by pattern name,
 * file and reason. Run the same patterns over both graphs, so a pattern the
 * change adds or edits reports only what the change itself breaks.
 */
export function newViolations(base: PatternReport[], head: PatternReport[]): NewViolations[] {
  const before = new Map(
    base.map((report) => [report.name, new Set(report.violations.map(violationKey))]),
  )
  return head
    .map((report) => {
      const known = before.get(report.name) ?? new Set<string>()
      return {
        name: report.name,
        description: report.description,
        violations: report.violations.filter((v) => !known.has(violationKey(v))),
      }
    })
    .filter((report) => report.violations.length > 0)
}

function code(text: string): string {
  const fence = text.includes('`') ? '``' : '`'
  return `${fence}${text}${fence}`
}

/** Markdown for a pull request comment listing the violations a change adds, or saying there are none. */
export function formatNewViolations(reports: NewViolations[]): string {
  const count = reports.reduce((sum, report) => sum + report.violations.length, 0)
  const lines = [NEW_VIOLATIONS_MARKER]
  if (count === 0) {
    lines.push('### Pattern check', '', 'This change adds no pattern violations.')
    return lines.join('\n') + '\n'
  }
  lines.push(
    `### Pattern check: ${count} new violation${count === 1 ? '' : 's'}`,
    '',
    'Violations already on the base branch are not listed.',
  )
  for (const report of reports) {
    lines.push('', `#### ${code(report.name)}`)
    if (report.description) lines.push('', report.description)
    lines.push('')
    for (const v of report.violations) {
      lines.push(`- ${code(v.file)}: ${v.reason}`)
      for (const step of v.chain.slice(1)) lines.push(`  - → ${code(step)}`)
    }
  }
  return lines.join('\n') + '\n'
}
