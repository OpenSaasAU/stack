import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  resolveOutputPaths,
  stageWritePaths,
  STAGED_ROOT_PRISMA_CONFIG,
} from '../generator/output-paths.js'
import {
  changedSince,
  filesystemNow,
  PartialPromotionError,
  planId,
  promoteStagedGeneration,
  readPlan,
  restoreMigrationRefs,
  restoreRefsAfterReconcile,
  snapshotMigrationRefs,
  summarisePlan,
  type ReconcilePlan,
} from './staged-reconcile.js'

describe('the migrations refs the loop owns', () => {
  let cwd: string

  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'opensaas-refs-'))
    fs.mkdirSync(path.join(cwd, 'migrations', 'app', 'refs'), { recursive: true })
    fs.writeFileSync(
      path.join(cwd, 'migrations', 'app', 'refs', 'db.json'),
      JSON.stringify({ hash: 'before', invariants: [] }),
      'utf-8',
    )
  })

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true })
  })

  it('puts an advanced ref back where it was', () => {
    const snapshot = snapshotMigrationRefs(cwd)

    fs.writeFileSync(
      path.join(cwd, 'migrations', 'app', 'refs', 'db.json'),
      JSON.stringify({ hash: 'after', invariants: [] }),
      'utf-8',
    )
    restoreMigrationRefs(cwd, snapshot)

    const restored = fs.readFileSync(
      path.join(cwd, 'migrations', 'app', 'refs', 'db.json'),
      'utf-8',
    )
    expect(JSON.parse(restored).hash).toBe('before')
  })

  it('removes a ref the discarded run introduced', () => {
    const snapshot = snapshotMigrationRefs(cwd)

    const introduced = path.join(cwd, 'migrations', 'app', 'refs', 'staged.json')
    fs.writeFileSync(introduced, JSON.stringify({ hash: 'ghost', invariants: [] }), 'utf-8')
    restoreMigrationRefs(cwd, snapshot)

    expect(fs.existsSync(introduced)).toBe(false)
  })

  it('reads nothing from a project that has no migrations directory yet', () => {
    fs.rmSync(path.join(cwd, 'migrations'), { recursive: true })
    expect(snapshotMigrationRefs(cwd)).toEqual([])
  })

  it('leaves a new space’s own ref alone, since the snapshot never knew it', () => {
    const snapshot = snapshotMigrationRefs(cwd)

    const newSpaceRef = path.join(cwd, 'migrations', 'pgvector', 'refs', 'head.json')
    fs.mkdirSync(path.dirname(newSpaceRef), { recursive: true })
    fs.writeFileSync(newSpaceRef, JSON.stringify({ hash: 'seeded', invariants: [] }), 'utf-8')

    restoreMigrationRefs(cwd, snapshot)

    expect(fs.existsSync(newSpaceRef)).toBe(true)
  })
})

