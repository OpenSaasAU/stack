#!/usr/bin/env node

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const repoRoot = path.resolve(fileURLToPath(import.meta.url), '../..')

const SCAN_ROOTS = ['examples', 'packages/create-opensaas-app/templates']
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.mjs']
const SKIP_DIRECTORIES = new Set(['node_modules', '.next', 'dist', '.opensaas', '.turbo'])

function collectSourceFiles(dir, found = []) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return found
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.opensaas') {
      if (entry.isDirectory()) continue
    }
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (SKIP_DIRECTORIES.has(entry.name)) continue
      collectSourceFiles(full, found)
    } else if (SOURCE_EXTENSIONS.includes(path.extname(entry.name))) {
      found.push(full)
    }
  }
  return found
}

function isClientModule(source) {
  const body = source.replace(/^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/, '')
  return /^(['"])use client\1\s*;?/.test(body)
}

function resolveLocalImport(specifier, importerFile, projectRoot) {
  let base
  if (specifier.startsWith('@/')) {
    if (!projectRoot) return null
    base = path.join(projectRoot, specifier.slice(2))
  } else if (specifier.startsWith('.')) {
    base = path.resolve(path.dirname(importerFile), specifier)
  } else {
    return null
  }

  const candidates = [base]
  for (const ext of SOURCE_EXTENSIONS) candidates.push(base + ext)
  for (const ext of SOURCE_EXTENSIONS) candidates.push(path.join(base, 'index' + ext))
  const withoutJs = base.replace(/\.js$/, '')
  if (withoutJs !== base) {
    candidates.push(withoutJs + '.ts', withoutJs + '.tsx')
  }

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

function findProjectRoot(file) {
  let dir = path.dirname(file)
  for (;;) {
    const manifest = path.join(dir, 'package.json')
    if (existsSync(manifest) && statSync(manifest).isFile()) return dir
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

function sideEffectImportsOf(source, file) {
  const parsed = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const found = []
  const record = (node, specifier, statement) =>
    found.push({
      specifier,
      statement,
      line: parsed.getLineAndCharacterOfPosition(node.getStart(parsed)).line + 1,
    })
  const visit = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      !node.importClause &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      record(node, node.moduleSpecifier.text, `import '${node.moduleSpecifier.text}'`)
    } else if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      (!node.exportClause || ts.isNamespaceExport(node.exportClause))
    ) {
      record(node, node.moduleSpecifier.text, `export * from '${node.moduleSpecifier.text}'`)
    } else if (ts.isExpressionStatement(node)) {
      let expression = node.expression
      if (ts.isAwaitExpression(expression)) expression = expression.expression
      if (
        ts.isCallExpression(expression) &&
        expression.expression.kind === ts.SyntaxKind.ImportKeyword &&
        expression.arguments.length >= 1 &&
        ts.isStringLiteralLike(expression.arguments[0])
      ) {
        const specifier = expression.arguments[0].text
        record(node, specifier, `import('${specifier}')`)
      }
    }
    if (!ts.isExpressionStatement(node)) ts.forEachChild(node, visit)
  }
  ts.forEachChild(parsed, visit)
  return found
}

function findViolations(roots) {
  const violations = []
  for (const root of roots) {
    for (const file of collectSourceFiles(root)) {
      const source = readFileSync(file, 'utf8')
      if (isClientModule(source)) continue

      const projectRoot = findProjectRoot(file)
      for (const { specifier, statement, line } of sideEffectImportsOf(source, file)) {
        const resolved = resolveLocalImport(specifier, file, projectRoot)
        if (!resolved) continue
        if (!isClientModule(readFileSync(resolved, 'utf8'))) continue
        violations.push({
          file: path.relative(repoRoot, file),
          line,
          statement,
          target: path.relative(repoRoot, resolved),
        })
      }
    }
  }
  return violations
}

function report(violations) {
  console.error("A server module imports a 'use client' module for side effects only:\n")
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}`)
    console.error(`    ${v.statement}  ->  ${v.target}`)
  }
  console.error(
    "\nNext.js evaluates a 'use client' module only where the tree renders it, so this\n" +
      'import does nothing in the browser. Move it into a client component and render\n' +
      'that component — see examples/tiptap-demo/app/admin/[[...admin]]/FieldRegistration.tsx.',
  )
}

const selfTest = process.argv.includes('--self-test')

if (selfTest) {
  const fixtures = path.join(repoRoot, 'scripts/client-side-effect-imports/self-test')
  const found = findViolations([path.join(fixtures, 'bad'), path.join(fixtures, 'good')])
  const bad = found.filter((v) => v.file.includes('/bad/'))
  const good = found.filter((v) => v.file.includes('/good/'))

  const problems = []
  if (bad.length !== 7) {
    problems.push(`expected 7 findings under bad/, got ${bad.length}: ${JSON.stringify(bad)}`)
  }
  if (good.length !== 0) {
    problems.push(`expected 0 findings under good/, got ${good.length}: ${JSON.stringify(good)}`)
  }

  if (problems.length > 0) {
    console.error('Self-test failed:\n')
    for (const problem of problems) console.error(`  - ${problem}`)
    process.exit(1)
  }
  console.log(`Self-test passed: 7 bad shapes reported, 0 good shapes reported.`)
  process.exit(0)
}

const violations = findViolations(SCAN_ROOTS.map((r) => path.join(repoRoot, r)))

if (violations.length > 0) {
  report(violations)
  process.exit(1)
}

console.log(
  `No side-effect-only imports of 'use client' modules from server modules (${SCAN_ROOTS.join(', ')}).`,
)
