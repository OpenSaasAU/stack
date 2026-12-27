import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { runScenarios, scenarioFingerprint } from '@opensaas/stack-core/scenarios'
import { createTestDatabase } from '@opensaas/stack-core/testing'
import type { GraphPublishPayload, ScenarioReport } from '../../src/graph/index.js'
import { changing } from './fixtures/bookings/booking.scenarios.js'
import bookingsConfig from './fixtures/bookings/opensaas.config.js'
import { reading } from './fixtures/library/loan.scenarios.js'
import libraryConfig from './fixtures/library/opensaas.config.js'
import { startStore, type FakeStore } from './fake-store.js'
import { runCli } from './run-cli.js'

const packageRoot = path.resolve(import.meta.dirname, '..', '..')
const fixtures = path.join(import.meta.dirname, 'fixtures')
const patterns = path.join(packageRoot, 'tests', 'graph', 'fixtures', 'patterns')

let scratch: string
let results: string
let graphFile: string
let store: FakeStore

beforeAll(async () => {
  store = await startStore()
})
afterAll(() => store.close())

beforeEach(() => {
  scratch = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'scenarios-publish-'))
  results = path.join(scratch, 'results')
  graphFile = path.join(scratch, 'graph.json')
  fs.writeFileSync(graphFile, JSON.stringify({ version: 1, nodes: [], edges: [] }))
  fs.mkdirSync(path.join(scratch, 'node_modules', '@opensaas'), { recursive: true })
  fs.symlinkSync(
    path.resolve(packageRoot, '..', 'core'),
    path.join(scratch, 'node_modules', '@opensaas', 'stack-core'),
  )
  store.received.length = 0
})
afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(scratch, { recursive: true, force: true })
})

function publish(args: string[], cwd = scratch) {
  return runCli(['graph', 'publish', graphFile, patterns, ...args], cwd, {
    OPENSAAS_GRAPH_PUBLISH_URL: store.url,
    OPENSAAS_GRAPH_PUBLISH_TOKEN: 'publish-token',
    GITHUB_REPOSITORY: 'acme/widgets',
    GITHUB_SHA: 'a'.repeat(40),
  })
}

function sentScenarios(): ScenarioReport | undefined {
  const [request] = store.received
  const { scenarios }: Pick<GraphPublishPayload, 'scenarios'> = Object(request.body)
  return scenarios
}

function tableFile(name: string, then = 'refused'): string {
  return `
import { defineScenarios } from '@opensaas/stack-core/scenarios'
export default defineScenarios({
  name: ${JSON.stringify(name)},
  action: 'acts',
  people: ['member'],
  facts: {},
  outcomes: ['done', 'refused'],
  rows: [{ when: {}, then: ${JSON.stringify(then)} }],
})
`
}