describe('promoting a staged generation', () => {
  let cwd: string

  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'opensaas-promote-'))
  })

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true })
  })

  it('writes the staged contract and bundle over the live ones and clears the staging', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    for (const file of [live.contractModule, live.contractJson, live.types, live.context]) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, 'previous', 'utf-8')
    }
    for (const file of [staged.contractModule, staged.contractJson, staged.types, staged.context]) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, 'next', 'utf-8')
    }

    promoteStagedGeneration(staged, live, stagingDir)

    expect(fs.readFileSync(live.contractModule, 'utf-8')).toBe('next')
    expect(fs.readFileSync(live.contractJson, 'utf-8')).toBe('next')
    expect(fs.readFileSync(live.types, 'utf-8')).toBe('next')
    expect(fs.readFileSync(live.context, 'utf-8')).toBe('next')
    expect(fs.existsSync(stagingDir)).toBe(false)
  })

  it('promotes a file a plugin’s afterGenerate wrote into the staged bundle', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    fs.mkdirSync(staged.opensaasDir, { recursive: true })
    fs.writeFileSync(staged.types, 'next', 'utf-8')
    fs.writeFileSync(path.join(staged.opensaasDir, 'auth-types.ts'), 'from the plugin', 'utf-8')

    promoteStagedGeneration(staged, live, stagingDir)

    expect(fs.readFileSync(path.join(live.opensaasDir, 'auth-types.ts'), 'utf-8')).toBe(
      'from the plugin',
    )
  })

  it('leaves no temp file behind, so the bundle only ever holds promoted files', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    fs.mkdirSync(staged.opensaasDir, { recursive: true })
    fs.writeFileSync(staged.types, 'next', 'utf-8')
    fs.writeFileSync(staged.context, 'next', 'utf-8')

    promoteStagedGeneration(staged, live, stagingDir)

    expect(fs.readdirSync(live.opensaasDir).sort()).toEqual(['context.ts', 'types.ts'])
  })

  it('replaces the live file rather than rewriting it, so an open reader keeps whole bytes', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    fs.mkdirSync(live.opensaasDir, { recursive: true })
    fs.writeFileSync(live.types, 'previous', 'utf-8')
    fs.mkdirSync(staged.opensaasDir, { recursive: true })
    fs.writeFileSync(staged.types, 'next', 'utf-8')

    const heldOpen = path.join(cwd, 'held-open')
    fs.linkSync(live.types, heldOpen)
    const inodeBefore = fs.statSync(live.types).ino

    promoteStagedGeneration(staged, live, stagingDir)

    expect(fs.readFileSync(live.types, 'utf-8')).toBe('next')
    expect(fs.readFileSync(heldOpen, 'utf-8')).toBe('previous')
    expect(fs.statSync(live.types).ino).not.toBe(inodeBefore)
  })

  it('promotes the held-back project-root prisma.config.ts', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    fs.writeFileSync(live.prismaConfig, 'previous', 'utf-8')
    fs.mkdirSync(stagingDir, { recursive: true })
    fs.writeFileSync(path.join(stagingDir, STAGED_ROOT_PRISMA_CONFIG), 'next', 'utf-8')
    fs.writeFileSync(staged.prismaConfig, 'the staged run’s own config', 'utf-8')

    promoteStagedGeneration(staged, live, stagingDir)

    expect(fs.readFileSync(live.prismaConfig, 'utf-8')).toBe('next')
  })

  it('lands tables.ts right after the contract artifacts, and prisma.config.ts last of all', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    for (const file of [
      staged.contractModule,
      staged.contractJson,
      staged.contractTypes,
      staged.tables,
      staged.types,
      staged.context,
    ]) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, 'next', 'utf-8')
    }
    fs.mkdirSync(stagingDir, { recursive: true })
    fs.writeFileSync(path.join(stagingDir, STAGED_ROOT_PRISMA_CONFIG), 'next', 'utf-8')

    fs.mkdirSync(live.prismaConfig, { recursive: true })

    let thrown: unknown
    try {
      promoteStagedGeneration(staged, live, stagingDir)
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(PartialPromotionError)
    const promoted = thrown instanceof PartialPromotionError ? thrown.promoted : []
    expect(promoted.slice(0, 4)).toEqual([
      live.contractModule,
      live.contractJson,
      live.contractTypes,
      live.tables,
    ])
    expect(promoted).toHaveLength(6)
    expect(promoted).toEqual(expect.arrayContaining([live.types, live.context]))
    expect(thrown instanceof PartialPromotionError ? thrown.failedOn : undefined).toBe(
      live.prismaConfig,
    )
  })

  it('names the split when promotion stops after the first file', () => {
    const { paths: live } = resolveOutputPaths(cwd)
    const stagingDir = path.join(cwd, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    fs.mkdirSync(path.dirname(staged.contractModule), { recursive: true })
    fs.writeFileSync(staged.contractModule, 'next', 'utf-8')
    fs.mkdirSync(staged.opensaasDir, { recursive: true })
    fs.writeFileSync(staged.types, 'next', 'utf-8')

    fs.mkdirSync(live.types, { recursive: true })

    let thrown: unknown
    try {
      promoteStagedGeneration(staged, live, stagingDir)
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(PartialPromotionError)
    expect(thrown).toBeInstanceOf(Error)
    const message = thrown instanceof Error ? thrown.message : ''
    expect(message).toContain(live.types)
    expect(message).toContain('pnpm db:update')
    expect(fs.readFileSync(live.contractModule, 'utf-8')).toBe('next')
    expect(fs.existsSync(stagingDir)).toBe(true)
  })
})

