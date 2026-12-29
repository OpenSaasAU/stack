import { spawn, spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, expectTypeOf, test } from 'vitest'
import {
  DEFAULT_HUB_THRESHOLD,
  DEFAULT_REPO_WIDE_THRESHOLD,
  buildPublishPayload,
  buildPublishRules,
  collapseAppliesTo,
  repositoryFanIn,
  type AccessReport,
  type EslintConfig,
  type Graph,
  type GraphEdge,
  type GraphPublishPayload,
  type GraphPublishRule,
  type Guard,
  type ResolutionKind,
  type RuleClass,
  type RulesFileEntry,
  type ScenarioReport,
} from '../../src/graph/index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.resolve(here, '..', '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-publish-'))
const repo = path.join(scratch, 'repo')
const eslintRepo = path.join(scratch, 'eslint-repo')
const patterns = path.join(scratch, 'patterns')
const graphFile = path.join(scratch, 'graph.json')
const testedRepo = path.join(scratch, 'tested-repo')
const testedGraphFile = path.join(scratch, 'tested-graph.json')
const loadLog = path.join(scratch, 'loaded.log')
const hook = path.join(scratch, 'record-loads.mjs')

const RECORD_LOADS = `
import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    appendFileSync(process.env.GRAPH_LOAD_LOG, resolved.url + '\\n')
    return resolved
  },
})
`

const COMMIT = 'a'.repeat(40)

const EXPECTED_PATTERNS = [
  {
    name: 'client-builtins',
    description: 'A client module reaches no Node builtin',
    exemplars: ['apps/web/src/safe.ts'],
    violations: [
      {
        file: 'apps/web/src/main.ts',
        chain: [
          'apps/web/src/main.ts',
          'libs/kit/src/index.ts',
          'libs/kit/src/format.ts',
          'node:fs',
        ],
        reason: 'reaches builtin node:fs',
      },
    ],
    guards: [],
  },
  {
    name: 'server-actions',
    description: 'Every server action module lives under lib/',
    exemplars: ['apps/web/src/lib/actions.ts'],
    violations: [],
    guards: [],
  },
]

interface Received {
  method: string | undefined
  url: string | undefined
  headers: IncomingHttpHeaders
  raw: Buffer
  body: string
}

interface IndexedEdge {
  resolution: string
  names: string[]
  typeOnly: boolean
}

interface IndexedGraph {
  version: 1
  nodes: unknown[]
  edges: IndexedEdge[]
}

function readIndexedGraph(): IndexedGraph {
  const parsed: IndexedGraph = JSON.parse(fs.readFileSync(graphFile, 'utf-8'))
  return parsed
}

function bodyText(headers: IncomingHttpHeaders, raw: Buffer): string {
  return (headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw).toString('utf-8')
}

let server: Server
let baseUrl: string

function withoutSkipped(stderr: string): string {
  return stderr
    .split('\n')
    .filter((line) => !line.startsWith('skipped '))
    .join('\n')
}

function publishEnv(): Record<string, string> {
  return {
    OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
    OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
    GITHUB_REPOSITORY: 'acme/widgets',
    GITHUB_SHA: COMMIT,
  }
}
let received: Received[] = []
let respondWith: { status: number; body: string } = { status: 201, body: '{"ok":true}' }

interface RunResult {
  status: number | null
  stdout: string
  stderr: string
}

function publish(
  args: string[],
  env: Record<string, string> = {},
  cwd: string = repo,
  graph: string = graphFile,
): Promise<RunResult> {
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.startsWith('OPENSAAS_GRAPH_PUBLISH_') && !key.startsWith('GITHUB_'),
    ),
  )
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        '--import',
        pathToFileURL(hook).href,
        cliEntry,
        'graph',
        'publish',
        graph,
        patterns,
        ...args,
      ],
      {
        cwd,
        env: { ...inherited, DATABASE_URL: '', GRAPH_LOAD_LOG: loadLog, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', reject)
    child.on('close', (status) => resolve({ status, stdout, stderr }))
  })
}

