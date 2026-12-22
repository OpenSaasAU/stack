import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs-extra'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { addMcpServerCommand, aiBundlePaths, removeAiTooling } from '../src/lib/ai-tooling.js'

async function scaffoldProjectWithAiBundle(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-opensaas-app-'))
  await fs.writeFile(path.join(dir, 'AGENTS.md'), '# project rules\n')
  await fs.writeFile(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n')
  await fs.writeJSON(path.join(dir, '.mcp.json'), { mcpServers: {} })
  await fs.writeFile(path.join(dir, 'opensaas.config.ts'), 'export default {}\n')
  return dir
}

describe('removeAiTooling', () => {
  let projectDir: string

  beforeEach(async () => {
    projectDir = await scaffoldProjectWithAiBundle()
  })

  afterEach(async () => {
    await fs.remove(projectDir)
  })

  it('keeps the AI bundle when AI tooling is enabled (enableMCP = true)', async () => {
    const removed = await removeAiTooling(projectDir, true)

    expect(removed).toEqual([])
    expect(await fs.pathExists(path.join(projectDir, 'CLAUDE.md'))).toBe(true)
    expect(await fs.pathExists(path.join(projectDir, '.mcp.json'))).toBe(true)
  })

  it('removes the AI bundle when AI tooling is disabled (enableMCP = false)', async () => {
    const removed = await removeAiTooling(projectDir, false)

    expect(removed).toEqual([...aiBundlePaths])
    expect(await fs.pathExists(path.join(projectDir, 'AGENTS.md'))).toBe(false)
    expect(await fs.pathExists(path.join(projectDir, 'CLAUDE.md'))).toBe(false)
    expect(await fs.pathExists(path.join(projectDir, '.mcp.json'))).toBe(false)
  })

  it('leaves unrelated project files untouched when opting out', async () => {
    await removeAiTooling(projectDir, false)

    expect(await fs.pathExists(path.join(projectDir, 'opensaas.config.ts'))).toBe(true)
  })

  it('only reports paths that actually existed', async () => {
    await fs.remove(path.join(projectDir, '.mcp.json'))

    const removed = await removeAiTooling(projectDir, false)

    expect(removed).toEqual(['AGENTS.md', 'CLAUDE.md'])
    expect(await fs.pathExists(path.join(projectDir, 'CLAUDE.md'))).toBe(false)
  })
})

describe('the AI bundle the templates ship', () => {
  const examples = fileURLToPath(new URL('../../../examples', import.meta.url))

  it.each(['starter', 'starter-auth'])('has every file %s would be opted out of', (template) => {
    for (const bundled of aiBundlePaths) {
      expect(fs.existsSync(path.join(examples, template, bundled)), bundled).toBe(true)
    }
  })

  describe.each(['starter', 'starter-auth'])('in a new project from %s', (template) => {
    let projectDir: string

    beforeEach(async () => {
      projectDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-opensaas-app-'))
      for (const file of ['.gitignore', ...aiBundlePaths]) {
        await fs.copy(path.join(examples, template, file), path.join(projectDir, file))
      }
    })

    afterEach(async () => {
      await fs.remove(projectDir)
    })

    it('is committed with the first `git add .`', () => {
      const git = (...args: string[]) =>
        execFileSync('git', args, { cwd: projectDir, encoding: 'utf-8' })
      git('init', '--quiet')
      git('add', '.')

      expect(git('ls-files').trim().split('\n')).toEqual(expect.arrayContaining([...aiBundlePaths]))
    })

    it('is left as it was by the block `next dev` keeps in AGENTS.md', () => {
      const requireFromTemplate = createRequire(path.join(examples, template, 'package.json'))
      const { writeAgentFiles } = requireFromTemplate(
        'next/dist/server/lib/generate-agent-files.js',
      )

      expect(writeAgentFiles(projectDir)).toEqual({ agentsMd: 'unchanged' })
    })
  })

  it('is what the command for adding the server later registers', async () => {
    const { mcpServers } = await fs.readJSON(path.join(examples, 'starter', '.mcp.json'))
    const { command, args } = mcpServers['opensaas-stack']
    expect(addMcpServerCommand).toContain(`opensaas-stack -- ${[command, ...args].join(' ')}`)
  })
})
