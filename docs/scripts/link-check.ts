import { getAllDocSlugs, getDocBySlug } from '../lib/content.js'
import { join } from 'node:path'
import { checkPageLinks, hrefToSlug } from '../lib/link-check.js'
import { DOC_REDIRECTS } from '../lib/redirects.mjs'

const PUBLIC_DIR = join(import.meta.dirname, '..', 'public')

const MUST_RESOLVE: ReadonlyArray<string> = [
  '/docs/guides/migrating-from-keystone',
  '/docs/core-concepts/queries',
  '/docs/core-concepts/fields',
  '/docs/guides/migration',
  '/docs/core-concepts/field-types',
  '/docs/tutorials/quick-start',
  '/docs/tutorials/build-with-claude-code',
  '/docs/how-to/claude-code',
  '/docs/how-to/migrate-from-keystone',
  '/docs/concepts/access-control',
]

function buildSlugSet(): Set<string> {
  const set = new Set<string>()
  for (const slug of getAllDocSlugs()) {
    set.add(slug.join('/'))
  }
  return set
}

const redirectMap = new Map<string, string>(
  DOC_REDIRECTS.map(([source, destination]) => [source, destination]),
)

function resolves(path: string, slugSet: Set<string>): boolean {
  let current = path
  for (let hops = 0; hops <= 2; hops++) {
    const slug = hrefToSlug(current)
    if (slug === '') return true
    if (slugSet.has(slug)) return true
    const next = redirectMap.get(current.split('#')[0].split('?')[0])
    if (!next) return false
    current = next
  }
  return false
}

function main(): void {
  const slugSet = buildSlugSet()
  const errors: string[] = []
  const warnings: string[] = []

  for (const path of MUST_RESOLVE) {
    if (!resolves(path, slugSet)) {
      errors.push(`Missing required doc page: ${path}`)
    }
  }

  for (const [source, destination] of DOC_REDIRECTS) {
    if (!resolves(destination, slugSet)) {
      errors.push(`Redirect target does not exist: ${source} → ${destination}`)
    }
  }

  for (const docSlug of getAllDocSlugs()) {
    const doc = getDocBySlug(docSlug)
    if (doc === null) continue
    const found = checkPageLinks(docSlug.join('/'), doc.content, {
      slugSet,
      redirects: redirectMap,
      publicDir: PUBLIC_DIR,
      getContent: (slug) => getDocBySlug(slug.split('/'))?.content ?? null,
    })
    errors.push(...found.errors)
    warnings.push(...found.warnings)
  }

  if (warnings.length > 0) {
    console.warn('⚠ Docs link-check warnings:\n')
    for (const warning of warnings) {
      console.warn(`  - ${warning}`)
    }
    console.warn('')
  }

  if (errors.length > 0) {
    console.error('✖ Docs link-check failed:\n')
    for (const error of errors) {
      console.error(`  - ${error}`)
    }
    console.error(`\n${errors.length} problem(s) found.`)
    process.exit(1)
  }

  console.log(
    `✓ Docs link-check passed: ${MUST_RESOLVE.length} required paths resolve, ` +
      `${DOC_REDIRECTS.length} redirects land, internal links across ` +
      `${getAllDocSlugs().length} pages are valid.`,
  )
}

main()
