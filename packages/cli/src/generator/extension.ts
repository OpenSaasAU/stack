const TS_EXTENSION = '.ts'

const EXPLICIT_EXTENSION = /\.(ts|tsx|js|jsx|mjs|cjs|json)$/

export function withTsExtension(specifier: string): string {
  const isRelative = specifier.startsWith('./') || specifier.startsWith('../')
  if (!isRelative) return specifier
  if (EXPLICIT_EXTENSION.test(specifier)) return specifier
  return `${specifier}${TS_EXTENSION}`
}
