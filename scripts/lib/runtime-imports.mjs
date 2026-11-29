import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

export const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']
const DECLARATION_FILE = /\.d\.[cm]?ts$/

function isErasedImport(node) {
  const clause = node.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  if (clause.name) return false
  const bindings = clause.namedBindings
  if (!bindings || !ts.isNamedImports(bindings)) return false
  return bindings.elements.length > 0 && bindings.elements.every((e) => e.isTypeOnly)
}

function isErasedExport(node) {
  if (node.isTypeOnly) return true
  const clause = node.exportClause
  return Boolean(
    clause &&
    ts.isNamedExports(clause) &&
    clause.elements.length > 0 &&
    clause.elements.every((e) => e.isTypeOnly),
  )
}

function valueNames(node) {
  const names = []
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause
    if (clause?.name) names.push('default')
    const bindings = clause?.namedBindings
    if (bindings && ts.isNamespaceImport(bindings)) names.push('*')
    if (bindings && ts.isNamedImports(bindings)) {
      for (const e of bindings.elements) {
        if (!e.isTypeOnly) names.push((e.propertyName ?? e.name).text)
      }
    }
  } else if (ts.isExportDeclaration(node)) {
    const clause = node.exportClause
    if (!clause || ts.isNamespaceExport(clause)) names.push('*')
    else
      for (const e of clause.elements)
        if (!e.isTypeOnly) names.push((e.propertyName ?? e.name).text)
  }
  return names
}

function scriptKindOf(file) {
  return file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
}

/**
 * Every module specifier a source names, with the value names it takes from it.
 * `typeOnly` imports are skipped unless `includeTypes` is set, in which case
 * `import('x')` type nodes are reported too (for declaration files). `dynamic:
 * false` leaves out `import()` and `require()` calls, leaving static edges only.
 */
export function importsOf(source, file, { includeTypes = false, dynamic = true } = {}) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKindOf(file))
  const found = []
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (includeTypes || !isErasedImport(node)) {
        found.push({ specifier: node.moduleSpecifier.text, names: valueNames(node) })
      }
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      if (includeTypes || !isErasedExport(node)) {
        found.push({ specifier: node.moduleSpecifier.text, names: valueNames(node) })
      }
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      (includeTypes || !node.isTypeOnly) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      found.push({ specifier: node.moduleReference.expression.text, names: ['*'] })
    } else if (
      dynamic &&
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments.length >= 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      found.push({ specifier: node.arguments[0].text, names: ['*'] })
    } else if (
      includeTypes &&
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      found.push({ specifier: node.argument.literal.text, names: [] })
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return found
}

export function runtimeImportsOf(source, file) {
  return importsOf(source, file)
}

export function runtimeSpecifiersOf(source, file, options) {
  return importsOf(source, file, options).map((entry) => entry.specifier)
}

/** Every specifier a declaration file names, type positions included. */
export function declaredSpecifiersOf(source, file) {
  return importsOf(source, file, { includeTypes: true }).map((entry) => entry.specifier)
}

function isFile(candidate) {
  try {
    return existsSync(candidate) && statSync(candidate).isFile()
  } catch {
    return false
  }
}

/** Maps a relative-import base path to a source file: `.js`→`.ts`, then `/index`. */
export function resolveSourceFile(base) {
  const candidates = []
  const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
  for (const ext of SOURCE_EXTENSIONS) candidates.push(stem + ext)
  candidates.push(base)
  for (const ext of SOURCE_EXTENSIONS) candidates.push(path.join(base, 'index' + ext))
  return (
    candidates.find((candidate) => isFile(candidate) && !DECLARATION_FILE.test(candidate)) ?? null
  )
}

export function resolveRelativeImport(from, specifier) {
  return resolveSourceFile(path.resolve(path.dirname(from), specifier))
}

/**
 * Walks the runtime import graph from `entry` over relative specifiers.
 * `bare` collects every non-relative specifier; `unresolved` every relative
 * one that maps to no file, as `<file>: <specifier>`.
 */
export function runtimeImportGraph(entry) {
  const files = new Set()
  const bare = new Set()
  const unresolved = []
  const pending = [entry]
  while (pending.length > 0) {
    const file = pending.pop()
    if (file === undefined || files.has(file)) continue
    files.add(file)
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue
    for (const specifier of runtimeSpecifiersOf(readFileSync(file, 'utf8'), file)) {
      if (!specifier.startsWith('.')) {
        bare.add(specifier)
        continue
      }
      const resolved = resolveRelativeImport(file, specifier)
      if (resolved === null) unresolved.push(`${file}: ${specifier}`)
      else pending.push(resolved)
    }
  }
  return { files, bare, unresolved }
}
