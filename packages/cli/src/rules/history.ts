/** One rule of the stack, and the releases it held for. `until` is the first release without it. */
export interface RuleHistoryEntry {
  source: string
  rule: string
  since: string
  until?: string
}

/** Every rule the stack has published since the first release recorded, releases oldest first. */
export interface RuleHistory {
  releases: string[]
  rules: RuleHistoryEntry[]
}

export interface ListedRule {
  source: string
  rule: string
}

export interface RewordedRule extends ListedRule {
  was: string
}

export interface RuleChanges {
  from: string
  to: string
  added: ListedRule[]
  reworded: RewordedRule[]
  removed: ListedRule[]
}

const MINOR = /^(\d+)\.(\d+)$/
const SAME_RULE_SIMILARITY = 0.3

function withoutReason(rule: string): string {
  return rule
    .split(/\s*\bWhy: /)[0]
    .trim()
    .replace(/\.$/, '')
}

function minorNumbers(version: string): [number, number] {
  const [major, minor] = version.split('.')
  return [Number(major), Number(minor)]
}

function compareMinors(a: string, b: string): number {
  const [aMajor, aMinor] = minorNumbers(a)
  const [bMajor, bMinor] = minorNumbers(b)
  return aMajor - bMajor || aMinor - bMinor
}

export function emptyRuleHistory(): RuleHistory {
  return { releases: [], rules: [] }
}

/**
 * The history with a release's rules added. A rule is the same rule while its text before
 * "Why:" is the same, whatever page it sits on. A release already recorded changes nothing.
 */
export function recordRelease(
  history: RuleHistory,
  version: string,
  rules: readonly { adr: string; rule: string }[],
): RuleHistory {
  if (history.releases.includes(version)) return history
  const unrecorded = new Map(
    rules.map(({ adr, rule }) => [withoutReason(rule), { source: adr, rule }]),
  )
  const recorded = history.rules.map((entry) => {
    if (entry.until !== undefined) return entry
    const key = withoutReason(entry.rule)
    const current = unrecorded.get(key)
    if (current === undefined) return { ...entry, until: version }
    unrecorded.delete(key)
    return { ...current, since: entry.since }
  })
  return {
    releases: [...history.releases, version],
    rules: [...recorded, ...[...unrecorded.values()].map((rule) => ({ ...rule, since: version }))],
  }
}

export function renderRuleHistory({ releases, rules }: RuleHistory): string {
  const lines = rules.map((entry) => `    ${JSON.stringify(entry)}`).join(',\n')
  return `{\n  "releases": ${JSON.stringify(releases)},\n  "rules": [\n${lines}\n  ]\n}\n`
}

function startingRelease(releases: readonly string[], minor: string): string {
  if (!MINOR.test(minor)) {
    throw new Error(`"${minor}" must be a major and minor version, such as 0.50`)
  }
  const first = releases.at(0)
  const last = releases.at(-1)
  if (first === undefined || last === undefined) throw new Error('The rule history is empty')
  if (compareMinors(minor, first) < 0) {
    throw new Error(`The rule history starts at ${first}, so it cannot show changes since ${minor}`)
  }
  if (compareMinors(minor, last) > 0) {
    throw new Error(`The rule history of this version ends at ${last}, before ${minor}`)
  }
  return (
    releases.find((release) => compareMinors(release, minor) === 0) ??
    releases.filter((release) => compareMinors(release, minor) < 0).at(-1) ??
    first
  )
}

function rulesAt({ releases, rules }: RuleHistory, release: string): Map<string, ListedRule> {
  const at = releases.indexOf(release)
  return new Map(
    rules
      .filter(
        ({ since, until }) =>
          releases.indexOf(since) <= at && (until === undefined || releases.indexOf(until) > at),
      )
      .map(({ source, rule }) => [withoutReason(rule), { source, rule }]),
  )
}

function wordsOf(rule: string): Set<string> {
  return new Set(
    withoutReason(rule)
      .toLowerCase()
      .match(/[a-z0-9_.]{3,}/g) ?? [],
  )
}

function similarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const shared = [...a].filter((word) => b.has(word)).length
  return shared / (a.size + b.size - shared || 1)
}

function pairReworded(added: readonly ListedRule[], removed: readonly ListedRule[]) {
  const removedWords = removed.map((rule) => ({ rule, words: wordsOf(rule.rule) }))
  const candidates = added
    .flatMap((now) => {
      const words = wordsOf(now.rule)
      return removedWords.map((was) => ({
        now,
        was: was.rule,
        score: similarity(words, was.words),
      }))
    })
    .filter(({ score }) => score >= SAME_RULE_SIMILARITY)
    .sort((a, b) => b.score - a.score)
  const oldTextOf = new Map<ListedRule, ListedRule>()
  const paired = new Set<ListedRule>()
  for (const { now, was } of candidates) {
    if (oldTextOf.has(now) || paired.has(was)) continue
    oldTextOf.set(now, was)
    paired.add(was)
  }
  return { oldTextOf, paired }
}

/**
 * What changed between the first release of `minor` and the newest release recorded. Old and new
 * texts that share enough words are paired as reworded, whether or not the meaning changed.
 */
export function changesSince(history: RuleHistory, minor: string): RuleChanges {
  const from = startingRelease(history.releases, minor)
  const to = history.releases.at(-1) ?? from
  const before = rulesAt(history, from)
  const after = rulesAt(history, to)
  const added = [...after].filter(([key]) => !before.has(key)).map(([, rule]) => rule)
  const removed = [...before].filter(([key]) => !after.has(key)).map(([, rule]) => rule)
  const { oldTextOf, paired } = pairReworded(added, removed)
  return {
    from,
    to,
    added: added.filter((rule) => !oldTextOf.has(rule)),
    reworded: added.flatMap((rule) => {
      const was = oldTextOf.get(rule)
      return was === undefined ? [] : [{ ...rule, was: was.rule }]
    }),
    removed: removed.filter((rule) => !paired.has(rule)),
  }
}
