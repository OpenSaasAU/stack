export const SOURCE_EXTENSIONS: string[]
export const repoRoot: string
export const ASSET_EXTENSIONS: Set<string>
export const SKIP_DIRECTORIES: Set<string>
export const APPLICATION_ROOTS: string[]
export const CLIENT_ENTRIES: string[]
export const TEST_FILE: RegExp
export const SERVER_ONLY_PACKAGES: string[]
export const BUILTIN: string
export const SERVER_ONLY: string
export const UNRESOLVED: string
export const UNWALKED: string
export function isServerOnlyPackage(specifier: string): boolean
export interface Finding {
  root: string
  reached: string
  why: string
  chain: string[]
}
export function check(
  packagesDir: string,
  applicationDirs?: string[],
  entries?: string[],
): { roots: string[]; findings: Finding[]; inventory: Set<string> }
export function report(findings: Finding[]): void
export const SELF_TEST_BAD: string[]
export const SELF_TEST_REASONS: Record<string, { reached: string; why: string }>
export const SELF_TEST_GOOD: string[]
