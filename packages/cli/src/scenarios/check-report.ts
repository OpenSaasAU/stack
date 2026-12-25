import type { ScenarioChange, ScenarioTableAnswer } from './check.js'

/** The first line of the comment, so a workflow can find and replace its own. */
export const SCENARIOS_CHECK_MARKER = '<!-- opensaas-scenarios-check -->'

const MAX_CHANGES = 50
const MAX_TEXT = 200

/** What `--status` writes, for a workflow to set as a commit status. */
export interface ScenarioCheckStatus {
  state: 'success' | 'pending' | 'failure'
  description: string
  link: string | null
  /** Whether any accepted table differs, so a workflow can leave out a comment that says nothing. */
  changed: boolean
}

function withAnswer(
  tables: readonly ScenarioTableAnswer[],
  answer: ScenarioTableAnswer['answer'],
): ScenarioTableAnswer[] {
  return tables.filter((table) => table.answer === answer)
}

function count(tables: readonly ScenarioTableAnswer[]): string {
  return `${tables.length} scenario table${tables.length === 1 ? '' : 's'}`
}

/** The state of a change. Null means the store gave no usable answer, which is never a success. */
export function checkStatus(tables: readonly ScenarioTableAnswer[] | null): ScenarioCheckStatus {
  if (tables === null) {
    return {
      state: 'pending',
      description: 'The scenario store could not be asked. Run this check again.',
      link: null,
      changed: false,
    }
  }
  const refused = withAnswer(tables, 'refused')
  if (refused.length > 0) {
    const verb = refused.length === 1 ? 'was' : 'were'
    return {
      state: 'failure',
      description: `${count(refused)} ${verb} refused`,
      link: refused[0].link ?? null,
      changed: true,
    }
  }
  const waiting = withAnswer(tables, 'waiting')
  if (waiting.length > 0) {
    const verb = waiting.length === 1 ? 'needs' : 'need'
    return {
      state: 'pending',
      description: `${count(waiting)} ${verb} a yes`,
      link: waiting[0].link ?? null,
      changed: true,
    }
  }
  const accepted = withAnswer(tables, 'accepted')
  if (accepted.length > 0) {
    return {
      state: 'success',
      description: 'Every changed scenario table is accepted',
      link: accepted[0].link ?? null,
      changed: true,
    }
  }
  return {
    state: 'success',
    description: 'No accepted scenario changes',
    link: null,
    changed: false,
  }
}

function plainText(text: string): string {
  const line = text.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim()
  const characters = [...line]
  const short = characters.length > MAX_TEXT ? `${characters.slice(0, MAX_TEXT).join('')}…` : line
  return short.replace(/[^\p{L}\p{M}\p{N} ,;'…-]/gu, (character) => {
    const entity = `&#${character.codePointAt(0)};`
    return character === '@' || character === '#' ? `${entity}&#8203;` : entity
  })
}

function linkTo(words: string, address: string): string {
  return `[${words}](<${new URL(address).href.replaceAll('&', '&amp;')}>)`
}

function changeRows(changes: readonly ScenarioChange[]): string[] {
  if (changes.length === 0) return ['Every outcome is the same. Only the wording changed.']
  const more = changes.length - MAX_CHANGES
  return [
    '| Case | Accepted now | This change |',
    '| --- | --- | --- |',
    ...changes.slice(0, MAX_CHANGES).map((change) => {
      const before = change.before === null ? '_not there_' : plainText(change.before)
      const after = change.after === null ? '_removed_' : plainText(change.after)
      return `| ${plainText(change.case)} | ${before} | ${after} |`
    }),
    ...(more > 0 ? ['', `And ${more} more case${more === 1 ? '' : 's'}.`] : []),
  ]
}

function whatNext({ answer, link, note }: ScenarioTableAnswer): string[] {
  if (answer === 'accepted') return ['These scenarios are accepted for this change.']
  const refusal =
    answer === 'refused' ? [note ? `Refused: ${plainText(note)}` : 'Refused.', ''] : []
  const words =
    answer === 'refused' ? 'See the refused scenarios' : 'Accept or refuse these scenarios'
  return [...refusal, ...(link ? [`**${linkTo(words, link)}**`] : [])]
}

/** Markdown for a pull request comment: each changed table, its old and new outcomes, and where to accept it. */
export function formatCheck(tables: readonly ScenarioTableAnswer[] | null): string {
  const lines = [SCENARIOS_CHECK_MARKER]
  const { changed, description } = checkStatus(tables)
  if (tables === null || !changed) {
    const words =
      tables === null
        ? 'The scenario store could not be asked, so nothing was compared. Run this check again.'
        : 'This change alters no accepted scenario.'
    return [...lines, '### Accepted scenarios', '', words, ''].join('\n')
  }
  lines.push(`### Accepted scenarios: ${description}`)
  const listed = [
    ...withAnswer(tables, 'refused'),
    ...withAnswer(tables, 'waiting'),
    ...withAnswer(tables, 'accepted'),
  ]
  for (const table of listed) {
    lines.push('', `#### ${plainText(table.name)}`, '', ...whatNext(table), '')
    lines.push(...changeRows(table.changes ?? []))
  }
  return `${lines.join('\n')}\n`
}
