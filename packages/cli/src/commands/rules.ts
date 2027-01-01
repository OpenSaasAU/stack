import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { Command } from 'commander'
import { changesSince, type ListedRule, type RuleHistory } from '../rules/history.js'
import { markersToReview } from '../rules/version-markers.js'
import { CommandError, plural, reportFailure } from './shared.js'

const STACK_PACKAGE = /^@opensaas\/stack-/

interface Manifest {
  version?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

function readManifest(file: string): Manifest {
  return JSON.parse(readFileSync(file, 'utf-8'))
}

function shippedHistory(): RuleHistory {
  return JSON.parse(readFileSync(new URL('../../rules/history.json', import.meta.url), 'utf-8'))
}

function minorOf(version: string): string {
  return version.split('.').slice(0, 2).join('.')
}

function installedMinor(): string {
  const cwd = process.cwd()
  const manifestPath = path.join(cwd, 'package.json')
  if (!existsSync(manifestPath)) throw new CommandError(`No package.json in ${cwd}`)
  const { dependencies, devDependencies } = readManifest(manifestPath)
  const names = Object.keys({ ...dependencies, ...devDependencies }).filter((name) =>
    STACK_PACKAGE.test(name),
  )
  if (names.length === 0) throw new CommandError('package.json has no @opensaas/stack-* package')
  const minors = names.map((name) => {
    const installed = path.join(cwd, 'node_modules', name, 'package.json')
    const version = existsSync(installed) ? readManifest(installed).version : undefined
    if (version === undefined) throw new CommandError(`${name} is not installed`)
    return minorOf(version)
  })
  const distinct = [...new Set(minors)].sort()
  if (distinct.length > 1) {
    throw new CommandError(`@opensaas/stack-* packages are on ${distinct.join(' and ')}`)
  }
  return distinct[0]
}

/**
 * `opensaas rules check <files>`: compare every "Holds for stack X.Y" marker in the files with the
 * installed stack version. Returns `false` when one names another minor version.
 */
export function rulesCheckCommand(files: readonly string[]): boolean {
  const installed = installedMinor()
  const outdated = files.flatMap((file) => {
    if (!existsSync(file)) throw new CommandError(`No such file: ${file}`)
    return markersToReview(file, readFileSync(file, 'utf-8'), installed)
  })
  if (outdated.length === 0) {
    process.stdout.write(`Every rule tied to the stack was reviewed against ${installed}\n`)
    return true
  }
  const versions = [...new Set(outdated.map(({ version }) => version))].sort()
  process.stderr.write(
    [
      `${plural(outdated.length, 'rule')} to review, now that stack ${installed} is installed:`,
      '',
      ...outdated.map(
        ({ where, text, version }) =>
          `  ${where} (stack ${version})${text === '' ? '' : `: ${text}`}`,
      ),
      '',
      'See what the stack changed:',
      ...versions.map((version) => `  opensaas rules changes --from ${version}`),
      '',
      'Keep, rewrite or delete each rule, and only then change its version. List each rewritten or deleted rule in the pull request, with the reason.',
      '',
    ].join('\n'),
  )
  return false
}

function section(title: string, note: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : ['', `## ${title}`, '', ...(note ? [note, ''] : []), ...lines]
}

function bySource(a: ListedRule, b: ListedRule): number {
  return a.source.localeCompare(b.source)
}

/** `opensaas rules changes --from X.Y`: print, as markdown, the stack rules that changed since. */
export function rulesChangesCommand(options: { from: string }): void {
  const { from, to, added, reworded, removed } = changesSince(shippedHistory(), options.from)
  process.stdout.write(
    [
      `# Stack rules changed from ${from} to ${to}`,
      '',
      `${added.length} added, ${reworded.length} reworded, ${removed.length} removed. Each names the page or record in the stack repository that holds it.`,
      ...section(
        'Added',
        '',
        [...added].sort(bySource).map(({ source, rule }) => `- ${source}: ${rule}`),
      ),
      ...section(
        'Removed',
        'The stack no longer states these. The behaviour may still hold, or be covered by another rule.',
        [...removed].sort(bySource).map(({ source, rule }) => `- ${source}: ${rule}`),
      ),
      ...section(
        'Reworded',
        'The meaning may or may not have changed. Compare the two texts.',
        [...reworded]
          .sort(bySource)
          .flatMap(({ source, rule, was }) => [`- ${source}: ${rule}`, `  - Was: ${was}`]),
      ),
      '',
    ].join('\n'),
  )
}

/** The `rules` command group. */
export function createRulesCommand(): Command {
  const rules = new Command('rules').description(
    "Review an app's rules that depend on the stack when the stack's version moves",
  )
  rules
    .command('check')
    .description(
      'Exit 1 when a "Holds for stack X.Y" marker in these files names another minor version than the installed stack',
    )
    .argument('<files...>', 'The files that hold the rules, such as AGENTS.md')
    .action(async (files: string[]) => {
      await reportFailure(() => {
        if (!rulesCheckCommand(files)) process.exitCode = 1
      })
    })
  rules
    .command('changes')
    .description(
      "Print the stack's own rules that were added, reworded or removed between a version and this one",
    )
    .requiredOption('--from <version>', 'The major and minor version to start from, such as 0.50')
    .action(async (options: { from: string }) => {
      await reportFailure(() => rulesChangesCommand(options))
    })
  return rules
}
