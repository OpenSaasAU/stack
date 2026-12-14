import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { minimatch } from 'minimatch'

type FilePattern = string | string[]

interface ConfigBlock {
  files: FilePattern[] | null
  ignores: string[]
  rules: Record<string, unknown>
  globalIgnores: boolean
  basePath: string
}

/** An ESLint flat config as `opensaas graph publish` reads it: the blocks in config order. */
export interface EslintConfig {
  file: string
  base: string
  blocks: ConfigBlock[]
}

const DEFAULT_NAMES = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs']
const TYPESCRIPT_NAMES = ['eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts']
const TYPESCRIPT_EXTENSIONS = ['.ts', '.mts', '.cts']
const GLOBAL_IGNORE_KEYS: ReadonlySet<string> = new Set(['ignores', 'name', 'basePath'])
const MATCH_OPTIONS = { dot: true }
const DEFAULT_FILES: readonly string[] = ['**/*.js', '**/*.mjs', '**/*.cjs']
const UNIVERSAL_PATTERN = /^\*$|^!|\/\*{1,2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function unsupported(file: string): Error {
  return new Error(
    `${file}: a TypeScript ESLint config is not supported; use eslint.config.js, .mjs or .cjs`,
  )
}

function locateConfig(explicit: string | undefined, cwd: string): string {
  if (explicit !== undefined) {
    const file = path.resolve(cwd, explicit)
    if (!existsSync(file)) throw new Error(`No ESLint config at ${file}`)
    if (TYPESCRIPT_EXTENSIONS.includes(path.extname(file))) throw unsupported(file)
    return file
  }
  const found = DEFAULT_NAMES.map((name) => path.join(cwd, name)).find((file) => existsSync(file))
  if (found !== undefined) return found
  const typescript = TYPESCRIPT_NAMES.map((name) => path.join(cwd, name)).find((file) =>
    existsSync(file),
  )
  if (typescript !== undefined) throw unsupported(typescript)
  throw new Error(
    `No ESLint config: none of ${DEFAULT_NAMES.join(', ')} in ${cwd}. Pass --eslint-config <file>`,
  )
}

function stringList(value: unknown, file: string, field: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error(`${file}: ${field} must be an array of glob strings`)
  }
  return value
}

function filePatterns(value: unknown, file: string, field: string): FilePattern[] {
  if (!Array.isArray(value)) throw new Error(`${file}: ${field} must be an array of globs`)
  return value.map((item: unknown, index) =>
    typeof item === 'string' ? item : stringList(item, file, `${field}[${index}]`),
  )
}

function parseBasePath(value: unknown, file: string, label: string): string {
  if (value === undefined) return ''
  if (typeof value !== 'string') throw new Error(`${file}: ${label}.basePath must be a string`)
  const relative = path.isAbsolute(value) ? path.relative(path.dirname(file), value) : value
  const normalised = path.posix.normalize(relative.split(path.sep).join('/')).replace(/\/+$/, '')
  return normalised === '.' ? '' : normalised
}

function parseBlock(value: unknown, file: string, index: number): ConfigBlock {
  const label = `config block ${index}`
  if (!isRecord(value)) throw new Error(`${file}: ${label} is not an object`)
  const rules = value.rules === undefined ? {} : value.rules
  if (!isRecord(rules)) throw new Error(`${file}: ${label}.rules is not an object`)
  const keys = Object.keys(value)
  return {
    files: value.files === undefined ? null : filePatterns(value.files, file, `${label}.files`),
    ignores: value.ignores === undefined ? [] : stringList(value.ignores, file, `${label}.ignores`),
    rules,
    globalIgnores: 'ignores' in value && keys.every((key) => GLOBAL_IGNORE_KEYS.has(key)),
    basePath: parseBasePath(value.basePath, file, label),
  }
}

/**
 * Import an ESLint flat config: `explicit` resolved against `cwd`, else the first of
 * `eslint.config.js`, `.mjs` and `.cjs` in `cwd`. Throws naming where it looked when
 * none is found, and naming the file for a TypeScript config.
 */
export async function loadEslintConfig(
  explicit: string | undefined,
  cwd: string,
): Promise<EslintConfig> {
  const file = locateConfig(explicit, cwd)
  const base = path.relative(cwd, path.dirname(file))
  if (base.startsWith('..') || path.isAbsolute(base)) {
    throw new Error(`${file} is outside the working directory ${cwd}`)
  }
  const loaded: unknown = await import(pathToFileURL(file).href)
  const exported: unknown = await (isRecord(loaded) ? loaded.default : undefined)
  if (!Array.isArray(exported)) throw new Error(`${file} does not export a flat config array`)
  const blocks: unknown[] = exported.flat(Infinity)
  return {
    file,
    base: base.split(path.sep).join('/'),
    blocks: blocks.map((block, index) => parseBlock(block, file, index)),
  }
}