describe('refs after an applied reconcile', () => {
  let cwd: string
  const dbRef = (): string => path.join(cwd, 'migrations', 'app', 'refs', 'db.json')
  const hashOf = (): string => JSON.parse(fs.readFileSync(dbRef(), 'utf-8')).hash

  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'opensaas-refs-'))
    fs.mkdirSync(path.dirname(dbRef()), { recursive: true })
    fs.writeFileSync(dbRef(), JSON.stringify({ hash: 'before', invariants: [] }), 'utf-8')
  })

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true })
  })

  const advance = (): void =>
    fs.writeFileSync(dbRef(), JSON.stringify({ hash: 'after', invariants: [] }), 'utf-8')

  it('leaves refs unchanged once the app space has a migration package', () => {
    const packageDir = path.join(cwd, 'migrations', 'app', '20261010T0743_baseline')
    fs.mkdirSync(packageDir, { recursive: true })
    fs.writeFileSync(path.join(packageDir, 'migration.json'), '{}', 'utf-8')

    const snapshot = snapshotMigrationRefs(cwd)
    advance()
    restoreRefsAfterReconcile(cwd, snapshot)

    expect(hashOf()).toBe('before')
  })

  it('leaves a regenerated extension-space ref alone', () => {
    const packageDir = path.join(cwd, 'migrations', 'app', '20261010T0743_baseline')
    fs.mkdirSync(packageDir, { recursive: true })
    fs.writeFileSync(path.join(packageDir, 'migration.json'), '{}', 'utf-8')
    const headRef = path.join(cwd, 'migrations', 'pgvector', 'refs', 'head.json')
    fs.mkdirSync(path.dirname(headRef), { recursive: true })
    fs.writeFileSync(headRef, JSON.stringify({ hash: 'old', invariants: [] }), 'utf-8')

    const snapshot = snapshotMigrationRefs(cwd)
    advance()
    fs.writeFileSync(headRef, JSON.stringify({ hash: 'regenerated', invariants: [] }), 'utf-8')
    restoreRefsAfterReconcile(cwd, snapshot)

    expect(hashOf()).toBe('before')
    expect(JSON.parse(fs.readFileSync(headRef, 'utf-8')).hash).toBe('regenerated')
  })

  it('keeps the ref Prisma wrote while no migration package exists yet', () => {
    const snapshot = snapshotMigrationRefs(cwd)
    advance()
    restoreRefsAfterReconcile(cwd, snapshot)

    expect(hashOf()).toBe('after')
  })
})

describe('reading a plan out of the CLI envelope', () => {
  const envelope = (result: object): string =>
    JSON.stringify({ formatVersion: 1, ok: true, commandId: 'db.update', exitCode: 0, result })

  it('counts an access change as destructive and carries its --allow argument', () => {
    const plan = readPlan(
      envelope({
        dataLoss: [],
        accessChanges: [{ argument: 'Post', answered: false }],
        operations: [{ label: 'open Post', operationClass: 'additive' }],
      }),
    )
    expect(plan?.accessChanges).toEqual(['Post'])
    expect(plan?.destructive).toBe(true)
  })

  it('changes the plan id when an access change is added', () => {
    const base = { dataLoss: [], operations: [] }
    const without = readPlan(envelope({ ...base, accessChanges: [] }))
    const withChange = readPlan(envelope({ ...base, accessChanges: [{ argument: 'Post' }] }))
    expect(planId(withChange!)).not.toBe(planId(without!))
  })

  it.each([
    ['the SQL it would run', { preview: { statements: [{ body: 'DROP TABLE "Post"' }] } }],
    ['the data it would lose', { dataLoss: [{ argument: 'Post.title' }] }],
  ])('changes the plan id when %s changes', (_what, change) => {
    const base = { mode: 'plan', dataLoss: [], accessChanges: [], operations: [] }
    const before = readPlan(envelope({ ...base, preview: { statements: [] } }))
    const after = readPlan(envelope({ ...base, preview: { statements: [] }, ...change }))
    expect(planId(after!)).not.toBe(planId(before!))
  })

  it('reads the previewed statements of a planned run', () => {
    const plan = readPlan(
      envelope({
        mode: 'plan',
        accessChanges: [],
        operations: [],
        preview: { statements: [{ body: 'CREATE TABLE "Post" ()', language: 'sql' }] },
      }),
    )
    expect(plan?.statements).toEqual(['CREATE TABLE "Post" ()'])
  })

  it('reads an apply result, which carries no accessChanges', () => {
    const plan = readPlan(envelope({ mode: 'apply', operations: [] }))
    expect(plan?.accessChanges).toEqual([])
  })

  it('rejects a planned envelope that leaves accessChanges out', () => {
    expect(readPlan(envelope({ mode: 'plan', dataLoss: [], operations: [] }))).toBeUndefined()
  })

  it('reads nothing from a failed run', () => {
    expect(
      readPlan(JSON.stringify({ formatVersion: 1, ok: false, error: { code: 'X' } })),
    ).toBeUndefined()
  })
})

describe('summarising an applied plan', () => {
  const planOf = (...labels: string[]): ReconcilePlan => ({
    operations: labels.map((label) => ({ label, operationClass: 'additive' })),
    statements: labels.map((label) => `-- ${label}`),
    dataLoss: [],
    accessChanges: [],
    destructive: false,
  })

  it('names what changed on one line', () => {
    expect(summarisePlan(planOf('Add column colour to Product'))).toBe(
      'Schema applied: Add column colour to Product.',
    )
  })

  it('counts what a long plan leaves out', () => {
    expect(summarisePlan(planOf('a', 'b', 'c', 'd', 'e'))).toBe(
      'Schema applied: a, b, c, and 2 more.',
    )
  })

  it('says so when the database already matched', () => {
    expect(summarisePlan(planOf())).toBe('Config applied: the database needed no change.')
  })
})

