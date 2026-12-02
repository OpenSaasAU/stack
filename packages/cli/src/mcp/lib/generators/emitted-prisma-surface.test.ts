import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createJiti } from 'jiti'
import ts from 'typescript'
import { afterAll, describe, expect, it } from 'vitest'
import { FeatureGenerator } from './feature-generator.js'
import { getAllFeatures } from '../features/catalog.js'
import type { Feature, FeatureImplementation, FeatureQuestion } from '../types.js'
import { config as defineConfig, list } from '../../../../../core/src/config/index.js'
import * as coreFields from '../../../../../core/src/fields/index.js'
import { deriveContract } from '../../../../../core/src/contract/index.js'
import { validateConfigFields } from '../../../../../core/src/validation/field-config.js'
import { validateNeedsDeclarations } from '../../../../../core/src/validation/needs-closure.js'
import { validateDatabaseConfig } from '../../../../../core/src/validation/database-config.js'
import { validateRelations } from '../../../../../core/src/validation/relations.js'
import type { ListConfig, OpenSaasConfig, TypeInfo } from '../../../../../core/src/config/types.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const mcpSrc = path.resolve(here, '../..')
const packageRoot = path.resolve(here, '../../../..')

const DEAD_SURFACE: Array<{ pattern: RegExp; fix: string }> = [
  { pattern: /prismaClientConstructor/g, fix: 'the runtime builds its own client' },
  { pattern: /@prisma\/adapter-[a-z0-9-]+/g, fix: 'driver adapters are gone' },
  { pattern: /provider:\s*'(?!postgresql')[a-z0-9]+'/g, fix: "db.provider is 'postgresql' only" },
  { pattern: /\bdb:push\b/g, fix: '`opensaas dev` reconciles; `opensaas db update` promotes' },
  {
    pattern: /\bprisma db push\b/g,
    fix: '`opensaas dev` reconciles; `opensaas db update` promotes',
  },
]

function answerSets(feature: Feature): Array<Record<string, string | boolean | string[]>> {
  const fixed: Record<string, string | boolean | string[]> = {}
  const selects: FeatureQuestion[] = []

  for (const question of feature.questions) {
    if (question.type === 'select') selects.push(question)
    else if (question.type === 'multiselect') fixed[question.id] = question.options ?? []
    else if (question.type === 'boolean') fixed[question.id] = true
    else fixed[question.id] = 'example'
  }

  return selects.reduce<Array<Record<string, string | boolean | string[]>>>(
    (sets, question) =>
      (question.options ?? []).flatMap((option) =>
        sets.map((set) => ({ ...set, [question.id]: option })),
      ),
    [fixed],
  )
}

function followUps(feature: Feature): Record<string, string | boolean | string[]> {
  return Object.fromEntries(
    feature.questions
      .filter((question) => question.followUp !== undefined)
      .map((question) => [`${question.id}_followup`, 'admin, editor, user']),
  )
}

const CASES = getAllFeatures().flatMap((feature) =>
  answerSets(feature).map((answers, index) => ({
    name: `${feature.id} #${index + 1}`,
    implementation: new FeatureGenerator(feature, answers, followUps(feature)).generate(),
  })),
)

function emittedStrings(implementation: FeatureImplementation): string[] {
  return [
    implementation.configUpdates,
    implementation.devGuideSection,
    ...implementation.files.map((file) => file.content),
    ...implementation.instructions,
    ...implementation.nextSteps,
    ...Object.entries(implementation.envVars ?? {}).map(([key, value]) => `${key}=${value}`),
  ]
}

function asModule(configUpdates: string): string {
  if (configUpdates.includes('export default config(')) return configUpdates

  const lines = configUpdates.split('\n')
  const imports = lines.filter((line) => line.startsWith('import '))
  const body = lines.filter((line) => !line.startsWith('import '))
  return `${imports.join('\n')}\nconst __lists = {\n${body.join('\n')}\n}`
}

function parseErrors(name: string, source: string): string[] {
  const file = ts.createSourceFile(
    `${name}.tsx`,
    source,
    ts.ScriptTarget.ESNext,
    true,
    ts.ScriptKind.TSX,
  )
  const diagnostics = (file as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics
  return diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '))
}

function listDeclarations(configUpdates: string): string | null {
  const body = configUpdates.includes('export default config(')
    ? listsProperty(configUpdates)
    : configUpdates
        .split('\n')
        .filter((line) => !line.startsWith('import '))
        .join('\n')

  return body !== null && entryCount(body) > 0 ? body : null
}

function entryCount(body: string): number {
  const file = ts.createSourceFile('lists.tsx', `({${body}})`, ts.ScriptTarget.ESNext, true)
  let count = 0
  const visit = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node) && count === 0) count = node.properties.length
    else ts.forEachChild(node, visit)
  }
  ts.forEachChild(file, visit)
  return count
}

