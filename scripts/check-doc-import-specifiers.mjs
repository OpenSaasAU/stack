#!/usr/bin/env node

import { lstatSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const repoRoot = path.resolve(fileURLToPath(import.meta.url), '../..')

const flags = new Set(process.argv.slice(2))
const jsonMode = flags.has('--json')
const selfTestMode = flags.has('--self-test')

function typesFile(value) {
  if (typeof value === 'string') return value.endsWith('.d.ts') ? value : null
  if (!value || typeof value !== 'object') return null
  if ('types' in value) return typesFile(value.types)
  for (const key of ['import', 'default', 'require']) {
    if (key in value) {
      const found = typesFile(value[key])
      if (found) return found
    }
  }
  return null
}

function sourceEntry(packageDir, distRelativeTypes) {
  const normalized = distRelativeTypes.replace(/^\.\//, '')
  if (!normalized.startsWith('dist/') || !normalized.endsWith('.d.ts')) return null
  const withoutExt = normalized.slice('dist/'.length, -'.d.ts'.length)
  for (const ext of ['.ts', '.tsx']) {
    const candidate = path.join(packageDir, 'src', `${withoutExt}${ext}`)
    if (existsSync(candidate)) return candidate
  }
  return null
}

function discoverSubpaths() {
  const subpaths = new Map()
  for (const dir of readdirSync(path.join(repoRoot, 'packages'))) {
    const packageDir = path.join(repoRoot, 'packages', dir)
    const manifestPath = path.join(packageDir, 'package.json')
    if (!existsSync(manifestPath)) continue
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (!manifest.name?.startsWith('@opensaas/') || !manifest.exports) continue
    for (const [subpath, value] of Object.entries(manifest.exports)) {
      if (subpath.includes('*')) continue
      const specifier = subpath === '.' ? manifest.name : `${manifest.name}${subpath.slice(1)}`
      const distRelative = typesFile(value)
      const entry = distRelative ? sourceEntry(packageDir, distRelative) : null
      subpaths.set(specifier, { entry })
    }
  }
  return subpaths
}

const subpaths = discoverSubpaths()

const compilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  esModuleInterop: true,
  resolveJsonModule: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
}

function collectExportedNames() {
  const entries = [...subpaths.values()].map((v) => v.entry).filter(Boolean)
  const program = ts.createProgram(entries, compilerOptions)
  const checker = program.getTypeChecker()
  const names = new Map()
  for (const [specifier, { entry }] of subpaths) {
    if (!entry) {
      names.set(specifier, null)
      continue
    }
    const source = program.getSourceFile(entry)
    const moduleSymbol = source && checker.getSymbolAtLocation(source)
    if (!moduleSymbol) {
      names.set(specifier, null)
      continue
    }
    const exported = new Set()
    let hasDefault = false
    for (const symbol of checker.getExportsOfModule(moduleSymbol)) {
      if (symbol.getName() === 'default') hasDefault = true
      else exported.add(symbol.getName())
    }
    names.set(specifier, { names: exported, hasDefault })
  }
  return names
}

const exportedNames = collectExportedNames()

const ROOTS = ['docs/content']
const EXTRA_FILES = () => {
  const files = ['CLAUDE.md']
  for (const base of ['packages', 'examples']) {
    for (const dir of readdirSync(path.join(repoRoot, base))) {
      const dirPath = path.join(base, dir)
      if (!statSync(path.join(repoRoot, dirPath)).isDirectory()) continue
      for (const name of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'QUICKSTART.md']) {
        const file = path.join(repoRoot, dirPath, name)
        if (existsSync(file) && !lstatSync(file).isSymbolicLink())
          files.push(path.join(dirPath, name))
      }
    }
  }
  return files
}

function collectMarkdownFiles(roots) {
  const found = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.md')) found.push(full)
    }
  }
  for (const root of roots) {
    const abs = path.join(repoRoot, root)
    if (existsSync(abs)) walk(abs)
  }
  return found.map((f) => path.relative(repoRoot, f))
}

const FENCE = /^(\s*)```(typescript|ts|tsx|jsx)(?:\s+\S.*)?\s*$/

function extractBlocks(text) {
  const lines = text.split('\n')
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(FENCE)
    if (!fence) continue
    const indent = fence[1]
    let j = i + 1
    while (j < lines.length && lines[j] !== `${indent}\`\`\``) j++
    const body = lines.slice(i + 1, j).map((line) => line.slice(indent.length))
    blocks.push({ line: i + 2, language: fence[2], code: body.join('\n') })
    i = j
  }
  return blocks
}

