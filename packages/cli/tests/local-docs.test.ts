import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { OpenSaasDocumentationProvider } from '../src/mcp/lib/documentation-provider.js'

describe('searching the project own agent rules', () => {
  let project: string

  beforeEach(() => {
    project = fs.mkdtempSync(path.join(os.tmpdir(), 'local-docs-'))
    vi.spyOn(process, 'cwd').mockReturnValue(project)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(project, { recursive: true, force: true })
  })

  it('finds rules kept in AGENTS.md', async () => {
    fs.writeFileSync(path.join(project, 'AGENTS.md'), '## Migrations\n\nRun the plan first.\n')
    fs.writeFileSync(path.join(project, 'CLAUDE.md'), '@AGENTS.md\n')

    const found = await new OpenSaasDocumentationProvider().searchLocalDocs('migrations')

    expect(found.files).toEqual(['AGENTS.md'])
    expect(found.content).toContain('Run the plan first.')
  })

  it('reports a file once when CLAUDE.md is a link to it', async () => {
    fs.writeFileSync(path.join(project, 'AGENTS.md'), '## Migrations\n\nRun the plan first.\n')
    fs.symlinkSync('AGENTS.md', path.join(project, 'CLAUDE.md'))

    const found = await new OpenSaasDocumentationProvider().searchLocalDocs('migrations')

    expect(found.files).toHaveLength(1)
  })

  it('still searches when another guide is a link to a file that is gone', async () => {
    fs.writeFileSync(path.join(project, 'AGENTS.md'), '## Migrations\n\nRun the plan first.\n')
    fs.symlinkSync('gone.md', path.join(project, 'CLAUDE.md'))

    const found = await new OpenSaasDocumentationProvider().searchLocalDocs('migrations')

    expect(found.files).toEqual(['AGENTS.md'])
  })

  it('names a file from the project root when the project is reached through a link', async () => {
    fs.writeFileSync(path.join(project, 'AGENTS.md'), '## Migrations\n\nRun the plan first.\n')
    const linked = `${project}-link`
    fs.symlinkSync(project, linked)
    vi.spyOn(process, 'cwd').mockReturnValue(linked)

    const found = await new OpenSaasDocumentationProvider().searchLocalDocs('migrations')
    fs.unlinkSync(linked)

    expect(found.files).toEqual(['AGENTS.md'])
  })
})
