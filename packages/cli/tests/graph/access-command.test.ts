import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const packageRoot = path.resolve(import.meta.dirname, '..', '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const app = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'graph-access-'))

const CONFIG = `
const seen = process.env.GREETING_FROM_ENV_FILE
export default Promise.resolve({
  db: { provider: 'postgresql' },
  lists: {
    Post: {
      fields: { title: { type: 'text', access: { read: () => seen === 'hello' } } },
      access: {
        operation: {
          query: ({ session }) => session !== null,
          update: () => { setInterval(() => {}, 1000); return true },
        },
      },
    },
  },
})
`

const PEOPLE = `
export default [
  { name: 'Member', description: 'Signed in', session: { userId: 'secret-id' } },
  { name: 'Visitor', description: 'Signed out', session: null },
]
`

function graphAccess(args: string[], cwd = app, env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [cliEntry, 'graph', 'access', ...args], {
    cwd,
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: '', ...env },
    timeout: 20_000,
  })
}

beforeAll(() => {
  fs.writeFileSync(path.join(app, 'opensaas.config.ts'), CONFIG)
  fs.writeFileSync(path.join(app, '.env'), 'GREETING_FROM_ENV_FILE=hello\n')
  fs.writeFileSync(path.join(app, 'people.ts'), PEOPLE)
})

afterAll(() => {
  fs.rmSync(app, { recursive: true, force: true })
})

describe('opensaas graph access', { timeout: 30_000 }, () => {
  test('prints what each person in the file can do, never their session', () => {
    const result = graphAccess(['people.ts'])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    const report = JSON.parse(result.stdout)
    expect(report.version).toBe(1)
    expect(report.people).toEqual([
      { name: 'Member', description: 'Signed in' },
      { name: 'Visitor', description: 'Signed out' },
    ])
    expect(report.answers).toHaveLength(10)
    expect(report.answers).toContainEqual({
      list: 'Post',
      field: null,
      operation: 'query',
      person: 'Visitor',
      answer: 'no',
    })
    expect(report.answers).toContainEqual({
      list: 'Post',
      field: 'title',
      operation: 'read',
      person: 'Member',
      answer: 'yes',
    })
    expect(result.stdout).not.toContain('secret-id')
  })

  test('--out writes the same bytes to a file and says what it asked', () => {
    const out = path.join(app, 'access.json')
    const result = graphAccess(['people.ts', '--out', out])
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toBe(`10 answers about 2 people and 1 list -> ${out}\n`)
    expect(fs.readFileSync(out, 'utf-8')).toBe(graphAccess(['people.ts']).stdout)
  })

  test('gives the same bytes in any time zone, wherever the zone was set', () => {
    const zoned = fs.mkdtempSync(path.join(app, 'zoned-'))
    fs.writeFileSync(path.join(zoned, 'people.ts'), PEOPLE)
    fs.writeFileSync(
      path.join(zoned, 'opensaas.config.ts'),
      `
const zoneOnLoad = Intl.DateTimeFormat().resolvedOptions().timeZone
export default {
  db: { provider: 'postgresql' },
  lists: {
    Post: {
      fields: { title: { type: 'text' } },
      access: {
        operation: {
          query: () => {
            const midnight = new Date()
            midnight.setHours(0, 0, 0, 0)
            return { publishedAt: { gte: midnight }, zone: { equals: zoneOnLoad } }
          },
        },
      },
    },
  },
}
`,
    )
    const inMelbourne = graphAccess(['people.ts'], zoned, { TZ: 'Australia/Melbourne' })
    expect(inMelbourne.stderr).toBe('')
    expect(JSON.parse(inMelbourne.stdout).answers[0].filter).toEqual({
      publishedAt: { gte: 'today' },
      zone: { equals: 'UTC' },
    })
    fs.writeFileSync(path.join(zoned, '.env'), 'TZ=America/New_York\n')
    const inNewYork = graphAccess(['people.ts'], zoned)
    expect(inNewYork.stdout).toBe(inMelbourne.stdout)
  })

  test('refuses a missing config or people file by name', () => {
    const missing = graphAccess(['nobody.ts'])
    expect(missing.status).toBe(1)
    expect(missing.stderr).toBe('No such people file: nobody.ts\n')
    const empty = fs.mkdtempSync(path.join(app, 'empty-'))
    fs.writeFileSync(path.join(empty, 'people.ts'), PEOPLE)
    const configless = graphAccess(['people.ts'], empty)
    expect(configless.status).toBe(1)
    expect(configless.stderr).toContain('No opensaas.config.ts in')
  })

  test.each([
    ['{}', 'must export a list of people as its default export'],
    ['[]', 'must name at least one person'],
    [
      '[{ name: "", description: "x", session: null }]',
      'person 0: name must be a non-empty string',
    ],
    ['[{ name: "A", session: null }]', 'person 0 (A): description must be a non-empty string'],
    [
      '[{ name: "A", description: "x" }]',
      'person 0 (A): session must be an object, or null for someone signed out',
    ],
    [
      '[{ name: "A", description: "x", session: null }, { name: "A", description: "y", session: null }]',
      'person 1 (A): the name is already taken',
    ],
    [
      '[{ name: "A", description: "x", session: null, role: "admin" }]',
      'person 0 (A): role is not a known field',
    ],
  ])('refuses a people file exporting %s', (exported, message) => {
    fs.writeFileSync(path.join(app, 'bad.ts'), `export default ${exported}\n`)
    const result = graphAccess(['bad.ts'])
    expect(result.status).toBe(1)
    expect(result.stderr).toBe(`bad.ts ${message}\n`)
  })
})
