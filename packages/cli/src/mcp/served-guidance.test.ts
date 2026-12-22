import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const mcpSrc = import.meta.dirname
const cliSrc = path.resolve(mcpSrc, '..')
const recipes = path.resolve(cliSrc, '../recipes')

const DEAD_SURFACE: Array<{ pattern: RegExp; fix: string }> = [
  { pattern: /prismaClientConstructor/g, fix: 'the runtime builds its own client' },
  { pattern: /@prisma\/adapter-[a-z0-9-]+/g, fix: 'driver adapters are gone' },
  {
    pattern: /provider:\s*'(?!postgresql'|openai')[a-z0-9]+'/g,
    fix: "db.provider is 'postgresql' only",
  },
  { pattern: /\bdb:push\b/g, fix: '`opensaas dev` reconciles; `opensaas db update` promotes' },
  {
    pattern: /\bprisma db push\b/g,
    fix: '`opensaas dev` reconciles; `opensaas db update` promotes',
  },
]

const CAMEL_DB_KEY = /context\.db\.[a-z][A-Za-z0-9]*/g

function filesIn(dir: string, wanted: (file: string) => boolean): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(wanted)
    .map((file) => path.join(dir, file))
}

const isSource = (file: string) => file.endsWith('.ts') && !file.endsWith('.test.ts')
const isRecipe = (file: string) => file.endsWith('.md')

function withoutKeystoneBeforeHalves(text: string): string {
  return text.replace(/^[ \t]*\/\/ Before\b[\s\S]*?(?=^[ \t]*\/\/ After\b)/gm, '')
}

describe('the guidance the CLI serves to an agent', () => {
  it('names no dead config key or command outside the Keystone before/after diff', () => {
    const files = [...filesIn(mcpSrc, isSource), ...filesIn(recipes, isRecipe)]
    const offenders = files.flatMap((file) => {
      const text = withoutKeystoneBeforeHalves(readFileSync(file, 'utf8'))
      return DEAD_SURFACE.flatMap(({ pattern, fix }) =>
        (text.match(pattern) ?? []).map((hit) => `${path.basename(file)}: ${hit} — ${fix}`),
      )
    })

    expect(offenders).toEqual([])
  })

  it('spells every context.db key as the PascalCase list key', () => {
    const files = [...filesIn(cliSrc, isSource), ...filesIn(recipes, isRecipe)]
    const offenders = files.flatMap((file) =>
      (readFileSync(file, 'utf8').match(CAMEL_DB_KEY) ?? []).map(
        (hit) => `${path.basename(file)}: ${hit}`,
      ),
    )

    expect(offenders).toEqual([])
  })
})
