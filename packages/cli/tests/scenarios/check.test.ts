import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { startStore, type FakeStore } from './fake-store.js'
import { runCli } from './run-cli.js'

const HEAD = 'b'.repeat(40)
const LINK = 'https://store.example/scenarios/7'
const fixtures = path.join(import.meta.dirname, 'fixtures')

let scratch: string
let store: FakeStore

beforeAll(async () => {
  store = await startStore()
  scratch = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'scenarios-check-'))
})
afterAll(async () => {
  await store.close()
  fs.rmSync(scratch, { recursive: true, force: true })
})
beforeEach(() => {
  store.received.length = 0
  store.answer = { status: 200, body: '{}' }
  for (const file of ['comment.md', 'status.json', 'event.json']) {
    fs.rmSync(path.join(scratch, file), { force: true })
  }
})

const statusFile = () => path.join(scratch, 'status.json')
const commentFile = () => path.join(scratch, 'comment.md')
const comment = () => fs.readFileSync(commentFile(), 'utf-8')
const status = (): unknown => JSON.parse(fs.readFileSync(statusFile(), 'utf-8'))

function scenarios(args: string[], env: Record<string, string> = {}) {
  return runCli(['scenarios', 'check', ...args], fixtures, {
    OPENSAAS_SCENARIOS_URL: store.url,
    OPENSAAS_SCENARIOS_TOKEN: 'check-token',
    GITHUB_REPOSITORY: 'acme/widgets',
    ...env,
  })
}

const PULL = ['--pull-request', '12', '--commit', HEAD]

function check(args: string[] = [], env: Record<string, string> = {}) {
  return scenarios(
    ['**/*.scenarios.ts', ...PULL, '--out', commentFile(), '--status', statusFile(), ...args],
    env,
  )
}

type Answered = Record<string, unknown>

const unchanged = (name: string): Answered => ({ name, answer: 'unchanged' })
const booking = (extra: Answered): Answered => ({ name: 'Changing a booking', ...extra })

function storeAnswers(...tables: Answered[]): void {
  store.answer = { status: 200, body: JSON.stringify({ version: 1, tables }) }
}

const CHANGES = [
  { case: 'Its holder, Confirmed', before: 'refused', after: 'changed' },
  { case: 'Signed out, Held', before: null, after: 'refused' },
  { case: 'Guest, Held', before: 'refused', after: null },
]

