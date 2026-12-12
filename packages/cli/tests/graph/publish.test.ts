import { spawn, spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, expectTypeOf, test } from 'vitest'
import type {
  Graph,
  GraphPublishPayload,
  GraphPublishRule,
  RuleClass,
} from '../../src/graph/index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.resolve(here, '..', '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-publish-'))
const repo = path.join(scratch, 'repo')
const patterns = path.join(scratch, 'patterns')
const graphFile = path.join(scratch, 'graph.json')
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
  },
  {
    name: 'server-actions',
    description: 'Every server action module lives under lib/',
    exemplars: ['apps/web/src/lib/actions.ts'],
    violations: [],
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
let received: Received[] = []
let respondWith: { status: number; body: string } = { status: 201, body: '{"ok":true}' }

interface RunResult {
  status: number | null
  stdout: string
  stderr: string
}

function publish(args: string[], env: Record<string, string> = {}): Promise<RunResult> {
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
        graphFile,
        patterns,
        ...args,
      ],
      {
        cwd: repo,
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
  const indexed = spawnSync(process.execPath, [
    cliEntry,
    'graph',
    'index',
    repo,
    '--out',
    graphFile,
  ])
  expect(indexed.status).toBe(0)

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

  test('with --rules, posts exactly the rules with checkedBy written out and appliesTo empty', async () => {
    const rulesFile = path.join(scratch, 'rules.json')
    fs.writeFileSync(
      rulesFile,
      JSON.stringify([
        {
          adr: 'ADR-0088',
          rule: 'No code comments',
          class: 'lint-test',
          checks: [{ eslint: 'local/no-comments' }, { file: 'scripts/check-comments.test.ts' }],
        },
        { adr: 'ADR-0031', rule: 'Reviewed by a person', class: 'not code', checks: [] },
      ]),
    )
    const result = await publish(['--rules', rulesFile], {
      OPENSAAS_GRAPH_PUBLISH_URL: `${baseUrl}/results`,
      OPENSAAS_GRAPH_PUBLISH_TOKEN: 'env-token',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_SHA: COMMIT,
    })
    expect(result.stderr).not.toMatch(/fail|entry/i)
    expect(result.status).toBe(0)
    expect(received).toHaveLength(1)
    const sent: { rules: unknown } = JSON.parse(received[0].body)
    expect(sent.rules).toStrictEqual([
      {
        adr: 'ADR-0088',
        rule: 'No code comments',
        class: 'lint-test',
        checkedBy: 'eslint:local/no-comments, file:scripts/check-comments.test.ts',
        appliesTo: [],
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
    const sent: Record<string, unknown> = JSON.parse(received[0].body)
    expect(Object.keys(sent)).toStrictEqual(['repository', 'commit', 'patterns', 'graph'])
    expect(received[0].body).not.toContain('"rules"')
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

  test('the help text describes the rules file', () => {
    const help = spawnSync(process.execPath, [cliEntry, 'graph', 'publish', '--help'], {
      encoding: 'utf-8',
    })
    expect(help.stdout).toContain('--rules <file>')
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
      }[]
      graph: Graph
      rules?: GraphPublishRule[]
    }>()
  })
})
