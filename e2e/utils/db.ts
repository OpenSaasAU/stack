import { spawn } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { startDevDatabase, type DevDatabase } from '@opensaas/stack-core/dev-database'
import { findDatabaseConnection } from '@opensaas/stack-core/internal'
import { runPrismaCli } from '@opensaas/stack-cli/generator'

export interface PreparedDatabase {
  readonly url: string
  readonly provenance: 'env' | 'dev-database'
}

const started: DevDatabase[] = []

const cliEntry = path.join(process.cwd(), 'packages', 'cli', 'bin', 'opensaas.js')

function devLoopOwnsGeneration(projectDir: string): boolean {
  try {
    const published: unknown = JSON.parse(
      fs.readFileSync(path.join(projectDir, '.opensaas', 'dev-loop.json'), 'utf-8'),
    )
    if (typeof published !== 'object' || published === null || !('pid' in published)) return false
    if (typeof published.pid !== 'number') return false
    process.kill(published.pid, 0)
    return true
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM'
  }
}

async function run(command: string, args: readonly string[], cwd: string): Promise<void> {
  const exitCode = await new Promise<number | null>((resolve, reject) => {
    const child = spawn(command, [...args], { cwd, stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', resolve)
  })
  if (exitCode !== 0) {
    throw new Error(`\`${[command, ...args].join(' ')}\` exited ${exitCode ?? 'on a signal'}.`)
  }
}

export async function setupDatabase(projectDir: string): Promise<PreparedDatabase> {
  const existing = findDatabaseConnection({ cwd: projectDir })
  if (existing === undefined) {
    const dataDir = path.join(projectDir, '.opensaas', 'dev-db')
    fs.rmSync(dataDir, { recursive: true, force: true })
    fs.mkdirSync(path.dirname(dataDir), { recursive: true })
    started.push(
      await startDevDatabase({
        dataDir,
        extensions: ['vector'],
        cwd: projectDir,
      }),
    )
  }

  const connection = findDatabaseConnection({ cwd: projectDir })
  if (connection === undefined) {
    throw new Error('The database lookup found nothing after the Dev database was started.')
  }

  if (!devLoopOwnsGeneration(projectDir)) {
    await run(process.execPath, [cliEntry, 'generate'], projectDir)
  }

  const update = await runPrismaCli(projectDir, ['db', 'update'])
  if (update.exitCode !== 0) {
    throw new Error(
      `\`prisma db update\` exited ${update.exitCode ?? 'on a signal'}.\n${update.output}`,
    )
  }

  return connection
}

export async function cleanupDatabase(): Promise<void> {
  await Promise.all(started.splice(0).map((db) => db.stop()))
}

export function exampleDatabaseUrl(databaseName: string): string | undefined {
  const base = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL
  if (!base) return undefined
  const url = new URL(base)
  url.pathname = `/${databaseName}`
  return url.toString()
}