describe('opensaas scenarios check', { timeout: 60_000 }, () => {
  test('posts every table with the repository, pull request and commit, and its own token', async () => {
    storeAnswers(unchanged('Changing a booking'), unchanged('Seeing a loan'))
    const result = await check()
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    const [{ headers, body }] = store.received
    expect(headers.authorization).toBe('Bearer check-token')
    expect(body).toMatchObject({
      version: 1,
      repository: 'acme/widgets',
      pullRequest: 12,
      commit: HEAD,
      state: 'open',
      tables: [{ name: 'Changing a booking' }, { name: 'Seeing a loan' }],
    })
    expect(body).not.toHaveProperty('tables.0.result')
    expect(body).toHaveProperty('tables.0.fingerprint')
  })

  test('reads the pull request and its head commit from the GitHub event', async () => {
    storeAnswers(unchanged('Changing a booking'), unchanged('Seeing a loan'))
    const event = path.join(scratch, 'event.json')
    fs.writeFileSync(event, JSON.stringify({ pull_request: { number: 34, head: { sha: HEAD } } }))
    const result = await scenarios(['**/*.scenarios.ts'], {
      GITHUB_EVENT_PATH: event,
      GITHUB_SHA: 'c'.repeat(40),
    })
    expect(result.status).toBe(0)
    expect(store.received[0].body).toMatchObject({ pullRequest: 34, commit: HEAD })
  })

  test('succeeds when nothing accepted changes', async () => {
    storeAnswers(unchanged('Changing a booking'), unchanged('Seeing a loan'))
    await check()
    expect(status()).toEqual({
      state: 'success',
      description: 'No accepted scenario changes',
      link: null,
      changed: false,
    })
    expect(comment()).toBe(
      '<!-- opensaas-scenarios-check -->\n### Accepted scenarios\n\nThis change alters no accepted scenario.\n',
    )
  })

  test('waits, showing old and new outcomes side by side and the link to accept them', async () => {
    storeAnswers(
      booking({ answer: 'waiting', link: LINK, changes: CHANGES }),
      unchanged('Seeing a loan'),
    )
    const result = await check()
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('pending: 1 scenario table needs a yes')
    expect(status()).toEqual({
      state: 'pending',
      description: '1 scenario table needs a yes',
      link: LINK,
      changed: true,
    })
    expect(comment()).toBe(
      [
        '<!-- opensaas-scenarios-check -->',
        '### Accepted scenarios: 1 scenario table needs a yes',
        '',
        '#### Changing a booking',
        '',
        `**[Accept or refuse these scenarios](<${LINK}>)**`,
        '',
        '| Case | Accepted now | This change |',
        '| --- | --- | --- |',
        '| Its holder, Confirmed | refused | changed |',
        '| Signed out, Held | _not there_ | refused |',
        '| Guest, Held | refused | _removed_ |',
        '',
      ].join('\n'),
    )
  })

  test('succeeds once every changed table is accepted, and still shows the change', async () => {
    storeAnswers(
      booking({ answer: 'accepted', link: LINK, changes: CHANGES }),
      unchanged('Seeing a loan'),
    )
    await check()
    expect(status()).toEqual({
      state: 'success',
      description: 'Every changed scenario table is accepted',
      link: LINK,
      changed: true,
    })
    expect(comment()).toContain('These scenarios are accepted for this change.')
    expect(comment()).toContain('| Its holder, Confirmed | refused | changed |')
  })

  test('fails when one table is refused, even while another waits, and shows the note', async () => {
    storeAnswers(
      { name: 'Seeing a loan', answer: 'waiting', link: `${LINK}1`, changes: CHANGES },
      booking({ answer: 'refused', link: LINK, note: 'Holders ask first', changes: CHANGES }),
    )
    await check()
    expect(status()).toEqual({
      state: 'failure',
      description: '1 scenario table was refused',
      link: LINK,
      changed: true,
    })
    expect(comment()).toContain('Refused: Holders ask first')
    expect(comment().indexOf('Changing a booking')).toBeLessThan(comment().indexOf('Seeing a loan'))
  })

  test('shows an accepted table the change no longer has', async () => {
    storeAnswers(unchanged('Changing a booking'), unchanged('Seeing a loan'), {
      name: 'Deleting a booking',
      answer: 'waiting',
      link: LINK,
      changes: [{ case: 'Its holder', before: 'deleted', after: null }],
    })
    await check()
    expect(status()).toMatchObject({ state: 'pending' })
    expect(comment()).toContain('| Its holder | deleted | _removed_ |')
  })

  test('says so when only the wording of a table changed', async () => {
    storeAnswers(
      booking({ answer: 'waiting', link: LINK, changes: [] }),
      unchanged('Seeing a loan'),
    )
    await check()
    expect(comment()).toContain('Every outcome is the same. Only the wording changed.')
  })

  test('still asks when the change has no table file left', async () => {
    storeAnswers()
    const result = await scenarios(['nothing/*.scenarios.ts', ...PULL])
    expect(result.status).toBe(0)
    expect(store.received[0].body).toMatchObject({ tables: [] })
  })

  test('shortens a long list of changes and says how many are left out', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      case: `Case ${index}`,
      before: 'refused',
      after: 'changed',
    }))
    storeAnswers(
      booking({ answer: 'waiting', link: LINK, changes: many }),
      unchanged('Seeing a loan'),
    )
    await check()
    expect(comment()).toContain('| Case 49 |')
    expect(comment()).not.toContain('| Case 50 |')
    expect(comment()).toContain('And 10 more cases.')
  })

  test('text from the store cannot add Markdown, HTML, a mention or a table row', async () => {
    const hostile =
      '**x** [y](http://z.example) <img src=q> @acme #12 | a\n## b `c` www.evil.example'
    storeAnswers(
      booking({
        answer: 'refused',
        note: hostile,
        link: 'https://store.example/a?b=<c>&d=(e)',
        changes: [{ case: hostile, before: hostile, after: hostile }],
      }),
      unchanged('Seeing a loan'),
    )
    await check()
    const lines = comment().split('\n')
    const [row] = lines.filter((line) => line.startsWith('| ') && line.includes('evil'))
    expect(row.match(/\|/g)).toHaveLength(4)
    expect(row).not.toMatch(/[*[\]()<>`_]|www\.|:\/\//)
    expect(row).toContain('&#64;&#8203;acme &#35;&#8203;12')
    expect(lines.filter((line) => line.startsWith('#'))).toHaveLength(2)
    expect(lines.find((line) => line.startsWith('Refused: '))).not.toMatch(/[*[\]()<>`]/)
    expect(comment()).toContain('(<https://store.example/a?b=%3Cc%3E&amp;d=(e)>)')
  })

  test.each([
    ['an error status', { status: 503, body: 'down' }, 'the store answered 503'],
    ['something that is not JSON', { status: 200, body: '<html>' }, 'could not be read'],
    [
      'an answer it does not know',
      { status: 200, body: JSON.stringify({ version: 1, tables: [booking({ answer: 'fine' })] }) },
      'could not be read',
    ],
    [
      'no answer for a table that was sent',
      {
        status: 200,
        body: JSON.stringify({ version: 1, tables: [unchanged('Changing a booking')] }),
      },
      'could not be read',
    ],
    [
      'a waiting table with a link that is not a web address',
      {
        status: 200,
        body: JSON.stringify({
          version: 1,
          tables: [
            booking({ answer: 'waiting', link: 'javascript:alert(1)', changes: [] }),
            unchanged('Seeing a loan'),
          ],
        }),
      },
      'could not be read',
    ],
  ])('stays pending on %s', async (_, answer, reason) => {
    store.answer = answer
    const result = await check()
    expect(result.status).toBe(0)
    expect(result.stderr).toContain(reason)
    expect(status()).toEqual({
      state: 'pending',
      description: 'The scenario store could not be asked. Run this check again.',
      link: null,
      changed: false,
    })
    expect(comment()).toContain('The scenario store could not be asked, so nothing was compared.')
  })

  test('stays pending when the store cannot be reached', async () => {
    const gone = await startStore()
    await gone.close()
    const result = await check([], { OPENSAAS_SCENARIOS_URL: gone.url })
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('ECONNREFUSED')
    expect(status()).toMatchObject({ state: 'pending' })
  })

  test('--closed tells the store the pull request closed, and sends no table', async () => {
    const result = await scenarios(['--closed', ...PULL])
    expect(result.status).toBe(0)
    expect(store.received[0].body).toEqual({
      version: 1,
      repository: 'acme/widgets',
      pullRequest: 12,
      commit: HEAD,
      state: 'closed',
      tables: [],
    })
  })

  test('--closed fails when the store does not take it', async () => {
    store.answer = { status: 500, body: '' }
    const result = await scenarios(['--closed', ...PULL])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('the store answered 500')
  })

  test.each([
    ['no URL', PULL, { OPENSAAS_SCENARIOS_URL: '' }, 'OPENSAAS_SCENARIOS_URL'],
    [
      'only a publish token',
      PULL,
      { OPENSAAS_SCENARIOS_TOKEN: '', OPENSAAS_GRAPH_PUBLISH_TOKEN: 'p' },
      'OPENSAAS_SCENARIOS_TOKEN',
    ],
    ['no pull request', ['--commit', HEAD], {}, '--pull-request'],
    ['no commit', ['--pull-request', '12'], { GITHUB_SHA: HEAD }, '--commit'],
    ['a pull request that is not a number', ['--pull-request', 'x', '--commit', HEAD], {}, 'got x'],
  ])('refuses %s, and sends nothing', async (_, args, env, message) => {
    const result = await scenarios(['**/*.scenarios.ts', ...args], env)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(message)
    expect(store.received).toHaveLength(0)
  })

  test('refuses to run with neither a glob nor --closed', async () => {
    const result = await scenarios(PULL)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Name the scenario files')
  })
})
