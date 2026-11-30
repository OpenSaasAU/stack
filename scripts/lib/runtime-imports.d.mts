export const SOURCE_EXTENSIONS: string[]
export interface ModuleImport {
  specifier: string
  names: string[]
}
export function importsOf(
  source: string,
  file: string,
  options?: { includeTypes?: boolean; dynamic?: boolean },
): ModuleImport[]
export function runtimeImportsOf(source: string, file: string): ModuleImport[]
export function runtimeSpecifiersOf(
  source: string,
  file: string,
  options?: { dynamic?: boolean },
): string[]
export function declaredSpecifiersOf(source: string, file: string): string[]
export function resolveSourceFile(base: string): string | null
export function resolveRelativeImport(from: string, specifier: string): string | null
export function runtimeImportGraph(entry: string): {
  files: Set<string>
  bare: Set<string>
  unresolved: string[]
}
