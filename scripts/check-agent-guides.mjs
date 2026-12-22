#!/usr/bin/env node

import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)))

const BUDGETS = { root: 13_000, package: 6_000, starter: 9_000 }

const IMPORT_OF_AGENTS = '@AGENTS.md'

const problems = []

const inRoot = (file) => path.join(root, file)
const read = (file) => readFileSync(inRoot(file), 'utf8')

function foldersIn(parent) {
  if (!existsSync(inRoot(parent))) return []
  return readdirSync(inRoot(parent), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${parent}/${entry.name}`)
}

function checkBudget(file, budget) {
  const size = Buffer.byteLength(read(file))
  if (size > budget) {
    problems.push(`${file} is ${size} bytes, over its budget of ${budget}`)
  }
}

function checkPointers(file) {
  const text = read(file)
  for (const [, target] of text.matchAll(
    /`((?:docs|packages|examples|scripts|specs|patterns|claude-plugins)\/[^`\s<>*]*)`/g,
  )) {
    if (!existsSync(inRoot(target))) problems.push(`${file} names ${target}, which does not exist`)
  }

  const adrDirectory = inRoot('docs/adr')
  const records = existsSync(adrDirectory) ? readdirSync(adrDirectory) : []
  for (const [list] of text.matchAll(/ADR-\d{4}(?:, \d{4})*/g)) {
    for (const [number] of list.matchAll(/\d{4}/g)) {
      if (!records.some((record) => record.startsWith(`${number}-`))) {
        problems.push(`${file} names ADR-${number}, which does not exist`)
      }
    }
  }
}

function checkSymlinkedGuide(folder, budget) {
  const guide = path.posix.join(folder, 'CLAUDE.md')
  const agents = path.posix.join(folder, 'AGENTS.md')
  checkBudget(guide, budget)
  checkPointers(guide)
  if (!existsSync(inRoot(agents))) {
    problems.push(`${agents} is missing: run ln -s CLAUDE.md ${agents}`)
  } else if (
    !lstatSync(inRoot(agents)).isSymbolicLink() ||
    readlinkSync(inRoot(agents)) !== 'CLAUDE.md'
  ) {
    problems.push(`${agents} must be a symlink to CLAUDE.md`)
  }
}

function checkImportedGuide(folder) {
  const guide = `${folder}/AGENTS.md`
  const claude = `${folder}/CLAUDE.md`
  if (!existsSync(inRoot(guide))) {
    problems.push(`${guide} is missing: it holds the rules that ${claude} imports`)
    return
  }
  checkBudget(guide, BUDGETS.starter)
  if (!existsSync(inRoot(claude)) || read(claude).trim() !== IMPORT_OF_AGENTS) {
    problems.push(`${claude} must hold only ${IMPORT_OF_AGENTS}, because npm drops symlinks`)
  }
}

const packages = foldersIn('packages').filter((folder) =>
  existsSync(inRoot(`${folder}/package.json`)),
)
const sharedGuides = new Map([
  ['packages/storage-s3', 'packages/storage'],
  ['packages/storage-vercel', 'packages/storage'],
])
const starters = foldersIn('examples').filter((folder) =>
  ['CLAUDE.md', 'AGENTS.md'].some((name) => existsSync(inRoot(`${folder}/${name}`))),
)

checkSymlinkedGuide('', BUDGETS.root)

let guides = 1 + starters.length
for (const folder of packages) {
  if (sharedGuides.has(folder)) continue
  if (!existsSync(inRoot(`${folder}/CLAUDE.md`))) {
    problems.push(`${folder} has no CLAUDE.md`)
    continue
  }
  checkSymlinkedGuide(folder, BUDGETS.package)
  guides += 1
}
for (const folder of starters) checkImportedGuide(folder)

if (problems.length > 0) {
  console.error('Agent guides need fixing:\n')
  for (const problem of problems) console.error(`  ${problem}`)
  console.error(
    '\nA guide holds rules and pointers. Move detail to docs/content or an ADR and link it (ADR-0092).',
  )
  process.exit(1)
}

console.log(`${guides} agent guides are within budget, and every file they name exists.`)