function parseSpecifiers(code, language) {
  const scriptKind = language === 'tsx' || language === 'jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile('block.ts', code, ts.ScriptTarget.ES2022, true, scriptKind)
  const findings = []

  const recordImport = (specifier, node, bindings) => {
    if (!specifier.startsWith('@opensaas/')) return
    findings.push({ specifier, offset: node.getStart(source), bindings })
  }

  const bindingsOf = (clause) => {
    if (!clause) return { hasDefault: false, hasNamespace: false, named: [] }
    const named = []
    let hasDefault = false
    let hasNamespace = false
    if (clause.name) hasDefault = true
    const namedBindings = clause.namedBindings
    if (namedBindings) {
      if (ts.isNamespaceImport(namedBindings)) hasNamespace = true
      else if (ts.isNamedImports(namedBindings)) {
        for (const element of namedBindings.elements) {
          named.push((element.propertyName ?? element.name).text)
        }
      }
    }
    return { hasDefault, hasNamespace, named }
  }

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const { hasDefault, hasNamespace, named } = bindingsOf(node.importClause)
      recordImport(node.moduleSpecifier.text, node, { hasDefault, hasNamespace, named })
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const named =
        node.exportClause && ts.isNamedExports(node.exportClause)
          ? node.exportClause.elements.map((e) => (e.propertyName ?? e.name).text)
          : []
      const hasNamespace = !node.exportClause
      recordImport(node.moduleSpecifier.text, node, { hasDefault: false, hasNamespace, named })
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      recordImport(node.arguments[0].text, node, {
        hasDefault: false,
        hasNamespace: true,
        named: [],
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)

  const lineOf = (offset) => code.slice(0, offset).split('\n').length
  return findings.map((f) => ({ ...f, line: lineOf(f.offset) }))
}

function checkBlock(file, block) {
  const problems = []
  for (const { specifier, line, bindings } of parseSpecifiers(block.code, block.language)) {
    const blockLine = block.line + line - 1
    if (!subpaths.has(specifier)) {
      problems.push({
        file,
        line: blockLine,
        specifier,
        message: `\`${specifier}\` is not a subpath any @opensaas package exports`,
      })
      continue
    }
    const resolved = exportedNames.get(specifier)
    const hasDefault = resolved ? resolved.hasDefault : false
    if (bindings.hasDefault && !hasDefault) {
      problems.push({
        file,
        line: blockLine,
        specifier,
        message: `\`${specifier}\` has no default export`,
      })
    }
    for (const name of bindings.named) {
      const exportsIt = name === 'default' ? hasDefault : (resolved?.names.has(name) ?? false)
      if (!exportsIt) {
        problems.push({
          file,
          line: blockLine,
          specifier,
          message: `\`${specifier}\` does not export \`${name}\``,
        })
      }
    }
  }
  return problems
}

function checkFile(relativePath) {
  const text = readFileSync(path.join(repoRoot, relativePath), 'utf8')
  const problems = []
  for (const block of extractBlocks(text)) problems.push(...checkBlock(relativePath, block))
  return problems
}

function report(problems) {
  console.error(
    `${problems.length} documentation sample(s) import from a subpath, or a name, an ` +
      `@opensaas package does not export:\n`,
  )
  for (const p of problems) {
    console.error(`  ${p.file}:${p.line}`)
    console.error(`    ${p.message}`)
  }
}

if (selfTestMode) {
  const fixtures = path.join(repoRoot, 'scripts/doc-import-specifiers/self-test')
  const files = ['good', 'bad'].map((kind) =>
    path.relative(repoRoot, path.join(fixtures, `${kind}.md`)),
  )
  const problems = files.flatMap(checkFile)
  const bad = problems.filter((p) => p.file.endsWith('bad.md'))
  const good = problems.filter((p) => p.file.endsWith('good.md'))

  const issues = []
  if (bad.length !== 5) {
    issues.push(`expected 5 findings in bad.md, got ${bad.length}: ${JSON.stringify(bad)}`)
  }
  if (good.length !== 0) {
    issues.push(`expected 0 findings in good.md, got ${good.length}: ${JSON.stringify(good)}`)
  }
  if (issues.length > 0) {
    console.error('Self-test failed:\n')
    for (const issue of issues) console.error(`  - ${issue}`)
    process.exit(1)
  }
  console.log('Self-test passed: 5 bad shapes reported, 0 good shapes reported.')
  process.exit(0)
}

const files = [...collectMarkdownFiles(ROOTS), ...EXTRA_FILES()]
const problems = files.flatMap(checkFile)

if (jsonMode) {
  console.log(JSON.stringify(problems, null, 2))
  process.exit(problems.length > 0 ? 1 : 0)
}

if (problems.length > 0) {
  report(problems)
  process.exit(1)
}

console.log(
  `No bad @opensaas/* import specifiers found across ${files.length} documentation files.`,
)