function matches(target: string, pattern: string): boolean {
  return minimatch(target, pattern, MATCH_OPTIONS)
}

function ancestors(file: string): string[] {
  const parts = file.split('/')
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'))
}

function underBasePath(file: string, basePath: string): string | null {
  if (basePath === '') return file
  return file.startsWith(`${basePath}/`) ? file.slice(basePath.length + 1) : null
}

function applyIgnores(
  ignored: boolean,
  file: string,
  patterns: string[],
  directories: boolean,
): boolean {
  const targets = directories
    ? [...ancestors(file).flatMap((dir) => [dir, `${dir}/`]), file]
    : [file]
  let result = ignored
  for (const pattern of patterns) {
    const negated = pattern.startsWith('!')
    const glob = negated ? pattern.slice(1) : pattern
    if (targets.some((target) => matches(target, glob))) result = !negated
  }
  return result
}

function isGloballyIgnored(file: string, globalBlocks: ConfigBlock[]): boolean {
  let ignored = false
  for (const block of globalBlocks) {
    const relative = underBasePath(file, block.basePath)
    if (relative !== null) ignored = applyIgnores(ignored, relative, block.ignores, true)
  }
  return ignored
}

function matchesPattern(file: string, pattern: FilePattern): boolean {
  return typeof pattern === 'string'
    ? matches(file, pattern)
    : pattern.every((part) => matches(file, part))
}

function matchesFiles(block: ConfigBlock, file: string): boolean {
  if (block.files === null) return true
  return block.files.some((pattern) => matchesPattern(file, pattern))
}

function isUniversal(pattern: FilePattern): boolean {
  return typeof pattern === 'string'
    ? UNIVERSAL_PATTERN.test(pattern)
    : pattern.every((part) => UNIVERSAL_PATTERN.test(part))
}

function selectsForLinting(block: ConfigBlock, relative: string): boolean {
  if (block.globalIgnores || block.files === null) return false
  const scoped = underBasePath(relative, block.basePath)
  if (scoped === null) return false
  const specific = block.files.filter((pattern) => !isUniversal(pattern))
  return (
    specific.some((pattern) => matchesPattern(scoped, pattern)) &&
    !applyIgnores(false, scoped, block.ignores, false)
  )
}

function isLinted(relative: string, blocks: readonly ConfigBlock[]): boolean {
  return (
    DEFAULT_FILES.some((pattern) => matches(relative, pattern)) ||
    blocks.some((block) => selectsForLinting(block, relative))
  )
}

function isOff(setting: unknown): boolean {
  const severity = Array.isArray(setting) ? setting[0] : setting
  return severity === 'off' || severity === 0
}

/** The indexed files rule `id` runs on, and the linted files it is switched off for. */
export interface EslintRuleCoverage {
  covered: Set<string>
  exempted: Set<string>
}

/**
 * The indexed files ESLint checks with rule `id`. Only a file ESLint lints at all counts:
 * one its default patterns or a block's own `files` select, outside the global ignores.
 * Each block enabling the id contributes its `files` minus its own ignores, each matched
 * under the block's `basePath`, and a later block setting it to `off` takes its own files
 * away again. `exempted` holds the linted files an enabling block's `files` reach but its
 * ignores or a later `off` take away, less any file the id still covers. `null` when no
 * block enables the id.
 */
export function eslintRuleFiles(
  config: EslintConfig,
  id: string,
  indexed: readonly string[],
): EslintRuleCoverage | null {
  const prefix = config.base === '' ? '' : `${config.base}/`
  const candidates = indexed
    .filter((file) => file.startsWith(prefix))
    .map((file) => ({ file, relative: file.slice(prefix.length) }))
  const globalBlocks = config.blocks.filter((block) => block.globalIgnores)
  const linted = candidates.filter(
    ({ relative }) =>
      !isGloballyIgnored(relative, globalBlocks) && isLinted(relative, config.blocks),
  )
  const covered = new Set<string>()
  const exempted = new Set<string>()
  let enabled = false
  for (const block of config.blocks) {
    if (block.globalIgnores || !(id in block.rules)) continue
    const off = isOff(block.rules[id])
    if (!off) enabled = true
    for (const { file, relative } of linted) {
      const scoped = underBasePath(relative, block.basePath)
      if (scoped === null || !matchesFiles(block, scoped)) continue
      if (applyIgnores(false, scoped, block.ignores, false)) {
        if (!off) exempted.add(file)
        continue
      }
      if (!off) covered.add(file)
      else if (covered.delete(file)) exempted.add(file)
    }
  }
  if (!enabled) return null
  for (const file of covered) exempted.delete(file)
  return { covered, exempted }
}

/** Whether `file` matches any of `patterns`, globs matched as ESLint matches them, dot files included. */
export function matchesAnyGlob(file: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => matches(file, pattern))
}
