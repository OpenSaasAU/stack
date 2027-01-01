import { execFile } from 'node:child_process'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { recipeBlocks } from './lib/recipe-blocks.mjs'

const run = promisify(execFile)
const root = fileURLToPath(new URL('..', import.meta.url))
const recipesDir = path.join(root, 'packages/cli/recipes')
const checksDir = path.join(root, 'scripts/recipes')
const starter = 'examples/starter-auth'
const concurrency = 2

const env = { ...process.env, OPENAI_API_KEY: 'sk-recipe-check' }
delete env.DATABASE_URL
delete env.DIRECT_DATABASE_URL

async function linkEntries(from, to) {
  await mkdir(to, { recursive: true })
  for (const entry of await readdir(from)) {
    await symlink(await realpath(path.join(from, entry)), path.join(to, entry))
  }
}

async function linkDependencies(project) {
  const from = path.join(root, starter, 'node_modules')
  const to = path.join(project, 'node_modules')
  await mkdir(to)
  for (const entry of await readdir(from)) {
    if (entry === '.cache') continue
    if (entry.startsWith('@')) await linkEntries(path.join(from, entry), path.join(to, entry))
    else await symlink(await realpath(path.join(from, entry)), path.join(to, entry))
  }
  const extra = {
    '@opensaas/stack-storage': 'packages/storage',
    '@opensaas/stack-rag': 'packages/rag',
    '@prisma/orm-extension-pgvector': 'packages/cli/node_modules/@prisma/orm-extension-pgvector',
    sharp: 'packages/storage/node_modules/sharp',
  }
  for (const [name, target] of Object.entries(extra)) {
    await symlink(await realpath(path.join(root, target)), path.join(to, name))
  }
}

async function copyStarter(project) {
  const { stdout } = await run('git', ['ls-files', '-z', starter], { cwd: root })
  for (const file of stdout.split('\0').filter(Boolean)) {
    await cp(path.join(root, file), path.join(project, path.relative(starter, file)))
  }
  await writeFile(
    path.join(project, 'next-env.d.ts'),
    '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n',
  )
}

async function applyRecipe(id, project, edit) {
  const markdown = edit(await readFile(path.join(recipesDir, `${id}.md`), 'utf8'))
  for (const block of recipeBlocks(markdown)) {
    const target = path.join(project, block.file)
    if (block.kind === 'file') {
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, block.content, { flag: 'wx' })
      continue
    }
    const patch = path.join(project, '.recipe.patch')
    await writeFile(patch, `--- a/${block.file}\n+++ b/${block.file}\n${block.content}`)
    await run('git', ['apply', patch], { cwd: project })
    await rm(patch)
  }
}

async function checkRecipe(id, edit = (markdown) => markdown) {
  const project = await mkdtemp(path.join(os.tmpdir(), `opensaas-recipe-${id}-`))
  const bin = (name) => path.join(project, 'node_modules/.bin', name)
  try {
    await copyStarter(project)
    await linkDependencies(project)
    await applyRecipe(id, project, edit)
    await run(bin('opensaas'), ['generate'], { cwd: project, env })
    await run(bin('eslint'), ['.'], { cwd: project, env })
    await mkdir(path.join(project, 'recipe-check'))
    for (const file of ['people.ts', `${id}.check.ts`]) {
      await cp(path.join(checksDir, file), path.join(project, 'recipe-check', file))
    }
    await run(bin('tsc'), ['--noEmit'], { cwd: project, env })
    await run(bin('tsx'), ['--test', `recipe-check/${id}.check.ts`], { cwd: project, env })
    return null
  } catch (error) {
    return [error.message, error.stdout, error.stderr].filter(Boolean).join('\n')
  } finally {
    await rm(project, { recursive: true, force: true })
  }
}

async function selfTest() {
  const brokenRecipes = [
    {
      mistake: 'anyone may change a role',
      from: 'access: { create: isAdmin, update: isAdmin }',
      to: 'access: { create: isAdmin, update: () => true }',
      failure: /nobody but an admin can change a role/,
    },
    {
      mistake: 'a diff no longer matches the starter',
      from: '   plugins: [',
      to: '   plugins: [missingFromTheStarter,',
      failure: /patch does not apply/,
    },
  ]
  let missed = 0
  await Promise.all(
    brokenRecipes.map(async ({ mistake, from, to, failure }) => {
      const reported = await checkRecipe('roles', (markdown) => {
        if (!markdown.includes(from)) throw new Error(`roles.md no longer contains: ${from}`)
        return markdown.replace(from, to)
      })
      const caught = reported !== null && failure.test(reported)
      if (!caught) missed += 1
      console.log(caught ? `caught  ${mistake}` : `MISSED  ${mistake}\n${reported}`)
    }),
  )
  return missed
}

if (process.argv.includes('--self-test')) process.exit((await selfTest()) > 0 ? 1 : 0)

const every = (await readdir(recipesDir))
  .filter((file) => file.endsWith('.md'))
  .map((file) => path.basename(file, '.md'))
const wanted = process.argv.slice(2)
const queue = wanted.length > 0 ? wanted : every
let failed = 0

await Promise.all(
  Array.from({ length: concurrency }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const failure = await checkRecipe(id)
      if (failure !== null) failed += 1
      console.log(failure === null ? `ok    ${id}` : `FAIL  ${id}\n${failure}`)
    }
  }),
)

if (failed > 0) process.exit(1)