function listsProperty(source: string): string | null {
  const file = ts.createSourceFile('config.tsx', source, ts.ScriptTarget.ESNext, true)
  let found: string | null = null

  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'lists' &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      const text = node.initializer.getText(file)
      found = text.slice(1, -1)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)

  return found
}

const cliManifest = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

const RESOLVABLE: ReadonlySet<string> = new Set(
  Object.keys({ ...cliManifest.dependencies, ...cliManifest.devDependencies }),
)

function packageOf(specifier: string): string {
  const segments = specifier.split('/')
  return specifier.startsWith('@') ? segments.slice(0, 2).join('/') : segments[0]
}

function resolvableImports(configUpdates: string): string[] {
  return configUpdates
    .split('\n')
    .filter((line) => line.startsWith('import ') && !line.startsWith('import type '))
    .filter((line) => {
      const specifier = line.match(/from '([^']+)'/)?.[1]
      return specifier !== undefined && RESOLVABLE.has(packageOf(specifier))
    })
}

function boundNames(importLines: string[]): Set<string> {
  return new Set(
    importLines.flatMap((line) =>
      (line.match(/\{([^}]*)\}/)?.[1] ?? '')
        .split(',')
        .map((binding) => binding.split(' as ').pop()?.trim() ?? '')
        .filter(Boolean),
    ),
  )
}

function hostPrelude(importLines: string[]): string {
  const bound = boundNames(importLines)
  const missing = (names: string[]) => names.filter((name) => !bound.has(name))

  return [
    [missing(['list']), '@opensaas/stack-core'] as const,
    [missing(Object.keys(coreFields)), '@opensaas/stack-core/fields'] as const,
  ]
    .filter(([names]) => names.length > 0)
    .map(([names, specifier]) => `import { ${names.join(', ')} } from '${specifier}'`)
    .join('\n')
}

const scratchRoot = mkdtempSync(path.join(packageRoot, 'tests', 'tmp-emitted-'))

afterAll(() => {
  rmSync(scratchRoot, { recursive: true, force: true })
})

async function evaluateLists(
  name: string,
  configUpdates: string,
): Promise<Record<string, unknown>> {
  const body = listDeclarations(configUpdates)
  if (body === null) return {}

  const dir = path.join(scratchRoot, name.replace(/[^a-z0-9]+/gi, '-'))
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'lists.ts')
  const imports = resolvableImports(configUpdates)
  writeFileSync(
    file,
    `${imports.join('\n')}
${hostPrelude(imports)}

export const lists = {
${body}
}
`,
    'utf8',
  )

  const jiti = createJiti(dir, { interopDefault: true, moduleCache: false })
  const module = await jiti.import<{ lists: Record<string, unknown> }>(file)
  return module.lists
}

function withOppositeEnds(declared: Record<string, unknown>): Record<string, ListConfig<TypeInfo>> {
  const lists = { ...declared } as Record<string, ListConfig<TypeInfo>>
  const added: Record<string, ListConfig<TypeInfo>['fields']> = {}

  for (const [listKey, listConfig] of Object.entries(
    declared as Record<string, ListConfig<TypeInfo>>,
  )) {
    for (const [fieldKey, field] of Object.entries(listConfig.fields ?? {})) {
      if (field?.type !== 'relationship') continue
      const ref = (field as { ref?: string }).ref
      const [targetList, targetField] = (ref ?? '').split('.')
      if (!targetList || targetList in lists) continue

      added[targetList] ??= {}
      if (targetField !== undefined) {
        added[targetList][targetField] = coreFields.relationship({
          ref: `${listKey}.${fieldKey}`,
          many: (field as { many?: boolean }).many !== true,
        })
      }
    }
  }

  for (const [listKey, fields] of Object.entries(added)) {
    lists[listKey] = list({ fields }) as ListConfig<TypeInfo>
  }
  return lists
}

function refusals(config: OpenSaasConfig): string[] {
  const messages = [
    ...validateConfigFields(config).map((error) => error.message),
    ...validateNeedsDeclarations(config).map((error) => error.message),
    ...validateDatabaseConfig(config).map((refusal) => refusal.message),
    ...validateRelations(config).map((refusal) => refusal.message),
  ]
  if (messages.length > 0) return messages

  try {
    deriveContract(config)
  } catch (err) {
    return [`deriveContract: ${err instanceof Error ? err.message : String(err)}`]
  }
  return []
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return full.endsWith('.ts') && !full.endsWith('.test.ts') ? [full] : []
  })
}

