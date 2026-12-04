import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')

const createCli = path.join(repoRoot, 'packages/create-opensaas-app/dist/index.js')
const opensaasCli = path.join(repoRoot, 'packages/cli/dist/index.js')

const toolchainNodeModules = [
  path.join(repoRoot, 'examples/starter/node_modules'),
  path.join(repoRoot, 'examples/starter-auth/node_modules'),
].find((dir) => fs.existsSync(path.join(dir, '.bin', 'opensaas')))

const guardEnabled = process.env.RUN_SCAFFOLD_GUARD === '1'

const prerequisitesPresent =
  guardEnabled &&
  fs.existsSync(createCli) &&
  fs.existsSync(opensaasCli) &&
  toolchainNodeModules !== undefined

async function gitPorcelain(): Promise<string> {
  const { stdout } = await run('git', ['status', '--porcelain'], { cwd: repoRoot })
  return stdout.trim()
}

describe.skipIf(!prerequisitesPresent)('scaffold first-run guard (isolated)', () => {
  let tmpRoot = ''
  let projectDir = ''
  let treeBefore = ''

  beforeAll(async () => {
    treeBefore = await gitPorcelain()

    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'opensaas-scaffold-'))

    await run('node', [createCli, 'myapp', '--no-auth', '--no-ai', '--no-install'], {
      cwd: tmpRoot,
    })
    projectDir = path.join(tmpRoot, 'myapp')

    if (toolchainNodeModules) {
      await fs.symlink(toolchainNodeModules, path.join(projectDir, 'node_modules'))
    }
  }, 120_000)

  afterAll(async () => {
    if (projectDir) {
      const linkPath = path.join(projectDir, 'node_modules')
      if (await fs.pathExists(linkPath)) {
        await fs.unlink(linkPath)
      }
    }
    if (tmpRoot) {
      await fs.remove(tmpRoot)
    }
  })

  it('scaffolds into a temp dir and generates with no database and no manual edits', async () => {
    expect(projectDir.startsWith(os.tmpdir())).toBe(true)
    const env = await fs.readFile(path.join(projectDir, '.env'), 'utf-8')
    const activeEnv = env
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n')
    expect(activeEnv).not.toContain('DATABASE_URL')

    const binDir = path.join(projectDir, 'node_modules', '.bin')
    const setupEnv = { ...process.env }
    delete setupEnv.DIRECT_DATABASE_URL
    delete setupEnv.DATABASE_URL
    await run(path.join(binDir, 'opensaas'), ['generate'], { cwd: projectDir, env: setupEnv })

    expect(await fs.pathExists(path.join(projectDir, '.opensaas/context.ts'))).toBe(true)
    expect(await fs.pathExists(path.join(projectDir, '.opensaas/dev-db'))).toBe(false)
  }, 180_000)

  it('never mutates the repo working tree', async () => {
    const treeAfter = await gitPorcelain()
    expect(treeAfter).toBe(treeBefore)
  }, 30_000)
})

describe.runIf(!prerequisitesPresent)('scaffold first-run guard (skipped)', () => {
  it('runs only in the e2e job (set RUN_SCAFFOLD_GUARD=1 after install + build)', () => {
    expect(prerequisitesPresent).toBe(false)
  })
})