describe('graph publish --scenarios', { timeout: 60_000 }, () => {
  test('without the flag the payload has no scenarios key', async () => {
    expect((await publish([])).status).toBe(0)
    expect(store.received[0].body).not.toHaveProperty('scenarios')
  })

  test('sends the tables of two apps whose sessions differ, each with the result of its real run', async () => {
    vi.stubEnv('OPENSAAS_SCENARIO_RESULTS', results)
    const bookings = await createTestDatabase(await bookingsConfig)
    const library = await createTestDatabase(await libraryConfig)
    try {
      const members = { holder: { userId: 'u1' }, other: { userId: 'u2' }, nobody: null }
      await runScenarios(changing, async ({ person, state }) => {
        const sudo = bookings.context().sudo()
        const booking = await sudo.db.Booking.create({ data: { holder: 'u1', note: '', state } })
        const changed = await bookings.context(members[person]).db.Booking.update({
          where: { id: booking?.id },
          data: { note: 'later' },
        })
        return changed === null ? 'refused' : 'changed'
      })

      const staff = { desk: { desk: true, branch: 'north' }, reader: { card: 7 } }
      const seeing = runScenarios(reading, async ({ person, branch }) => {
        const sudo = library.context().sudo()
        const loan = await sudo.db.Loan.create({
          data: { branch: branch === 'theirs' ? 'north' : 'south', title: 'Atlas' },
        })
        const row = await library
          .context(staff[person])
          .db.Loan.where({ id: { equals: String(loan?.id) } })
          .first()
        return row === null ? 'hidden' : 'seen'
      })
      await expect(seeing).rejects.toThrow('1 of 4 cases disagree')
    } finally {
      await bookings.close()
      await library.close()
    }

    const args = ['--scenario-results', results, '--scenarios', '**/*.scenarios.ts']
    const sent = await publish(args, fixtures)
    expect(sent.stderr).not.toContain('scenario')
    expect(sent.status).toBe(0)
    expect(sent.stdout).toContain(' and 2 scenario tables for acme/widgets@')
    expect(sentScenarios()).toEqual({
      version: 1,
      tables: [
        {
          name: 'Changing a booking',
          action: 'changes the note on the booking',
          people: [
            { value: 'holder', label: 'Its holder' },
            { value: 'other', label: 'Another member' },
            { value: 'nobody', label: 'Signed out' },
          ],
          facts: {
            state: [
              { value: 'held', label: 'Held' },
              { value: 'confirmed', label: 'Confirmed' },
            ],
          },
          factLabels: { state: 'Booking state' },
          outcomes: ['changed', 'refused'],
          rows: [
            { when: { person: ['holder'], state: ['held'] }, then: 'changed' },
            { when: { person: ['holder'], state: ['confirmed'] }, then: 'refused' },
            { when: { person: ['other', 'nobody'] }, then: 'refused' },
          ],
          fingerprint: scenarioFingerprint(changing),
          result: { cases: 6, disagree: [] },
        },
        expect.objectContaining({
          name: 'Seeing a loan',
          result: {
            cases: 4,
            disagree: [
              {
                person: 'desk',
                given: { branch: 'another' },
                expected: 'seen',
                actual: 'hidden',
                sentence: 'desk, another: expected seen, but it was hidden.',
              },
            ],
          },
        }),
      ],
    })

    const again = await publish(args, fixtures)
    expect(again.status).toBe(0)
    expect(store.received[1].body).toEqual(store.received[0].body)
  })

  test('sends a table with no result, or a result for another fingerprint, as not run', async () => {
    fs.writeFileSync(path.join(scratch, 'b.scenarios.ts'), tableFile('Never run'))
    fs.writeFileSync(path.join(scratch, 'a.scenarios.ts'), tableFile('Changed since'))
    fs.mkdirSync(results)
    fs.writeFileSync(
      path.join(results, 'changed.json'),
      JSON.stringify({
        version: 1,
        name: 'Changed since',
        fingerprint: 'f'.repeat(64),
        cases: 1,
        disagree: [],
      }),
    )
    const sent = await publish(['--scenarios', '*.scenarios.ts', '--scenario-results', 'results'])
    expect(sent.status).toBe(0)
    expect(sentScenarios()?.tables.map(({ name, result }) => [name, result])).toEqual([
      ['Changed since', null],
      ['Never run', null],
    ])
    expect(sent.stderr).toContain('Changed since: its result is for another version of the table')
    expect(sent.stderr).toContain('Never run: no result')
  })

  test('without a results folder every table is not run', async () => {
    fs.writeFileSync(path.join(scratch, 'a.scenarios.ts'), tableFile('A'))
    expect((await publish(['--scenarios', '*.scenarios.ts'])).status).toBe(0)
    expect(sentScenarios()?.tables).toMatchObject([{ name: 'A', result: null }])
  })

  test('sends an empty list, with a warning, when the glob matches no file', async () => {
    const sent = await publish(['--scenarios', '*.scenarios.ts'])
    expect(sent.status).toBe(0)
    expect(sent.stderr).toContain('*.scenarios.ts: no scenario tables')
    expect(sentScenarios()).toEqual({ version: 1, tables: [] })
  })

  test('counts a table two files export once', async () => {
    fs.writeFileSync(path.join(scratch, 'a.scenarios.ts'), tableFile('A'))
    fs.writeFileSync(
      path.join(scratch, 'b.scenarios.ts'),
      `export { default as again } from './a.scenarios'\n`,
    )
    expect((await publish(['--scenarios', '*.scenarios.ts'])).status).toBe(0)
    expect(sentScenarios()?.tables).toHaveLength(1)
  })

  test.each([
    [
      'two tables with one name',
      { 'a.scenarios.ts': tableFile('Same'), 'b.scenarios.ts': tableFile('Same', 'done') },
      'Two scenario tables are named "Same": a.scenarios.ts and b.scenarios.ts',
    ],
    [
      'a file that exports no table',
      { 'a.scenarios.ts': 'export const nothing = 1\n' },
      'a.scenarios.ts exports no scenario table',
    ],
    [
      'a table that does not hold together',
      { 'a.scenarios.ts': tableFile('Broken', 'typo') },
      'a.scenarios.ts: Scenario table "Broken": row 1: "typo" is not an outcome',
    ],
    [
      'a results file that is not one',
      { 'a.scenarios.ts': tableFile('A'), 'results/a.json': '{"version":1,"name":"A"}' },
      'is not a file `runScenarios` wrote',
    ],
  ])('refuses %s, and sends nothing', async (_, files, message) => {
    fs.mkdirSync(results)
    for (const [file, text] of Object.entries(files)) {
      fs.writeFileSync(path.join(scratch, file), text)
    }
    const refused = await publish([
      '--scenarios',
      '*.scenarios.ts',
      '--scenario-results',
      'results',
    ])
    expect(refused.stderr).toContain(message)
    expect(refused.status).toBe(1)
    expect(store.received).toHaveLength(0)
  })

  test('refuses --scenario-results without --scenarios', async () => {
    const refused = await publish(['--scenario-results', 'results'])
    expect(refused.status).toBe(1)
    expect(refused.stderr).toContain('--scenario-results needs --scenarios')
  })
})