describe('changedSince', () => {
  let tempDir: string
  let file: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'changed-since-'))
    fs.mkdirSync(path.join(tempDir, '.opensaas'))
    file = path.join(tempDir, 'lists.ts')
    fs.writeFileSync(file, 'export const lists = {}\n')
  })

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30))

  it('is false for a file last written before the moment', async () => {
    await tick()
    expect(changedSince([file], filesystemNow(tempDir))).toBe(false)
  })

  it('is true for a file written after the moment', async () => {
    await tick()
    const since = filesystemNow(tempDir)
    await tick()
    fs.writeFileSync(file, 'export const lists = { changed: true }\n')

    expect(changedSince([file], since)).toBe(true)
  })

  it('is true for a stamp equal to the moment, which a save in the same tick reads as', () => {
    expect(changedSince([file], fs.statSync(file).ctimeMs)).toBe(true)
  })

  it('sees a write that kept its old modification time, through the change time', async () => {
    const { mtime } = fs.statSync(file)
    await tick()
    const since = filesystemNow(tempDir)
    await tick()
    fs.utimesSync(file, mtime, mtime)

    expect(fs.statSync(file).mtimeMs).toBeLessThan(since)
    expect(changedSince([file], since)).toBe(true)
  })

  it('is false for a file dated in the future that has not changed since the moment', async () => {
    fs.utimesSync(file, new Date('2030-01-01'), new Date('2030-01-01'))
    await tick()

    expect(changedSince([file], filesystemNow(tempDir))).toBe(false)
  })

  it('is true for a file that can no longer be read', () => {
    expect(changedSince([path.join(tempDir, 'gone.ts')], 0)).toBe(true)
  })

  it('leaves no marker behind', () => {
    filesystemNow(tempDir)

    expect(fs.readdirSync(path.join(tempDir, '.opensaas'))).toEqual([])
  })
})

describe('formatReconcileFailure', () => {
  it('drops progress envelopes and reduces an envelope to its text', async () => {
    const { formatReconcileFailure } = await import('./staged-reconcile.js')
    const output = [
      JSON.stringify({ kind: 'step-started', name: 'plan' }),
      JSON.stringify({
        kind: 'diagnostic',
        body: [{ text: 'Cannot add NOT NULL ' }, { text: 'over NULLs' }],
      }),
      'plain stderr line',
      JSON.stringify({ kind: 'opaque', value: 1 }),
    ].join('\n')

    expect(formatReconcileFailure(output).split('\n')).toEqual([
      'Cannot add NOT NULL over NULLs',
      'plain stderr line',
      JSON.stringify({ kind: 'opaque', value: 1 }),
    ])
  })

  const failedResult = (summary: string, why: string, detail: string) =>
    JSON.stringify({
      kind: 'result',
      envelope: {
        ok: false,
        error: {
          code: 'DB.APPLY_FAILED',
          summary,
          why,
          meta: { detail },
          nextActions: [
            { command: 'prisma db update --contract .opensaas/.staging/contract.json' },
          ],
        },
      },
    })

  it('renders a unique index over duplicate rows as text, without the staged next action', async () => {
    const { formatReconcileFailure } = await import('./staged-reconcile.js')
    const output = failedResult(
      'Could not create unique index "User_name_key"',
      'Existing rows hold duplicate values for the indexed column.',
      'Key (name)=(Ada) is duplicated.',
    )
    const formatted = formatReconcileFailure(output)
    expect(formatted.split('\n')).toEqual([
      'Could not create unique index "User_name_key"',
      'Existing rows hold duplicate values for the indexed column.',
      'Key (name)=(Ada) is duplicated.',
    ])
    expect(formatted).not.toContain('.staging')
    expect(formatted).not.toContain('{')
  })

  it('renders NOT NULL over existing NULLs as text', async () => {
    const { formatReconcileFailure } = await import('./staged-reconcile.js')
    const output = failedResult(
      'Could not make "Post"."content" required',
      'Existing rows hold NULL in a column the change makes NOT NULL.',
      'column "content" of relation "Post" contains null values',
    )
    expect(formatReconcileFailure(output).split('\n')).toEqual([
      'Could not make "Post"."content" required',
      'Existing rows hold NULL in a column the change makes NOT NULL.',
      'column "content" of relation "Post" contains null values',
    ])
  })
})