describe('the code the feature wizard emits', () => {
  it.each(CASES)('parses as TypeScript for $name', ({ name, implementation }) => {
    const sources = [
      asModule(implementation.configUpdates),
      ...implementation.files
        .filter((file) => file.language === 'typescript' || file.language === 'tsx')
        .map((file) => file.content),
    ]

    expect(sources.flatMap((source, index) => parseErrors(`${name}-${index}`, source))).toEqual([])
  })

  it.each(CASES.filter(({ name }) => name.startsWith('authentication')))(
    'emits a real sign-out and tells the reader to wire it for $name',
    ({ implementation }) => {
      const actions = implementation.files.find((file) => file.path === 'lib/actions/auth.ts')

      expect(actions?.content).toContain('export async function signOutAction(): Promise<void>')
      expect(actions?.content).toContain(
        "signOutAndConfirm(auth, await headers())\n  redirect(logoutUrl ?? '/sign-in')",
      )
      expect(actions?.content).toContain("import { redirect } from 'next/navigation'")
      expect(implementation.nextSteps.join('\n')).toContain('onSignOut={signOutAction}')
    },
  )

  it.each(CASES)('names no dead config key or command for $name', ({ implementation }) => {
    const offenders = emittedStrings(implementation).flatMap((emitted) =>
      DEAD_SURFACE.flatMap(({ pattern, fix }) =>
        (emitted.match(pattern) ?? []).map((hit) => `${hit} — ${fix}`),
      ),
    )

    expect(offenders).toEqual([])
  })

  it.each(CASES)(
    'loads — passes the CLI’s pre-write validation for $name',
    async ({ name, implementation }) => {
      const declared = await evaluateLists(name, implementation.configUpdates)
      if (Object.keys(declared).length === 0) {
        expect(listDeclarations(implementation.configUpdates)).toBeNull()
        return
      }

      expect(
        Object.entries(declared)
          .filter(
            ([, value]) => !(typeof value === 'object' && value !== null && 'fields' in value),
          )
          .map(([key]) => `lists.${key} is not a list({ … })`),
      ).toEqual([])

      const config = (await defineConfig({
        db: { provider: 'postgresql' },
        lists: withOppositeEnds(declared),
      })) as OpenSaasConfig

      expect(refusals(config)).toEqual([])
    },
  )

  it('declares the Postgres-only db block', () => {
    for (const { name, implementation } of CASES) {
      if (!name.startsWith('authentication')) continue
      expect(implementation.configUpdates).toContain("db: {\n    provider: 'postgresql',\n  }")
    }
  })

  it('opts the blog Post list into db.timestamps, so createdAt exists whether or not post-status is enabled (#1316)', async () => {
    const blogFeature = getAllFeatures().find((feature) => feature.id === 'blog')
    if (blogFeature === undefined) throw new Error('the blog feature is missing from the catalog')

    for (const postStatus of [true, false]) {
      const implementation = new FeatureGenerator(
        blogFeature,
        {
          'content-editor': 'Plain text editor',
          'post-status': postStatus,
          taxonomy: [],
          'post-fields': [],
        },
        {},
      ).generate()

      expect(implementation.configUpdates).toContain('db: { timestamps: true },')

      const declared = await evaluateLists(
        `blog-status-${String(postStatus)}`,
        implementation.configUpdates,
      )
      const config = (await defineConfig({
        db: { provider: 'postgresql' },
        lists: withOppositeEnds(declared),
      })) as OpenSaasConfig

      expect(refusals(config)).toEqual([])
      expect((config.lists.Post as ListConfig<TypeInfo>).db?.timestamps).toBe(true)
    }
  })
})

function withoutKeystoneBeforeHalves(text: string): string {
  return text.replace(/^[ \t]*\/\/ Before\b[\s\S]*?(?=^[ \t]*\/\/ After\b)/gm, '')
}

describe('the guidance the MCP server serves', () => {
  it('names no dead config key or command outside the Keystone before/after diff', () => {
    const offenders = sourceFiles(mcpSrc).flatMap((file) => {
      const text = withoutKeystoneBeforeHalves(readFileSync(file, 'utf8'))
      return DEAD_SURFACE.flatMap(({ pattern, fix }) =>
        (text.match(pattern) ?? []).map((hit) => `${path.relative(mcpSrc, file)}: ${hit} — ${fix}`),
      )
    })

    expect(offenders).toEqual([])
  })
})