beforeAll(async () => {
  expect(fs.existsSync(path.join(packageRoot, 'dist', 'index.js'))).toBe(true)
  fs.cpSync(path.join(here, 'fixtures', 'workspace'), repo, { recursive: true })
  fs.cpSync(path.join(here, 'fixtures', 'patterns'), patterns, { recursive: true })
  fs.writeFileSync(hook, RECORD_LOADS)
  fs.cpSync(path.join(here, 'fixtures', 'workspace'), eslintRepo, { recursive: true })
  fs.cpSync(path.join(here, 'fixtures', 'eslint'), eslintRepo, { recursive: true })
  const indexed = spawnSync(process.execPath, [
    cliEntry,
    'graph',
    'index',
    repo,
    '--out',
    graphFile,
  ])
  expect(indexed.status).toBe(0)
  fs.cpSync(path.join(here, 'fixtures', 'workspace'), testedRepo, { recursive: true })
  fs.cpSync(path.join(here, 'fixtures', 'tested'), testedRepo, { recursive: true })
  fs.cpSync(path.join(here, 'fixtures', 'eslint'), testedRepo, { recursive: true })
  const testedIndexed = spawnSync(process.execPath, [
    cliEntry,
    'graph',
    'index',
    testedRepo,
    '--out',
    testedGraphFile,
  ])
  expect(testedIndexed.status).toBe(0)

  server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      received.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        raw,
        body: bodyText(req.headers, raw),
      })
      res.writeHead(respondWith.status, { 'content-type': 'application/json' })
      res.end(respondWith.body)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${port}`
})

beforeEach(() => {
  received = []
  respondWith = { status: 201, body: '{"ok":true}' }
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  fs.rmSync(scratch, { recursive: true, force: true })
})

describe('opensaas graph publish', () => {
  test('posts exactly the payload with the bearer token from the environment, and exits 0 despite violations', async () => {
    fs.rmSync(loadLog, { force: true })
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.stderr).not.toMatch(/fail/i)
    expect(result.status).toBe(0)
    expect(received).toHaveLength(1)
    const [request] = received
    expect(request.method).toBe('POST')
    expect(request.url).toBe('/results')
    expect(request.headers.authorization).toBe('Bearer env-token')
    expect(request.headers['content-type']).toBe('application/json')
    expect(request.headers['content-encoding']).toBe('gzip')
    const indexed = readIndexedGraph()
    expect(JSON.parse(request.body)).toStrictEqual({
      repository: 'acme/widgets',
      commit: COMMIT,
      patterns: EXPECTED_PATTERNS,
      graph: {
        version: 1,
        nodes: indexed.nodes,
        edges: indexed.edges.filter(
          (edge) => edge.resolution !== 'package' && edge.resolution !== 'builtin',
        ),
      },
    })
    expect(result.stdout).toContain('client-builtins: 1 exemplar, 1 violation')
    expect(result.stdout).toContain(`Published 2 patterns for acme/widgets@${COMMIT}`)
    const loaded = fs.readFileSync(loadLog, 'utf-8')
    expect(loaded).toContain('/dist/graph/publish.js')
    expect(loaded).not.toMatch(/@prisma|opensaas\.config|stack-core|\/dist\/program\.js/)
  })

  test('sends the body gzipped, carrying the graph without package or builtin edges', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(0)
    const [request] = received
    expect(request.headers['content-encoding']).toBe('gzip')
    expect([...request.raw.subarray(0, 2)]).toStrictEqual([0x1f, 0x8b])
    const sent: { graph: IndexedGraph } = JSON.parse(gunzipSync(request.raw).toString('utf-8'))
    const indexedKinds = new Set(readIndexedGraph().edges.map((edge) => edge.resolution))
    expect(indexedKinds).toContain('package')
    expect(indexedKinds).toContain('builtin')
    const sentKinds = new Set(sent.graph.edges.map((edge) => edge.resolution))
    expect(sentKinds).not.toContain('package')
    expect(sentKinds).not.toContain('builtin')
    expect(sentKinds).toContain('local')
    expect(sent.graph.edges.some((edge) => edge.names.length > 0)).toBe(true)
  })

  test('takes --url, --token and --repository with no variable set, and the commit from git', async () => {
    spawnSync('git', ['init', '-q'], { cwd: repo })
    spawnSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        'commit',
        '-q',
        '--allow-empty',
        '-m',
        'x',
      ],
      { cwd: repo },
    )
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf-8' })
    const result = await publish([
      '--url',
      `${baseUrl}/flag`,
      '--token',
      'flag-token',
      '--repository',
      'acme/flagged',
    ])
    expect(result.status).toBe(0)
    expect(received).toHaveLength(1)
    expect(received[0].url).toBe('/flag')
    expect(received[0].headers.authorization).toBe('Bearer flag-token')
    const payload: unknown = JSON.parse(received[0].body)
    expect(payload).toMatchObject({ repository: 'acme/flagged', commit: head.stdout.trim() })
  })

  test('a flag wins over its variable', async () => {
    const result = await publish(
      ['--url', `${baseUrl}/flag`, '--token', 'flag-token', '--repository', 'acme/flagged'],
      {
        OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/env`,
        OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
        GITHUB_REPOSITORY: 'acme/env',
        GITHUB_SHA: COMMIT,
      },
    )
    expect(result.status).toBe(0)
    expect(received[0].url).toBe('/flag')
    expect(received[0].headers.authorization).toBe('Bearer flag-token')
    expect(JSON.parse(received[0].body)).toMatchObject({ repository: 'acme/flagged' })
  })

  test('exits 1 naming the cause when no URL is given', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('No publish URL')
    expect(result.stderr).toContain('OPENSAAS_GRAPH_PUBLISH_URL')
    expect(received).toHaveLength(0)
  })

  test('exits 1 naming the cause when no token is given', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('No publish token')
    expect(result.stderr).toContain('OPENSAAS_GRAPH_PUBLISH_TOKEN')
    expect(received).toHaveLength(0)
  })

  test('exits 1 when no repository is given', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('No repository')
    expect(received).toHaveLength(0)
  })

  test.each([
    [401, '{"error":"invalid token"}'],
    [403, '{"error":"token does not cover acme/widgets"}'],
  ])('exits 1 printing the status and body on a %i', async (status, body) => {
    respondWith = { status, body }
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`Publish failed: ${status}`)
    expect(result.stderr).toContain(body)
  })

  test('exits 1 when the request cannot be made', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const { port } = closed.address() as AddressInfo
    await new Promise<void>((resolve) => closed.close(() => resolve()))
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `http://127.0.0.1:${port}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Publish request failed: ECONNREFUSED')
  })

  test('refuses a token no HTTP header can carry without printing it', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'sec\nret-TOKEN',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      'The publish token contains a character not allowed in an HTTP header',
    )
    expect(result.stderr).not.toContain('ret-TOKEN')
    expect(result.stdout).not.toContain('ret-TOKEN')
    expect(received).toHaveLength(0)
  })

  test('does not echo a publish URL that cannot be requested', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `http://user:url-secret@127.0.0.1:${new URL(baseUrl).port}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Publish request failed')
    expect(result.stderr).not.toContain('url-secret')
    expect(received).toHaveLength(0)
  })

  test('the help text prefers the variable for the token', () => {
    const help = spawnSync(process.execPath, [cliEntry, 'graph', 'publish', '--help'], {
      encoding: 'utf-8',
    })
    expect(help.stdout).toContain('OPENSAAS_GRAPH_PUBLISH_TOKEN')
    expect(help.stdout).toMatch(/prefer/i)
  })

  test('with --rules, posts exactly the rules with checkedBy written out', async () => {
    const rulesFile = path.join(scratch, 'rules.json')
    fs.writeFileSync(
      rulesFile,
      JSON.stringify([
        {
          adr: 'ADR-0088',
          rule: 'No code comments',
          class: 'lint-test',
          checks: [{ eslint: 'local/apps-only' }, { file: 'apps/web/src/lib/slug.ts' }],
        },
        { adr: 'ADR-0031', rule: 'Reviewed by a person', class: 'not code', checks: [] },
      ]),
    )
    const result = await publish(['--rules', rulesFile], publishEnv(), eslintRepo)
    expect(result.stderr).not.toMatch(/fail|entry/i)
    expect(result.stderr).not.toContain('no rules')
    expect(result.status).toBe(0)
    expect(received).toHaveLength(1)
    const sent: { rules: unknown } = JSON.parse(received[0].body)
    expect(sent.rules).toStrictEqual([
      {
        adr: 'ADR-0088',
        rule: 'No code comments',
        class: 'lint-test',
        checkedBy: 'eslint:local/apps-only, file:apps/web/src/lib/slug.ts',
        appliesTo: [
          'apps/web/src/lib/',
          'apps/web/src/loaders.ts',
          'apps/web/src/main.ts',
          'apps/web/src/panel.tsx',
          'apps/web/src/safe.ts',
        ],
      },
      {
        adr: 'ADR-0031',
        rule: 'Reviewed by a person',
        class: 'not code',
        checkedBy: '',
        appliesTo: [],
      },
    ])
    expect(result.stdout).toContain(`Published 2 patterns and 2 rules for acme/widgets@${COMMIT}`)
  })

  test('without --rules, the posted body has no rules key', async () => {
    const result = await publish([], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(0)
    expect(withoutSkipped(result.stderr)).toBe('')
    const sent: Record<string, unknown> = JSON.parse(received[0].body)
    expect(Object.keys(sent)).toStrictEqual(['repository', 'commit', 'patterns', 'graph'])
    expect(received[0].body).not.toContain('"rules"')
  })

  test('an empty rules file warns that the rules will be replaced with none, and still posts rules: []', async () => {
    const rulesFile = path.join(scratch, 'empty-rules.json')
    fs.writeFileSync(rulesFile, '[]')
    const result = await publish(['--rules', rulesFile], publishEnv())
    expect(result.status).toBe(0)
    expect(withoutSkipped(result.stderr)).toBe(
      `${rulesFile}: no rules; the store's rules for this repository will be replaced with none\n`,
    )
    expect(received).toHaveLength(1)
    const sent: { rules: unknown } = JSON.parse(received[0].body)
    expect(sent.rules).toStrictEqual([])
    expect(result.stdout).toContain(`Published 2 patterns and 0 rules for acme/widgets@${COMMIT}`)
  })

  test('a malformed rules file exits 1 naming the entry and field, and posts nothing', async () => {
    const rulesFile = path.join(scratch, 'bad-rules.json')
    fs.writeFileSync(
      rulesFile,
      JSON.stringify([
        { adr: 'ADR-0088', rule: 'No code comments', class: 'lint-test', checks: [] },
        { adr: 'ADR-0031', rule: 'Bounded reads', class: 'lint', checks: [] },
      ]),
    )
    const result = await publish(['--rules', rulesFile], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toBe(
      `${rulesFile} entry 1 (ADR-0031): class must be one of pattern, lint-test, uncovered, not code\n`,
    )
    expect(result.stdout).toBe('')
    expect(received).toHaveLength(0)
  })

  describe('--access', () => {
    const REPORT = {
      version: 1,
      people: [
        { name: 'Member', description: 'Signed in' },
        { name: 'Visitor', description: 'Signed out' },
      ],
      answers: [
        { list: 'Post', field: null, operation: 'query', person: 'Visitor', answer: 'no' },
        {
          list: 'Post',
          field: null,
          operation: 'query',
          person: 'Member',
          answer: 'filter',
          filter: { authorId: { equals: '<me>' } },
          routes: [{ steps: [{ list: 'Post' }], declared: false }],
        },
        {
          list: 'Comment',
          field: null,
          operation: 'update',
          person: 'Member',
          answer: 'needs data',
          reason: 'reads the database',
          routes: [
            { steps: [{ list: 'Post' }, { list: 'Comment', through: 'post' }], declared: true },
          ],
        },
        {
          list: 'Post',
          field: 'title',
          operation: 'read',
          person: 'Member',
          answer: 'needs data',
          reason: "reads the row's authorId",
        },
      ],
    }

    function accessFile(contents: unknown): string {
      const file = path.join(scratch, 'access.json')
      fs.writeFileSync(file, JSON.stringify(contents))
      return file
    }

    test('sends the answers under access, and only then', async () => {
      const sent = await publish(['--access', accessFile(REPORT)], publishEnv())
      expect(withoutSkipped(sent.stderr)).toBe('')
      expect(sent.status).toBe(0)
      expect(JSON.parse(received[0].body).access).toEqual(REPORT)
      expect(sent.stdout).toContain(' and 4 access answers for acme/widgets@')

      await publish([], publishEnv())
      const { access, ...rest } = JSON.parse(received[0].body)
      expect(access).toEqual(REPORT)
      expect(JSON.parse(received[1].body)).toEqual(rest)
    })

    const [first] = REPORT.answers
    const limited = { ...first, answer: 'filter', filter: {} }
    const routes = (steps: unknown, declared: unknown = false) => ({
      ...REPORT,
      answers: [{ ...limited, routes: [{ steps, declared }] }],
    })
    test.each([
      [
        'a graph',
        { version: 1, nodes: [], edges: [] },
        'is not a file `opensaas graph access` wrote',
      ],
      ['a rules file', [], 'is not a file `opensaas graph access` wrote'],
      ['another version', { ...REPORT, version: 2 }, 'is not a file `opensaas graph access` wrote'],
      [
        'a person with a session',
        { ...REPORT, people: [{ ...REPORT.people[0], session: { userId: 'secret' } }] },
        'person 0: session is not a known field',
      ],
      [
        'an unlisted person',
        { ...REPORT, answers: [{ ...first, person: 'Nobody' }] },
        'answer 0: person must be one of the people listed',
      ],
      [
        'an unknown answer',
        { ...REPORT, answers: [{ ...first, answer: 'maybe' }] },
        'answer 0: answer must be one of yes, no, filter, no rule, needs data',
      ],
      [
        'an unknown operation',
        { ...REPORT, answers: [{ ...first, operation: 'read' }] },
        'answer 0: operation must be one of query, create, update, delete',
      ],
      [
        'a filter answer without its filter',
        { ...REPORT, answers: [{ ...first, answer: 'filter' }] },
        'answer 0: filter must be an object when answer is filter, and absent otherwise',
      ],
      [
        'a reason on a yes',
        { ...REPORT, answers: [{ ...first, answer: 'yes', reason: 'x' }] },
        'answer 0: reason must be a non-empty string when answer is needs data, and absent otherwise',
      ],
      [
        'routes on a yes',
        { ...REPORT, answers: [{ ...first, answer: 'yes', routes: [] }] },
        'answer 0: routes must be absent unless the answer is filter or needs data on a list',
      ],
      [
        'routes on a create',
        { ...REPORT, answers: [{ ...limited, operation: 'create', routes: [] }] },
        'answer 0: routes must be absent unless the answer is filter or needs data on a list',
      ],
      [
        'routes that are not a list',
        { ...REPORT, answers: [{ ...limited, routes: {} }] },
        'answer 0: routes must be a list',
      ],
      ['a route with no steps', routes([]), 'answer 0 route 0: steps must be a non-empty list'],
      [
        'a route that ends elsewhere',
        routes([{ list: 'Comment' }]),
        "answer 0 route 0: steps must end at the answer's own list",
      ],
      [
        'a first step through a field',
        routes([{ list: 'Post', through: 'author' }]),
        'answer 0 route 0 step 0: through must be absent on the first step',
      ],
      [
        'a later step through nothing',
        routes([{ list: 'User' }, { list: 'Post' }]),
        'answer 0 route 0 step 1: through must be a non-empty string',
      ],
      [
        'a route that does not say who stated it',
        routes([{ list: 'Post' }], 'yes'),
        'answer 0 route 0: declared must be true or false',
      ],
    ])('refuses %s, naming the file, and posts nothing', async (_what, contents, message) => {
      const file = accessFile(contents)
      const result = await publish(['--access', file], publishEnv())
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe(`${file} ${message}\n`)
      expect(received).toHaveLength(0)
    })

    test('names a file that is missing', async () => {
      const result = await publish(['--access', 'nowhere.json'], publishEnv())
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe('nowhere.json could not be read\n')
    })
  })

  describe('--rules with ESLint checks', () => {
    function eslintRules(name: string, ids: string[]): string {
      const file = path.join(scratch, `${name}.json`)
      fs.writeFileSync(
        file,
        JSON.stringify(
          ids.map((id, index) => ({
            adr: `ADR-00${index + 10}`,
            rule: `Rule ${id}`,
            class: 'lint-test',
            checks: [{ eslint: id }],
          })),
        ),
      )
      return file
    }

    async function sentAppliesTo(
      ids: string[],
      args: string[] = [],
      cwd = eslintRepo,
    ): Promise<string[][]> {
      const result = await publish(
        ['--rules', eslintRules('eslint-rules', ids), '--repo-wide-threshold', '1', ...args],
        publishEnv(),
        cwd,
      )
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.status).toBe(0)
      expect(received).toHaveLength(1)
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      return sent.rules.map((rule) => rule.appliesTo)
    }

    test('a plain block covers every indexed file but the global ignores, collapsing full directories, with a basePath scoping its global ignores', async () => {
      expect(await sentAppliesTo(['local/everywhere'])).toStrictEqual([
        [
          'apps/web/src/lib/',
          'apps/web/src/loaders.ts',
          'apps/web/src/main.ts',
          'apps/web/src/panel.tsx',
          'apps/web/src/safe.ts',
          'libs/',
        ],
      ])
    })

    test('a block with a basePath matches its files and ignores under that path', async () => {
      expect(await sentAppliesTo(['local/kit-only', 'local/widgets'])).toStrictEqual([
        ['libs/kit/src/browser-safe.ts', 'libs/kit/src/format.ts'],
        ['libs/kit/src/widgets/'],
      ])
    })

    test('a block with files and ignores covers its files minus its ignores', async () => {
      expect(await sentAppliesTo(['local/apps-only'])).toStrictEqual([
        [
          'apps/web/src/lib/',
          'apps/web/src/loaders.ts',
          'apps/web/src/main.ts',
          'apps/web/src/panel.tsx',
          'apps/web/src/safe.ts',
        ],
      ])
    })

    test('a later block setting the id off removes its files, and a still later one adds them back', async () => {
      expect(await sentAppliesTo(['local/off-later'])).toStrictEqual([
        [
          'apps/web/src/lib/slug.ts',
          'apps/web/src/loaders.ts',
          'apps/web/src/main.ts',
          'apps/web/src/panel.tsx',
          'apps/web/src/safe.ts',
        ],
      ])
    })

    async function sentChecks(checks: unknown[]): Promise<GraphPublishRule[]> {
      const file = path.join(scratch, 'allow-list-rules.json')
      fs.writeFileSync(
        file,
        JSON.stringify([{ adr: 'ADR-0040', rule: 'Only lib', class: 'lint-test', checks }]),
      )
      const result = await publish(['--rules', file], publishEnv(), eslintRepo)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.status).toBe(0)
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      return sent.rules
    }

    test('appliesTo "exempted" sends the files a block\'s ignores and a later off exempt, not the files it covers', async () => {
      expect(await sentChecks([{ eslint: 'local/only-lib', appliesTo: 'exempted' }])).toStrictEqual(
        [
          {
            adr: 'ADR-0040',
            rule: 'Only lib',
            class: 'lint-test',
            checkedBy: 'eslint:local/only-lib exempted',
            appliesTo: ['apps/web/src/lib/slug.ts', 'apps/web/src/safe.ts'],
          },
        ],
      )
    })

    test('exceptFiles drops matching files from the exempted files', async () => {
      const [rule] = await sentChecks([
        { eslint: 'local/only-lib', appliesTo: 'exempted', exceptFiles: ['**/safe.ts'] },
      ])
      expect(rule.appliesTo).toStrictEqual(['apps/web/src/lib/slug.ts'])
    })

    test('--eslint-config names the config outside the default names', async () => {
      const elsewhere = path.join(scratch, 'elsewhere')
      fs.cpSync(path.join(here, 'fixtures', 'workspace'), elsewhere, { recursive: true })
      fs.copyFileSync(
        path.join(here, 'fixtures', 'eslint', 'eslint.config.mjs'),
        path.join(elsewhere, 'lint.mjs'),
      )
      expect(
        await sentAppliesTo(['local/apps-only'], ['--eslint-config', 'lint.mjs'], elsewhere),
      ).toStrictEqual([
        [
          'apps/web/src/lib/',
          'apps/web/src/loaders.ts',
          'apps/web/src/main.ts',
          'apps/web/src/panel.tsx',
          'apps/web/src/safe.ts',
        ],
      ])
    })

    test('loads neither Prisma, the config nor stack-core with an ESLint check', async () => {
      fs.rmSync(loadLog, { force: true })
      await sentAppliesTo(['local/everywhere'])
      const loaded = fs.readFileSync(loadLog, 'utf-8')
      expect(loaded).toContain('/dist/graph/eslint-config.js')
      expect(loaded).toContain('eslint.config.mjs')
      expect(loaded).not.toMatch(/@prisma|opensaas\.config|stack-core|\/dist\/program\.js/)
    })

    test('does not import the ESLint config when no rule has an ESLint check', async () => {
      const broken = path.join(scratch, 'broken-config')
      fs.mkdirSync(broken, { recursive: true })
      fs.writeFileSync(path.join(broken, 'eslint.config.mjs'), 'throw new Error("imported")\n')
      const rulesFile = path.join(scratch, 'no-eslint.json')
      fs.writeFileSync(
        rulesFile,
        JSON.stringify([{ adr: 'ADR-0031', rule: 'Reviewed', class: 'not code', checks: [] }]),
      )
      const result = await publish(['--rules', rulesFile], publishEnv(), broken)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.status).toBe(0)
      expect(received).toHaveLength(1)
    })

    test.each([
      ['local/never', 'set only to off'],
      ['local/unknown', 'named by no block'],
    ])(
      'an id no block enables (%s, %s) exits 1 naming it and the adr, and posts nothing',
      async (id) => {
        const result = await publish(
          ['--rules', eslintRules('never-rules', ['local/everywhere', id])],
          publishEnv(),
          eslintRepo,
        )
        expect(result.status).toBe(1)
        expect(withoutSkipped(result.stderr)).toBe(
          `ADR-0011: no block in ${path.join(eslintRepo, 'eslint.config.mjs')} enables ESLint rule ${id}\n`,
        )
        expect(result.stdout).toBe('')
        expect(received).toHaveLength(0)
      },
    )

    test('no config found exits 1 naming where it looked, and posts nothing', async () => {
      const result = await publish(
        ['--rules', eslintRules('missing-rules', ['local/everywhere'])],
        publishEnv(),
        repo,
      )
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe(
        `No ESLint config: none of eslint.config.js, eslint.config.mjs, eslint.config.cjs in ${repo}. Pass --eslint-config <file>\n`,
      )
      expect(received).toHaveLength(0)
    })

    test('a missing --eslint-config exits 1 naming the file', async () => {
      const result = await publish(
        [
          '--rules',
          eslintRules('missing-flag', ['local/everywhere']),
          '--eslint-config',
          'nope.mjs',
        ],
        publishEnv(),
        repo,
      )
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe(
        `No ESLint config at ${path.join(repo, 'nope.mjs')}\n`,
      )
      expect(received).toHaveLength(0)
    })

    test('an eslint.config.ts exits 1 saying it is not supported, and posts nothing', async () => {
      const typescript = path.join(scratch, 'ts-config')
      fs.mkdirSync(typescript, { recursive: true })
      fs.writeFileSync(path.join(typescript, 'eslint.config.ts'), 'export default []\n')
      const result = await publish(
        ['--rules', eslintRules('ts-rules', ['local/everywhere'])],
        publishEnv(),
        typescript,
      )
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe(
        `${path.join(typescript, 'eslint.config.ts')}: a TypeScript ESLint config is not supported; use eslint.config.js, .mjs or .cjs\n`,
      )
      expect(received).toHaveLength(0)
    })
  })

  describe('--rules with file checks', () => {
    function edgeFrom(from: string, resolution: ResolutionKind, to: string | null): GraphEdge {
      return {
        from,
        specifier: to ?? 'gone',
        kind: 'static',
        names: [],
        resolution,
        to,
        package: null,
        subpath: null,
        typeOnly: false,
      }
    }

    function fileRules(name: string, rules: { adr: string; checks: unknown[] }[]): string {
      const file = path.join(scratch, `${name}.json`)
      fs.writeFileSync(
        file,
        JSON.stringify(
          rules.map(({ adr, checks }) => ({
            adr,
            rule: `Rule ${adr}`,
            class: 'lint-test',
            checks,
          })),
        ),
      )
      return file
    }

    async function sentAppliesTo(rules: { adr: string; checks: unknown[] }[]): Promise<string[][]> {
      const result = await publish(
        ['--rules', fileRules('file-rules', rules)],
        publishEnv(),
        testedRepo,
        testedGraphFile,
      )
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.status).toBe(0)
      expect(received).toHaveLength(1)
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      return sent.rules.map((rule) => rule.appliesTo)
    }

    test('a test file applies to the repository files it imports, one hop, without packages, builtins or itself', async () => {
      expect(
        await sentAppliesTo([
          { adr: 'ADR-0050', checks: [{ file: 'apps/web/src/checks/widget.check.ts' }] },
        ]),
      ).toStrictEqual([
        ['apps/web/src/lib/slug.ts', 'apps/web/src/main.ts', 'apps/web/src/utils/math.ts'],
      ])
    })

    test('a rule with an ESLint and a file check applies to the union', async () => {
      expect(
        await sentAppliesTo([
          {
            adr: 'ADR-0051',
            checks: [{ eslint: 'local/kit-only' }, { file: 'apps/web/src/checks/widget.check.ts' }],
          },
        ]),
      ).toStrictEqual([
        [
          'apps/web/src/lib/slug.ts',
          'apps/web/src/main.ts',
          'apps/web/src/utils/math.ts',
          'libs/kit/src/browser-safe.ts',
          'libs/kit/src/format.ts',
        ],
      ])
    })

    test('a file that imports nothing in the repository applies to nothing', async () => {
      expect(
        await sentAppliesTo([
          { adr: 'ADR-0052', checks: [{ file: 'apps/web/src/utils/round.ts' }] },
        ]),
      ).toStrictEqual([[]])
    })

    test('a path not in the graph exits 1 naming it and the adr, and posts nothing', async () => {
      const result = await publish(
        [
          '--rules',
          fileRules('missing-file-rules', [
            { adr: 'ADR-0050', checks: [{ file: 'apps/web/src/checks/widget.check.ts' }] },
            { adr: 'ADR-0053', checks: [{ file: 'scripts/check-comments.test.ts' }] },
          ]),
        ],
        publishEnv(),
        testedRepo,
        testedGraphFile,
      )
      expect(result.status).toBe(1)
      expect(withoutSkipped(result.stderr)).toBe(
        'ADR-0053: scripts/check-comments.test.ts is not a file in the graph\n',
      )
      expect(result.stdout).toBe('')
      expect(received).toHaveLength(0)
    })

    test('workspace edges count, unresolved edges and a second hop do not', () => {
      const graph: Graph = {
        version: 1,
        nodes: ['tests/a.test.ts', 'src/one.ts', 'src/two.ts', 'pkg/three.ts', 'pkg/four.ts'].map(
          (file) => ({ path: file, package: null, directive: null, exports: [] }),
        ),
        edges: [
          edgeFrom('tests/a.test.ts', 'workspace', 'pkg/three.ts'),
          edgeFrom('tests/a.test.ts', 'unresolved', null),
          edgeFrom('tests/a.test.ts', 'local', 'src/one.ts'),
          edgeFrom('src/one.ts', 'local', 'src/two.ts'),
        ],
      }
      const entry = {
        adr: 'ADR-0054',
        rule: 'Workspace',
        class: 'lint-test' as const,
        checks: [{ file: 'tests/a.test.ts' }],
      }
      expect(buildPublishRules([entry], graph).rules[0].appliesTo).toStrictEqual([
        'pkg/three.ts',
        'src/one.ts',
      ])
    })
  })

  describe('--rules with file checks narrowed to their subject', () => {
    function subjectGraph(test: string, imports: string[]): Graph {
      return {
        version: 1,
        nodes: [
          test,
          ...imports,
          ...new Set(imports.map((file) => `${path.dirname(file)}/unimported.ts`)),
        ].map((file) => ({
          path: file,
          package: null,
          directive: null,
          exports: [],
        })),
        edges: imports.map((to) => ({
          from: test,
          specifier: to,
          kind: 'static' as const,
          names: [],
          resolution: 'local' as const,
          to,
          package: null,
          subpath: null,
          typeOnly: false,
        })),
      }
    }

    function appliesTo(test: string, imports: string[]): string[] {
      const entry: RulesFileEntry = {
        adr: 'ADR-0060',
        rule: 'Subject',
        class: 'lint-test',
        checks: [{ file: test }],
      }
      return buildPublishRules([entry], subjectGraph(test, imports), undefined, { repoWide: 1 })
        .rules[0].appliesTo
    }

    test('a test covers the imports named after it, wherever they live', () => {
      expect(
        appliesTo('src/secured/database-errors.test.ts', [
          'src/lib/database-errors.ts',
          'src/secured/engine.ts',
          'src/testing/context.ts',
        ]),
      ).toStrictEqual(['src/lib/database-errors.ts'])
    })

    test('every suffix after the first dot is ignored when naming', () => {
      expect(
        appliesTo('src/secured/deadlock-retry.realPostgres.test.ts', [
          'src/secured/deadlock-retry.ts',
          'src/secured/engine.ts',
        ]),
      ).toStrictEqual(['src/secured/deadlock-retry.ts'])
    })

    test('a folder index is named by its folder', () => {
      expect(
        appliesTo('src/hooks.test.ts', ['src/hooks/index.ts', 'src/lib/errors.ts']),
      ).toStrictEqual(['src/hooks/index.ts'])
    })

    test('with no named import, a test covers the imports in its own folder', () => {
      expect(
        appliesTo('src/procedures/http.test.ts', [
          'src/lib/database-errors.ts',
          'src/procedures/procedure.ts',
          'src/procedures/validate.ts',
          'src/testing/context.ts',
        ]),
      ).toStrictEqual(['src/procedures/procedure.ts', 'src/procedures/validate.ts'])
    })

    test('a test in a __tests__ folder treats its parent as its own folder', () => {
      expect(
        appliesTo('src/billing/__tests__/totals.test.ts', [
          'src/billing/money.ts',
          'src/test/helpers/db.ts',
        ]),
      ).toStrictEqual(['src/billing/money.ts'])
    })

    test('with no named or same-folder import, a test covers every file it imports', () => {
      expect(
        appliesTo('tests/flow.test.ts', ['src/lib/database-errors.ts', 'src/procedures/http.ts']),
      ).toStrictEqual(['src/lib/database-errors.ts', 'src/procedures/http.ts'])
    })
  })

  describe('--rules with repo-wide rules', () => {
    const files = 'abcdefghij'.split('').map((letter) => `src/${letter}.ts`)
    const wideGraphFile = path.join(scratch, 'wide-graph.json')

    function importsOf(from: string, targets: string[]): GraphEdge[] {
      return targets.map((to) => ({
        from,
        specifier: `./${path.basename(to, '.ts')}`,
        kind: 'static',
        names: ['*'],
        resolution: 'local',
        to,
        package: null,
        subpath: null,
        typeOnly: false,
      }))
    }

    const wideGraph: Graph = {
      version: 1,
      nodes: files.map((file) => ({ path: file, package: null, directive: null, exports: [] })),
      edges: [
        ...importsOf('src/a.ts', files.slice(1, 7)),
        ...importsOf('src/b.ts', files.slice(2, 7)),
        ...importsOf('src/c.ts', files.slice(1, 9)),
        ...importsOf('src/d.ts', ['src/e.ts']),
      ],
    }

    const SIX = { adr: 'ADR-0060', checks: [{ file: 'src/a.ts' }] }
    const FIVE = { adr: 'ADR-0061', checks: [{ file: 'src/b.ts' }] }
    const EIGHT = { adr: 'ADR-0062', checks: [{ file: 'src/c.ts' }] }
    const ONE = { adr: 'ADR-0063', checks: [{ file: 'src/d.ts' }] }
    const NONE = { adr: 'ADR-0064', checks: [] }

    function wideRules(name: string, rules: { adr: string; checks: unknown[] }[]): string {
      const file = path.join(scratch, `${name}.json`)
      fs.writeFileSync(
        file,
        JSON.stringify(
          rules.map(({ adr, checks }) => ({
            adr,
            rule: `Rule ${adr}`,
            class: 'lint-test',
            checks,
          })),
        ),
      )
      return file
    }

    function wideEntry(adr: string, file: string): RulesFileEntry {
      return { adr, rule: `Rule ${adr}`, class: 'lint-test', checks: [{ file }] }
    }

    async function publishWide(
      rules: { adr: string; checks: unknown[] }[],
      args: string[] = [],
    ): Promise<RunResult> {
      return publish(
        ['--rules', wideRules('wide-rules', rules), ...args],
        publishEnv(),
        repo,
        wideGraphFile,
      )
    }

    function sentAdrs(): string[] {
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      return sent.rules.map((rule) => rule.adr)
    }

    function sentWithoutFiles(): string[] {
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      return sent.rules.filter((rule) => rule.appliesTo.length === 0).map((rule) => rule.adr)
    }

    function lastLines(stdout: string, count: number): string[] {
      return stdout.trimEnd().split('\n').slice(-count)
    }

    beforeAll(() => {
      fs.writeFileSync(wideGraphFile, JSON.stringify(wideGraph))
    })

    test('a rule covering 6 of 10 files is sent with no files at the default and named on stdout before Published', async () => {
      const result = await publishWide([FIVE, SIX, ONE, NONE])
      expect(result.status).toBe(0)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(lastLines(result.stdout, 2)).toStrictEqual([
        'No files listed for ADR-0060 (Rule ADR-0060): applies to 6 of 10 indexed files, over the repo-wide threshold of 0.5',
        `Published 2 patterns and 4 rules for acme/widgets@${COMMIT}`,
      ])
      expect(result.stdout.match(/^No files listed for /gm)).toHaveLength(1)
      expect(received).toHaveLength(1)
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      expect(sent.rules.map((rule) => rule.adr)).toStrictEqual([
        'ADR-0061',
        'ADR-0060',
        'ADR-0063',
        'ADR-0064',
      ])
      expect(sent.rules[1]).toStrictEqual({
        adr: 'ADR-0060',
        rule: 'Rule ADR-0060',
        class: 'lint-test',
        checkedBy: 'file:src/a.ts',
        appliesTo: [],
      })
    })

    test('a rule covering exactly 5 of 10 files is sent', async () => {
      const result = await publishWide([FIVE])
      expect(result.status).toBe(0)
      expect(result.stdout).not.toContain('No files listed for')
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      expect(sent.rules).toStrictEqual([
        {
          adr: 'ADR-0061',
          rule: 'Rule ADR-0061',
          class: 'lint-test',
          checkedBy: 'file:src/b.ts',
          appliesTo: ['src/c.ts', 'src/d.ts', 'src/e.ts', 'src/f.ts', 'src/g.ts'],
        },
      ])
    })

    test('rules sent with no files are listed in rules-file order', async () => {
      const result = await publishWide([EIGHT, FIVE, SIX])
      expect(result.status).toBe(0)
      expect(lastLines(result.stdout, 3)).toStrictEqual([
        'No files listed for ADR-0062 (Rule ADR-0062): applies to 8 of 10 indexed files, over the repo-wide threshold of 0.5',
        'No files listed for ADR-0060 (Rule ADR-0060): applies to 6 of 10 indexed files, over the repo-wide threshold of 0.5',
        `Published 2 patterns and 3 rules for acme/widgets@${COMMIT}`,
      ])
      expect(sentAdrs()).toStrictEqual(['ADR-0062', 'ADR-0061', 'ADR-0060'])
      expect(sentWithoutFiles()).toStrictEqual(['ADR-0062', 'ADR-0060'])
    })

    test('--repo-wide-threshold 0.9 sends both rules with their files', async () => {
      const result = await publishWide([SIX, EIGHT], ['--repo-wide-threshold', '0.9'])
      expect(result.status).toBe(0)
      expect(result.stdout).not.toContain('No files listed for')
      expect(sentAdrs()).toStrictEqual(['ADR-0060', 'ADR-0062'])
      expect(sentWithoutFiles()).toStrictEqual([])
    })

    test('--repo-wide-threshold 1 sends every rule with its files, and the threshold prints as given', async () => {
      const atOne = await publishWide([SIX, EIGHT], ['--repo-wide-threshold', '1'])
      expect(atOne.status).toBe(0)
      expect(atOne.stdout).not.toContain('No files listed for')
      expect(sentAdrs()).toStrictEqual(['ADR-0060', 'ADR-0062'])
      expect(sentWithoutFiles()).toStrictEqual([])
      received = []
      const atSeven = await publishWide([SIX, EIGHT], ['--repo-wide-threshold', '0.7'])
      expect(atSeven.status).toBe(0)
      expect(lastLines(atSeven.stdout, 2)[0]).toBe(
        'No files listed for ADR-0062 (Rule ADR-0062): applies to 8 of 10 indexed files, over the repo-wide threshold of 0.7',
      )
      expect(sentWithoutFiles()).toStrictEqual(['ADR-0062'])
    })

    test.each(['0', '1.5', 'abc', '', '-0.5'])(
      '--repo-wide-threshold %j exits 1 naming the flag and the value, and posts nothing',
      async (value) => {
        const result = await publishWide([SIX], ['--repo-wide-threshold', value])
        expect(result.status).toBe(1)
        expect(result.stderr).toBe(
          `--repo-wide-threshold must be a number greater than 0 and at most 1, got ${value}\n`,
        )
        expect(result.stdout).toBe('')
        expect(received).toHaveLength(0)
      },
    )

    test('when every rule is repo-wide, all are sent and the empty-rules warning does not print', async () => {
      const rulesFile = wideRules('all-wide-rules', [SIX, EIGHT])
      const result = await publish(['--rules', rulesFile], publishEnv(), repo, wideGraphFile)
      expect(result.status).toBe(0)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(lastLines(result.stdout, 3)).toStrictEqual([
        'No files listed for ADR-0060 (Rule ADR-0060): applies to 6 of 10 indexed files, over the repo-wide threshold of 0.5',
        'No files listed for ADR-0062 (Rule ADR-0062): applies to 8 of 10 indexed files, over the repo-wide threshold of 0.5',
        `Published 2 patterns and 2 rules for acme/widgets@${COMMIT}`,
      ])
      expect(sentWithoutFiles()).toStrictEqual(['ADR-0060', 'ADR-0062'])
    })

    test('without --rules the threshold adds no rules key and no output', async () => {
      const result = await publish(
        ['--repo-wide-threshold', '0.9'],
        publishEnv(),
        repo,
        wideGraphFile,
      )
      expect(result.status).toBe(0)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.stdout).not.toContain('No files listed for')
      expect(lastLines(result.stdout, 1)).toStrictEqual([
        `Published 2 patterns for acme/widgets@${COMMIT}`,
      ])
      const sent: Record<string, unknown> = JSON.parse(received[0].body)
      expect(Object.keys(sent)).toStrictEqual(['repository', 'commit', 'patterns', 'graph'])
    })

    test('buildPublishRules returns the repo-wide rules with their covered and indexed counts', () => {
      expect(
        buildPublishRules(
          [wideEntry('ADR-0062', 'src/c.ts'), wideEntry('ADR-0061', 'src/b.ts')],
          wideGraph,
        ),
      ).toStrictEqual({
        rules: [
          {
            adr: 'ADR-0062',
            rule: 'Rule ADR-0062',
            class: 'lint-test',
            checkedBy: 'file:src/c.ts',
            appliesTo: [],
          },
          {
            adr: 'ADR-0061',
            rule: 'Rule ADR-0061',
            class: 'lint-test',
            checkedBy: 'file:src/b.ts',
            appliesTo: ['src/c.ts', 'src/d.ts', 'src/e.ts', 'src/f.ts', 'src/g.ts'],
          },
        ],
        leftOut: [{ adr: 'ADR-0062', rule: 'Rule ADR-0062', covered: 8, indexed: 10 }],
        hubs: [],
      })
      expect(DEFAULT_REPO_WIDE_THRESHOLD).toBe(0.5)
    })

    test('a repo-wide rule over the 2000-entry limit is sent with no files rather than failing the publish', () => {
      const many = Array.from({ length: 2500 }, (_, index) => `src/file-${index}.ts`)
      const graph: Graph = {
        version: 1,
        nodes: ['tests/wide.test.ts', ...many].map((file) => ({
          path: file,
          package: null,
          directive: null,
          exports: [],
        })),
        edges: importsOf('tests/wide.test.ts', many.slice(0, 2100)),
      }
      const entry = wideEntry('ADR-0065', 'tests/wide.test.ts')
      expect(buildPublishRules([entry], graph)).toStrictEqual({
        rules: [
          {
            adr: 'ADR-0065',
            rule: 'Rule ADR-0065',
            class: 'lint-test',
            checkedBy: 'file:tests/wide.test.ts',
            appliesTo: [],
          },
        ],
        leftOut: [{ adr: 'ADR-0065', rule: 'Rule ADR-0065', covered: 2100, indexed: 2501 }],
        hubs: [],
      })
      expect(() => buildPublishRules([entry], graph, undefined, { repoWide: 1 })).toThrow(
        'ADR-0065 (Rule ADR-0065): appliesTo has 2100 entries after collapsing, over the limit of 2000',
      )
    })
  })

  describe('--rules with hub files', () => {
    const helpers = ['src/hub.ts', 'src/subject.ts', 'src/other.ts']
    const importers = Array.from({ length: 4 }, (_, index) => `src/user-${index}.ts`)
    const hubGraphFile = path.join(scratch, 'hub-graph.json')

    function edge(from: string, to: string, resolution: ResolutionKind = 'local'): GraphEdge {
      return {
        from,
        specifier: `./${path.basename(to, '.ts')}`,
        kind: 'static',
        names: ['*'],
        resolution,
        to,
        package: null,
        subpath: null,
        typeOnly: false,
      }
    }

    const hubGraph: Graph = {
      version: 1,
      nodes: ['tests/a.test.ts', 'tests/b.test.ts', ...helpers, ...importers].map((file) => ({
        path: file,
        package: null,
        directive: null,
        exports: [],
      })),
      edges: [
        edge('tests/a.test.ts', 'src/hub.ts'),
        edge('tests/a.test.ts', 'src/subject.ts'),
        edge('tests/a.test.ts', 'src/subject.ts'),
        edge('tests/b.test.ts', 'src/hub.ts', 'alias'),
        ...importers.map((from) => edge(from, 'src/hub.ts', 'workspace')),
        edge('src/user-0.ts', 'src/other.ts', 'package'),
      ],
    }

    function hubEntry(adr: string, file: string): RulesFileEntry {
      return { adr, rule: `Rule ${adr}`, class: 'lint-test', checks: [{ file }] }
    }

    beforeAll(() => {
      fs.writeFileSync(hubGraphFile, JSON.stringify(hubGraph))
    })

    test('repositoryFanIn counts distinct importing files over local, alias and workspace edges', () => {
      expect(Object.fromEntries(repositoryFanIn(hubGraph))).toStrictEqual({
        'src/hub.ts': 6,
        'src/subject.ts': 1,
      })
    })

    test('a hub is not covered by a check that imports another file, is covered by one importing only hubs, and is reported once', () => {
      expect(
        buildPublishRules(
          [hubEntry('ADR-0070', 'tests/a.test.ts'), hubEntry('ADR-0071', 'tests/b.test.ts')],
          hubGraph,
          undefined,
          { hub: 5 },
        ),
      ).toStrictEqual({
        rules: [
          {
            adr: 'ADR-0070',
            rule: 'Rule ADR-0070',
            class: 'lint-test',
            checkedBy: 'file:tests/a.test.ts',
            appliesTo: ['src/subject.ts'],
          },
          {
            adr: 'ADR-0071',
            rule: 'Rule ADR-0071',
            class: 'lint-test',
            checkedBy: 'file:tests/b.test.ts',
            appliesTo: ['src/hub.ts'],
          },
        ],
        leftOut: [],
        hubs: [{ file: 'src/hub.ts', importers: 6 }],
      })
    })

    test('a type-only import changes neither what a rule applies to nor the hubs', () => {
      const withTypeImports: Graph = {
        ...hubGraph,
        edges: [
          ...hubGraph.edges,
          { ...edge('tests/a.test.ts', 'src/other.ts'), typeOnly: true },
          { ...edge('src/user-0.ts', 'src/subject.ts', 'alias'), typeOnly: true },
          { ...edge('src/other.ts', 'src/hub.ts', 'workspace'), typeOnly: true },
        ],
      }
      const built = (graph: Graph) =>
        buildPublishRules([hubEntry('ADR-0070', 'tests/a.test.ts')], graph, undefined, { hub: 5 })
      expect(built(withTypeImports)).toStrictEqual(built(hubGraph))
      expect(repositoryFanIn(withTypeImports)).toStrictEqual(repositoryFanIn(hubGraph))
    })

    test('the payload keeps local, alias, workspace and unresolved type-only edges, marked typeOnly', () => {
      const resolutions: ResolutionKind[] = [
        'local',
        'alias',
        'workspace',
        'unresolved',
        'package',
        'builtin',
      ]
      const typeImports = resolutions.map((resolution) => ({
        ...edge('src/other.ts', 'src/hub.ts', resolution),
        typeOnly: true,
      }))
      const graph = { ...hubGraph, edges: [edge('src/user-0.ts', 'src/hub.ts'), ...typeImports] }
      const { edges } = buildPublishPayload('acme/widgets', COMMIT, [], graph).graph
      expect(edges.map(({ resolution, typeOnly }) => [resolution, typeOnly])).toStrictEqual([
        ['local', false],
        ['local', true],
        ['alias', true],
        ['workspace', true],
        ['unresolved', true],
      ])
    })

    test('a file imported by exactly the hub threshold is still covered', () => {
      const built = buildPublishRules(
        [hubEntry('ADR-0070', 'tests/a.test.ts')],
        hubGraph,
        undefined,
        {
          hub: 6,
        },
      )
      expect(built.rules[0].appliesTo).toStrictEqual(['src/hub.ts', 'src/subject.ts'])
      expect(built.hubs).toStrictEqual([])
    })

    test('the default hub threshold is 90 importing files', () => {
      expect(DEFAULT_HUB_THRESHOLD).toBe(90)
      expect(
        buildPublishRules([hubEntry('ADR-0070', 'tests/a.test.ts')], hubGraph).rules[0].appliesTo,
      ).toStrictEqual(['src/hub.ts', 'src/subject.ts'])
    })

    test('the publish names each hub it left out on stdout before Published', async () => {
      const rulesFile = path.join(scratch, 'hub-rules.json')
      fs.writeFileSync(
        rulesFile,
        JSON.stringify([
          hubEntry('ADR-0070', 'tests/a.test.ts'),
          hubEntry('ADR-0071', 'tests/b.test.ts'),
        ]),
      )
      const result = await publish(
        ['--rules', rulesFile, '--hub-threshold', '5'],
        publishEnv(),
        repo,
        hubGraphFile,
      )
      expect(result.status).toBe(0)
      expect(withoutSkipped(result.stderr)).toBe('')
      expect(result.stdout.trimEnd().split('\n').slice(-2)).toStrictEqual([
        'Hub src/hub.ts: imported by 6 files, over the hub threshold of 5, so it is covered only by a file check that imports nothing but hubs',
        `Published 2 patterns and 2 rules for acme/widgets@${COMMIT}`,
      ])
      const sent: { rules: GraphPublishRule[] } = JSON.parse(received[0].body)
      expect(sent.rules.map((rule) => rule.appliesTo)).toStrictEqual([
        ['src/subject.ts'],
        ['src/hub.ts'],
      ])
    })

    test.each(['0', '2.5', '-1', '', 'many'])(
      '--hub-threshold %j exits 1 before anything is posted',
      async (value) => {
        const result = await publish(
          ['--rules', path.join(scratch, 'hub-rules.json'), '--hub-threshold', value],
          publishEnv(),
          repo,
          hubGraphFile,
        )
        expect(result.status).toBe(1)
        expect(result.stderr).toContain(
          `--hub-threshold must be a whole number of at least 1, got ${value}`,
        )
        expect(received).toHaveLength(0)
      },
    )
  })

  describe('collapseAppliesTo', () => {
    const indexed = ['a/b/one.ts', 'a/b/two.ts', 'a/c/three.ts', 'a/four.ts', 'root.ts']

    test('a full directory collapses to dir/, outermost first', () => {
      expect(collapseAppliesTo(new Set(indexed), indexed)).toStrictEqual(['a/', 'root.ts'])
    })

    test('a directory missing one file does not collapse', () => {
      expect(
        collapseAppliesTo(new Set(['a/b/one.ts', 'a/b/two.ts', 'a/c/three.ts']), indexed),
      ).toStrictEqual(['a/b/', 'a/c/'])
      expect(collapseAppliesTo(new Set(['a/b/one.ts', 'a/four.ts']), indexed)).toStrictEqual([
        'a/b/one.ts',
        'a/four.ts',
      ])
    })

    test('more than 2000 entries after collapsing fails naming the rule', () => {
      const many = Array.from({ length: 2001 }, (_, index) => `src/file-${index}.ts`)
      const graph: Graph = {
        version: 1,
        nodes: [...many, 'src/left-out.ts'].map((file) => ({
          path: file,
          package: null,
          directive: null,
          exports: [],
        })),
        edges: [],
      }
      const config: EslintConfig = {
        file: 'eslint.config.mjs',
        base: '',
        blocks: [
          {
            files: ['src/file-*.ts'],
            ignores: [],
            rules: { 'local/many': 'error' },
            globalIgnores: false,
            basePath: '',
          },
        ],
      }
      const entry = {
        adr: 'ADR-0042',
        rule: 'Many files',
        class: 'lint-test' as const,
        checks: [{ eslint: 'local/many' }],
      }
      expect(() => buildPublishRules([entry], graph, config, { repoWide: 1 })).toThrow(
        'ADR-0042 (Many files): appliesTo has 2001 entries after collapsing, over the limit of 2000',
      )
      expect(
        buildPublishRules(
          [entry],
          { ...graph, nodes: graph.nodes.filter((node) => node.path !== 'src/left-out.ts') },
          config,
          { repoWide: 1 },
        ).rules[0].appliesTo,
      ).toStrictEqual(['src/'])
      const atLimitNodes = graph.nodes.filter((node) => node.path !== 'src/file-2000.ts')
      expect(
        buildPublishRules([entry], { ...graph, nodes: atLimitNodes }, config, { repoWide: 1 })
          .rules[0].appliesTo,
      ).toHaveLength(2000)
    })
  })

  test('the help text describes the rules file', () => {
    const help = spawnSync(process.execPath, [cliEntry, 'graph', 'publish', '--help'], {
      encoding: 'utf-8',
    })
    expect(help.stdout).toContain('--rules <file>')
    expect(help.stdout.replace(/\s+/g, ' ')).toContain(
      '--repo-wide-threshold <fraction> With --rules, send a rule that applies to more than this share of the indexed files with no files (default: "0.5")',
    )
    expect(help.stdout.replace(/\s+/g, ' ')).toContain(
      '{ adr, rule, class, checks: [{ eslint: <rule id> } | { file: <repo path> }] }',
    )
  })

  test('the rule type is exported from the graph entry point', () => {
    expectTypeOf<GraphPublishRule>().toEqualTypeOf<{
      adr: string
      rule: string
      class: RuleClass
      checkedBy: string
      appliesTo: string[]
    }>()
    expectTypeOf<GraphPublishPayload['rules']>().toEqualTypeOf<GraphPublishRule[] | undefined>()
  })

  test('the payload type is exported from the graph entry point', () => {
    expectTypeOf<GraphPublishPayload>().toEqualTypeOf<{
      repository: string
      commit: string
      patterns: {
        name: string
        description: string
        exemplars: string[]
        violations: { file: string; chain: string[]; reason: string }[]
        guards: Guard[]
      }[]
      graph: Graph
      rules?: GraphPublishRule[]
      access?: AccessReport
      scenarios?: ScenarioReport
    }>()
  })
})
